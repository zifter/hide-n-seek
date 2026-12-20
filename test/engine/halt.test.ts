// The Branch-Line Halt in rooms (add-halt-s-tier): bots play it, and the server carries an idle
// rider along the parcel belt.
import { describe, expect, it } from "vitest";
import { Posture } from "../../src/shared/constants";
import { mulberry32 } from "../../src/shared/rng";
import { RoomEngine } from "../../src/worker/engine";
import { BODY } from "../../src/shared/constants";
import { compileLevel } from "../../src/shared/level/compile";
import { HALT } from "../../src/shared/level/halt";
import { stepWalker, type WalkerState } from "../../src/shared/physics";
import type { Vec3 } from "../../src/shared/map";

const T0 = 1_000_000;

function solo(role: "seeker" | "mouse", bots: number, seed = 1) {
  const e = new RoomEngine({ random: mulberry32(seed) });
  e.create("HALT", T0, "th", { level: "halt", setup: { bots, difficulty: "normal", role, start: true } });
  const j = e.join(T0, { v: 2, t: "join", name: "Human", color: 0, features: ["belt"] }, "tok", "th");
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

describe("the halt in rooms", () => {
  it("plays tier S with bots on both sides, every bot move accepted", () => {
    for (const role of ["mouse", "seeker"] as const) {
      const { e } = solo(role, 4, 3);
      expect(e.state!.round!.tier).toBe("S");
      e.bots.trace = [];
      runTicks(e, T0, 60_000);
      const moves = e.bots.trace.filter((r) => r.msg.t === "move");
      expect(moves.length).toBeGreaterThan(500);
      expect(moves.filter((r) => r.result !== "ok")).toEqual([]);
    }
  });

  it("carries an idle rider to the belt's west end, and checks a resumed upload from there", () => {
    const { e, me } = solo("mouse", 1);
    let t = runTicks(e, T0, 31_000); // into seeking
    expect(e.state!.phase).toBe("seeking");
    const vol = (e as unknown as { vol: { pos: Record<string, { pos: [number, number, number]; at: number; belt?: unknown; yaw: number; pitch: number; posture: Posture; prevPosture: Posture }> } }).vol;
    vol.pos[me] = { pos: [15, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing, prevPosture: Posture.standing, at: t, belt: { state: "on", vel: [-0.8, 0], since: t } };
    t = runTicks(e, t, 2000);
    const mid = vol.pos[me]!;
    expect(mid.pos[0]).toBeCloseTo(15 - 0.8 * 2, 1);
    expect(mid.belt).toBeDefined();
    t = runTicks(e, t, 6000);
    const end = vol.pos[me]!;
    // Stepped off the west end by the shared walker, onto the floor.
    expect(end.pos[0]).toBeLessThan(10.5 - 0.16);
    expect(end.pos[1]).toBeCloseTo(0, 6);
    expect(end.belt).toBeUndefined();
    // The client's answer to the belt correction is accepted: nothing is credited twice.
    e.handle(t + 100, me, { v: 2, t: "move", p: [end.pos[0] - 0.2, 0, end.pos[2]], yaw: 0, pitch: 0, posture: Posture.standing, resync: true });
    const out = e.drain();
    expect(JSON.stringify(out)).not.toContain('"correction"');
  });
});

describe("the halt's tier S spawns", () => {
  it("gives nine hiders nine distinct points in a forced tier S (the 10-player stress roster)", () => {
    const e = new RoomEngine({ random: mulberry32(5), forceTier: "S" });
    e.create("HALT", T0, "th", { level: "halt", setup: { bots: 9, difficulty: "normal", role: "mouse", start: true } });
    const j = e.join(T0, { v: 2, t: "join", name: "Human", color: 0, features: ["belt"] }, "tok", "th");
    if (!j.ok) throw new Error("join failed");
    e.drain();
    const r = e.state!.round!;
    expect(r.tier).toBe("S");
    expect(r.hiderOrder).toHaveLength(9);
    expect(new Set(r.hiderOrder.map((id) => e.vol.pos[id]!.pos.join(","))).size).toBe(9);
  });

  it("gives a normal tier S roster distinct points", () => {
    const { e } = solo("mouse", 4, 5);
    const r = e.state!.round!;
    expect(r.tier).toBe("S");
    expect(new Set(r.hiderOrder.map((id) => e.vol.pos[id]!.pos.join(","))).size).toBe(r.hiderOrder.length);
  });
});

/** A seeking round on the halt with the human hider placed at `at`, idle on the belt. */
function riderAt(at: Vec3) {
  const { e, me } = solo("mouse", 1);
  let t = runTicks(e, T0, 31_000);
  expect(e.state!.phase).toBe("seeking");
  const ps = e.vol.pos[me]!;
  ps.pos = [...at] as Vec3;
  ps.at = t;
  ps.belt = { state: "on", vel: [-0.8, 0], since: t };
  e.drain();
  return { e, me, t };
}
const corrections = (out: unknown) => JSON.stringify(out).match(/"correction"/g)?.length ?? 0;

describe("belt riders on the server (review of PR #24)", () => {
  it("never lets a stale upload undo the idle advance: it waits for the client's resync upload", () => {
    const { e, me, t } = riderAt([15, 0.25, 13.2]);
    runTicks(e, t, 300);
    const advanced = e.vol.pos[me]!.pos[0];
    expect(advanced).toBeLessThan(14.8);
    // The stale upload from before the correction arrived: ignored, the advance stands.
    e.handle(t + 301, me, { v: 2, t: "move", p: [15, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing });
    expect(e.vol.pos[me]!.pos[0]).toBe(advanced);
    // The client's answer to the correction is checked from the advanced position.
    // A resync upload without the correction's ack (an old client, or an older correction) is
    // not the answer either.
    e.handle(t + 320, me, { v: 2, t: "move", p: [15, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing, resync: true });
    expect(e.vol.pos[me]!.pos[0]).toBe(advanced);
    e.handle(t + 340, me, { v: 2, t: "move", p: [advanced - 0.05, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: e.vol.pos[me]!.syncAck });
    expect(e.vol.pos[me]!.pos[0]).toBeCloseTo(advanced - 0.05, 6);
    expect(e.vol.pos[me]!.syncUntil).toBeUndefined();
  });

  it("sends a belt correction when the server starts and stops carrying an idle rider", () => {
    const { e, me, t } = riderAt([11.2, 0.25, 13.2]);
    let n = 0;
    let tt = t;
    for (let i = 0; i < 40; i++) {
      tt += 100;
      e.runTimers(tt);
      e.tick(tt);
      n += corrections(e.drain());
    }
    expect(n).toBe(2);
    expect(e.vol.pos[me]!.belt).toBeUndefined();
  });

  it("walks an idle rider off the west lip exactly as the client's walker would", () => {
    const { e, me, t } = riderAt([10.51, 0.25, 13.2]);
    runTicks(e, t, 3000);
    const server = e.vol.pos[me]!.pos;
    // The client with no input on the compiled map, at 30 Hz.
    const map = compileLevel(HALT, "S");
    let s: WalkerState = { pos: [10.51, 0.25, 13.2], vy: 0, posture: Posture.standing, onGround: true };
    for (let i = 0; i < 90; i++) s = stepWalker(map, BODY.hider, s, { vx: 0, vz: 0, jump: false }, 1 / 30);
    expect(s.pos[1]).toBeCloseTo(0, 6);
    expect(server[1]).toBeCloseTo(0, 6);
    expect(Math.abs(server[0] - s.pos[0])).toBeLessThan(0.05);
    expect(server[0]).toBeLessThan(10.5 - BODY.hider.radius);
  });

  it("never holds a rider in a trap, and a held walker is never carried on later", () => {
    const { e, me, t } = riderAt([15, 0.25, 13.2]);
    // A legal floor trap beside the belt, within the trigger reach of the rider.
    e.vol.traps.push({ id: "trapX", pos: [15, 0, 12.85], placedAt: t });
    e.handle(t + 100, me, { v: 2, t: "move", p: [14.92, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing });
    expect(e.vol.heldUntil[me] ?? 0).toBe(0);
    expect(e.vol.traps).toHaveLength(1);
    // A walker held while the server still sees it on the belt: no advance during the hold, and no
    // jump when the hold ends.
    e.vol.heldUntil[me] = t + 4100;
    let tt = runTicks(e, t + 100, 4000);
    expect(e.vol.pos[me]!.pos[0]).toBeCloseTo(14.92, 6);
    tt = runTicks(e, tt, 400);
    expect(e.vol.pos[me]!.pos[0]).toBeGreaterThan(14.92 - 0.8 * 0.5 - 0.05);
  });

  it("ignores the answer to an earlier belt correction after a later one (re-review of PR #24)", () => {
    // Astra's case: the first correction leaves the rider on the belt near the west end, the second
    // puts it on the floor; the late answer to the first must not restore the belt position.
    const { e, me, t } = riderAt([10.61, 0.25, 13.2]);
    const acks: number[] = [];
    let tt = t;
    for (let i = 0; i < 4; i++) {
      tt += 100;
      e.runTimers(tt);
      e.tick(tt);
      for (const m of e.drain() as { msg?: { t?: string; reason?: string; ack?: number } }[]) if (m.msg?.t === "correction" && m.msg.reason === "belt") acks.push(m.msg.ack!);
    }
    expect(acks).toHaveLength(2);
    const floor = e.vol.pos[me]!.pos;
    expect(floor[1]).toBeCloseTo(0, 6);
    e.handle(tt + 5, me, { v: 2, t: "move", p: [10.37, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: acks[0] });
    expect(e.vol.pos[me]!.pos).toEqual(floor);
    expect(e.vol.pos[me]!.belt).toBeUndefined();
    e.handle(tt + 10, me, { v: 2, t: "move", p: floor, yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: acks[1] });
    expect(e.vol.pos[me]!.syncUntil).toBeUndefined();
  });

  it("starts movement credit at the release of a silent trap hold (re-review of PR #24)", () => {
    const { e, me, t } = riderAt([15, 0, 11.5]);
    const ps = e.vol.pos[me]!;
    delete ps.belt;
    // A 4 s hold with no uploads (a still client sends nothing), then a 1.5 m move 1 ms after it.
    e.vol.heldUntil[me] = t + 4000;
    const tt = runTicks(e, t, 4000);
    e.handle(t + 4001, me, { v: 2, t: "move", p: [13.5, 0, 11.5], yaw: 0, pitch: 0, posture: Posture.standing });
    expect(JSON.stringify(e.drain())).toContain('"correction"');
    expect(e.vol.pos[me]!.pos[0]).toBe(15);
    expect(tt).toBeGreaterThan(t);
  });

  it("ignores a superseded correction's answer after the wait too; the latest answer and an old client still resume (re-review of PR #24)", () => {
    const run = () => {
      const { e, me, t } = riderAt([10.61, 0.25, 13.2]);
      const acks: number[] = [];
      let tt = t;
      for (let i = 0; i < 4; i++) {
        tt += 100;
        e.runTimers(tt);
        e.tick(tt);
        for (const m of e.drain() as { msg?: { t?: string; reason?: string; ack?: number } }[]) if (m.msg?.t === "correction" && m.msg.reason === "belt") acks.push(m.msg.ack!);
      }
      expect(acks).toHaveLength(2);
      return { e, me, t, acks, floor: [...e.vol.pos[me]!.pos] as Vec3 };
    };
    const old = [10.37, 0.25, 13.2] as Vec3;
    // The answer to correction 1, 1001 ms after correction 2 (the wait is over): still stale.
    {
      const { e, me, t, acks, floor } = run();
      e.handle(t + 1401, me, { v: 2, t: "move", p: old, yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: acks[0] });
      expect(e.vol.pos[me]!.pos).toEqual(floor);
      expect(e.vol.pos[me]!.belt).toBeUndefined();
      // Before the wait ends too.
      e.handle(t + 1402, me, { v: 2, t: "move", p: old, yaw: 0, pitch: 0, posture: Posture.standing, ack: acks[0] });
      expect(e.vol.pos[me]!.pos).toEqual(floor);
      // The latest answer is accepted after the wait, and so are later plain uploads.
      e.handle(t + 1450, me, { v: 2, t: "move", p: floor, yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: acks[1] });
      e.handle(t + 1550, me, { v: 2, t: "move", p: [floor[0] - 0.2, 0, floor[2]], yaw: 0, pitch: 0, posture: Posture.standing });
      expect(e.vol.pos[me]!.pos[0]).toBeCloseTo(floor[0] - 0.2, 6);
      // Correction 1's answer is still stale after other accepted uploads.
      e.handle(t + 1650, me, { v: 2, t: "move", p: old, yaw: 0, pitch: 0, posture: Posture.standing, resync: true, ack: acks[0] });
      expect(e.vol.pos[me]!.pos[0]).toBeCloseTo(floor[0] - 0.2, 6);
    }
    // An old client (no ack) resumes once the 1 s wait is over, checked from the advanced position.
    {
      const { e, me, t, floor } = run();
      e.handle(t + 1000, me, { v: 2, t: "move", p: floor, yaw: 0, pitch: 0, posture: Posture.standing, resync: true });
      expect(e.vol.pos[me]!.syncUntil).toBeDefined();
      e.handle(t + 1401, me, { v: 2, t: "move", p: [floor[0] - 0.1, 0, floor[2]], yaw: 0, pitch: 0, posture: Posture.standing });
      expect(e.vol.pos[me]!.pos[0]).toBeCloseTo(floor[0] - 0.1, 6);
      expect(e.vol.pos[me]!.syncUntil).toBeUndefined();
    }
  });
});
