import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOTS, Posture } from "../../src/shared/constants";
import { mulberry32 } from "../../src/shared/rng";
import type { ClientMsg } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";
import { SeekerBrain } from "../../src/worker/bots/brains/seeker";
import { replay, Recorder, stateHash } from "../../src/worker/bots/replay";
import { nextAlarmAt } from "../../src/shared/advance";

const T0 = 1_000_000;

function solo(role: "seeker" | "mouse", bots: number, seed = 1) {
  const e = new RoomEngine({ random: mulberry32(seed) });
  e.create("KTCH", T0, "th", { level: "kitchen-pilot", setup: { bots, difficulty: "normal", role, start: true } });
  const j = e.join(T0, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
  if (!j.ok) throw new Error("join failed");
  e.drain();
  return { e, me: j.playerId };
}

function runTicks(e: RoomEngine, from: number, ms: number): number {
  let t = from;
  for (const end = from + ms; t < end; ) {
    t += 100;
    e.runTimers(t);
    e.tick(t);
    e.drain();
  }
  return t;
}

describe("bots in rooms (add-solo-bots 1.3)", () => {
  it("applies the room setup in one turn when the creator joins: bots, seeker mode, round start", () => {
    const { e, me } = solo("seeker", 4);
    const s = e.state!;
    expect(s.phase).toBe("hiding");
    expect(s.setup).toBeNull();
    expect(s.players.filter((p) => p.bot)).toHaveLength(4);
    expect(s.round!.seekerId).toBe(me);
    expect(s.hostId).toBe(me);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(5);
    expect(s.players.filter((p) => p.bot).map((p) => p.bot!.nameKey)).toEqual(["bot.name.1", "bot.name.2", "bot.name.3", "bot.name.4"]);
    expect(s.round!.tier).toBe("S");
    const mouse = solo("mouse", 3);
    expect(mouse.e.state!.round!.seekerId).not.toBe(mouse.me);
    expect(mouse.e.state!.players.find((p) => p.id === mouse.e.state!.round!.seekerId)!.bot).toBeDefined();
  });

  it("bots move only through the move handler, at legal speeds (no correction over a round)", () => {
    const { e } = solo("mouse", 5, 2);
    e.bots.trace = [];
    runTicks(e, T0, 60_000);
    const moves = e.bots.trace.filter((r) => r.msg.t === "move");
    expect(moves.length).toBeGreaterThan(1000);
    expect(moves.filter((r) => r.result !== "ok")).toEqual([]);
  });

  it("a bot's move, swing and disguise are accepted or rejected exactly as the same client messages", () => {
    // Engine A runs the bots. Engine B is a twin whose bot records are plain humans: it receives
    // A's bot intents as client messages at the same times and must answer them identically.
    const { e: a } = solo("mouse", 4, 5);
    const b = new RoomEngine({ random: mulberry32(999) });
    b.state = structuredClone(a.state!);
    for (const p of b.state.players) delete p.bot;
    b.vol = structuredClone(a.vol);
    a.bots.trace = [];
    let t = T0;
    const kinds = new Set<string>();
    for (let i = 0; i < 700; i++) {
      t += 100;
      a.runTimers(t);
      b.runTimers(t);
      a.tick(t);
      a.drain();
      b.tick(t);
      b.drain();
      for (const rec of a.bots.trace.splice(0)) {
        // A prank's target is drawn from the room RNG, which the twin cannot share: ghost pranks
        // are checked against the cooldown rules in the ghost brain tests instead.
        if (rec.msg.t === "prank") continue;
        b.handle(rec.at, rec.bot, rec.msg);
        const answer = b.drain().find((o) => "to" in o && o.to === rec.bot && (o.msg.t === "error" || o.msg.t === "correction"));
        const result = !answer || !("msg" in answer) ? "ok" : answer.msg.t === "error" ? answer.msg.code : `correction:${(answer.msg as { reason: string }).reason}`;
        expect(result, `${rec.msg.t} at ${rec.at}`).toBe(rec.result);
        kinds.add(`${rec.msg.t}:${rec.result === "ok" ? "ok" : "rejected"}`);
      }
      const strip = (x: RoomEngine) => JSON.stringify({ ...x.state, players: x.state!.players.map(({ bot: _b, ...p }) => p) });
      expect(strip(b)).toBe(strip(a));
    }
    expect([...kinds]).toContain("move:ok");
    expect([...kinds]).toContain("swingStart:ok");
  });

  it("bots freeze when no human is connected", () => {
    const { e, me } = solo("mouse", 4, 3);
    let t = runTicks(e, T0, 31_000);
    e.disconnect(t, me, 1);
    const before = JSON.stringify(e.state!.players.filter((p) => p.bot).map((p) => e.vol.pos[p.id]?.pos));
    e.bots.trace = [];
    t = runTicks(e, t, 5_000);
    expect(e.bots.trace).toEqual([]);
    expect(JSON.stringify(e.state!.players.filter((p) => p.bot).map((p) => e.vol.pos[p.id]?.pos))).toBe(before);
  });

  it("the room expires when the last human leaves; bots never keep it alive", () => {
    const { e, me } = solo("mouse", 4, 3);
    e.disconnect(T0 + 1000, me, 1);
    e.advance(T0 + 1000 + 31_000);
    expect(e.state!.players).toEqual([]);
    e.advance(T0 + 1000 + 31_000 + 10 * 60_000 + 1);
    expect(e.state!.deleted).toBe(true);
  });

  it("a bot seeker catches a still human mouse in the open kitchen", () => {
    const { e, me } = solo("mouse", 1, 4);
    let t = T0;
    let caught = false;
    for (let i = 0; i < 2400 && !caught; i++) {
      t += 100;
      e.runTimers(t);
      e.tick(t);
      e.drain();
      caught = e.state!.round?.hiders[me]?.status === "caught" || e.state!.results?.entries.some((x) => x.id === me && x.status === "caught") === true;
    }
    expect(caught).toBe(true);
  });
});

describe("timing instrumentation (add-solo-bots 1.5)", () => {
  it("records every stage after ticks with bots, with an injected clock", () => {
    let clock = 0;
    const e = new RoomEngine({ random: mulberry32(1), perf: () => (clock += 0.01) });
    e.create("KTCH", T0, "th", { level: "kitchen-pilot", setup: { bots: 5, difficulty: "normal", role: "seeker", start: true } });
    e.join(T0, { v: 2, t: "join", name: "H", color: 0 }, "tok", "th");
    runTicks(e, T0, 32_000);
    for (const stage of ["advance", "settle", "percepts", "planning", "brains", "intents", "snapshotBuild", "tick"] as const) {
      const t = e.timings.get(stage);
      expect(t, stage).toBeDefined();
      expect(t!.count, stage).toBeGreaterThan(0);
      expect(t!.totalMs, stage).toBeGreaterThan(0);
    }
    expect(e.tickMs.length).toBe(320);
  });
});

describe("replay harness (add-solo-bots 1.7)", () => {
  /** Drives the engine like the Room: timers fire at their own times, alarms at the deadlines. */
  function step(e: RoomEngine, t: number): void {
    for (let n = 0; n < 10; n++) {
      const due = e.nextTimerAt();
      if (due === null || due > t) break;
      e.runTimers(due);
    }
    const alarm = e.state ? nextAlarmAt(e.state) : null;
    if (alarm !== null && alarm <= t) e.alarm(alarm);
    e.tick(t);
  }

  function record(seed: number, restartAt: number | null = null) {
    const make = () => new RoomEngine({ random: mulberry32(seed) });
    const r = new Recorder(make());
    const e = r.e;
    let t = T0;
    e.create("RPLY", t, "th", { level: "kitchen-pilot", setup: { bots: 4, difficulty: "normal", role: "mouse", start: true } });
    const j = e.join(t, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
    const me = j.ok ? j.playerId : "";
    // A scripted human mouse: walks west along the table, then waits.
    const path: [number, number, number][] = [];
    for (let i = 0; i < 30; i++) path.push([-2.8 - i * 0.1, 0, -5]);
    for (let i = 0; i < 450; i++) {
      t += 100;
      const p = path[Math.min(i, path.length - 1)]!;
      if (i < 40) e.handle(t - 37, me, { v: 2, t: "move", p, yaw: 1.5, pitch: 0, posture: Posture.standing } as ClientMsg);
      if (restartAt !== null && i === restartAt) e.wake(structuredClone(e.state!), e.checkpoint(t), new Map([[me, { epoch: 1 }]]), t);
      step(e, t);
    }
    return { rec: r.rec, make };
  }

  it("a recorded kitchen round with 1 scripted human, 1 seeker bot and 3 mouse bots replays identically", () => {
    const { rec, make } = record(11);
    expect(rec.expected.length).toBe(450);
    expect(rec.expected.some((t) => t.intents.some((x) => x.msg.t === "swingStart"))).toBe(true);
    const r = replay(rec, make);
    expect(r).toEqual({ ok: true, ticks: 450 });
  });

  it("records timer fires at their own times, never synthesized per tick (review finding 6)", () => {
    const { rec } = record(11);
    const timers = rec.inputs.filter((i) => i.kind === "timers");
    const swings = rec.expected.flatMap((x) => x.intents).filter((x) => x.msg.t === "swingStart" && x.result === "ok").length;
    expect(timers.length).toBeGreaterThan(0);
    expect(timers.length).toBeLessThanOrEqual(swings + 5);
    // Swing resolutions fire 150 ms after the tick that swung, between ticks.
    expect(timers.every((x) => (x.at - T0) % 100 !== 0)).toBe(true);
    expect(rec.inputs.some((i) => i.kind === "alarm")).toBe(true);
  });

  it("records a restart and replays it identically; dropping it reports the divergence", () => {
    const { rec, make } = record(13, 200);
    expect(rec.inputs.filter((i) => i.kind === "restart")).toHaveLength(1);
    expect(replay(rec, make)).toEqual({ ok: true, ticks: 450 });
    const without = { ...rec, inputs: rec.inputs.filter((i) => i.kind !== "restart") };
    expect(replay(without, make).ok).toBe(false);
  });

  it("an altered brain reports the first diverging tick and bot", () => {
    const { rec, make } = record(11);
    const orig = SeekerBrain.prototype.think;
    SeekerBrain.prototype.think = function (p, ctx) {
      const out = orig.call(this, p, ctx);
      for (const a of out.actions) if (a.t === "swingStart") a.yaw += 0.01;
      return out;
    };
    try {
      const r = replay(rec, make);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        const firstSwing = rec.expected.findIndex((t) => t.intents.some((x) => x.msg.t === "swingStart"));
        expect(r.tick).toBe(firstSwing);
        expect(r.bot).toBe(rec.expected[firstSwing]!.intents.find((x) => x.msg.t === "swingStart")!.bot);
      }
    } finally {
      SeekerBrain.prototype.think = orig;
    }
  });

  it("the state hash changes with the state", () => {
    const { e } = solo("seeker", 2);
    const h = stateHash(e);
    e.vol.pos[Object.keys(e.vol.pos)[0]!]!.pos[0] += 0.01;
    expect(stateHash(e)).not.toBe(h);
  });
});

describe("brain import restriction (add-solo-bots D3)", () => {
  it("files under bots/brains import no room state, volatile data or views", () => {
    const dir = new URL("../../src/worker/bots/brains/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      const src = readFileSync(new URL(f, dir), "utf8");
      const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]!);
      for (const imp of imports) expect(imp, `${f} imports ${imp}`).not.toMatch(/(^|\/)(state|volatile|view)(\.ts)?$/);
    }
  });
});

void BOTS;
