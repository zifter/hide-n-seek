// Cases from the review of PR #38.
import { describe, expect, it } from "vitest";
import { BODY, MOVE, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { step, type Body } from "../../src/shared/physics";
import { MouseBrain, rng, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import { onScreen } from "../../src/worker/bots/perceive";
import type { Percept } from "../../src/worker/bots/types";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "./helpers";

function claims(): SpotClaims {
  const owners = new Map<string, string>();
  return {
    claim: (bot, spot) => {
      for (const [k, v] of owners) if (v === bot) owners.delete(k);
      owners.set(spot, bot);
    },
    takenBy: (spot) => owners.get(spot) ?? null,
    run: () => true,
    home: () => undefined,
    light: () => true,
    rescue: { run: () => true, home: () => undefined },
    leave: () => undefined,
  };
}

const spot = (id: string) => FLAT.hidingSpots.find((s) => s.id === id)!;

function percept(phase: Percept["phase"], now: number, body: Body, seen: Percept["seen"]): Percept {
  return { phase, now, self: { pos: body.pos, yaw: 0, onGround: body.onGround }, seen, objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal" };
}

describe("the cat does not get stuck", () => {
  it("leaves a mouse on the high shelf alone and keeps searching", () => {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "normal" });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const d = new BotDriver();
    let swings = 0;
    const startSwing = e.startSwing.bind(e);
    e.startSwing = (p, yaw, now) => {
      if (e.state.phase === "seeking" && !p.swing && now >= p.nextSwingAt) swings++;
      startSwing(p, yaw, now);
    };
    const end = T0 + ROUND.hidingMs + e.state.seekingMs;
    const path: Vec3[] = [];
    for (let now = T0; now < end; now += 50) {
      // The human mouse sits on the shelf.
      const h = e.player(me)!;
      h.pos = [...spot("on-shelf").pos] as Vec3;
      e.advance(now);
      d.tick(e, now);
      if ((now - T0) % 1000 === 0 && e.state.phase === "seeking") path.push([...e.seeker()!.pos] as Vec3);
      e.out = [];
    }
    expect(e.state.results?.outcome ?? "hiders").toBe("hiders");
    expect(swings).toBeLessThan(5);
    // It walked on during the last minute.
    let walked = 0;
    for (let i = path.length - 60; i < path.length; i++) walked += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![2] - path[i - 1]![2]);
    expect(walked).toBeGreaterThan(10);
  });
});

describe("fleeing mice", () => {
  it("a mouse under the kitchen table leaves by its tested leg and gets away", () => {
    const c = claims();
    const b = new MouseBrain(FLAT, spot("under-kitchen-table"), "m1", c, rng(1));
    let body: Body = { pos: [...spot("under-kitchen-table").pos] as Vec3, vy: 0, onGround: true };
    b.think(percept("hiding", 0, body, []), body);
    // The cat runs at it from the kitchen door.
    const cat = (i: number) => ({ kind: "cat" as const, pos: [10.8, 0, 5.2 - i * 0.05] as Vec3, yaw: Math.PI, track: 1 });
    let now = 1000;
    for (let i = 0; i < 60 * 8; i++, now += 1000 / 60) {
      const intent = b.think(percept("seeking", now, body, i < 30 ? [cat(i)] : []), body);
      body = step(body, { vx: intent.vx, vz: intent.vz, jump: intent.jump }, MOVE.dt, FLAT, BODY.mouse);
    }
    expect(Math.hypot(body.pos[0] - 10.8, body.pos[2] - 2.5)).toBeGreaterThan(3);
  });

  it("mice fleeing the same cat choose different spots", () => {
    const c = claims();
    const brains = ["beside-fridge", "under-bench", "beside-washer"].map((id, i) => new MouseBrain(FLAT, spot(id), `m${i}`, c, rng(i + 7)));
    const cat = { kind: "cat" as const, pos: [11, 0, 6.5] as Vec3, yaw: -Math.PI / 2, track: 1 };
    for (const [i, b] of brains.entries()) {
      const s = spot(["beside-fridge", "under-bench", "beside-washer"][i]!);
      const body: Body = { pos: [...s.pos] as Vec3, vy: 0, onGround: true };
      b.think(percept("seeking", 0, body, []), body);
      b.think(percept("seeking", 100, { ...body, pos: [s.pos[0], 0, s.pos[2]] }, [{ ...cat, pos: [s.pos[0] + 1, 0, s.pos[2]] }]), body);
    }
    const chosen = ["m0", "m1", "m2"].map((id) => FLAT.hidingSpots.find((s) => c.takenBy(s.id) === id)!.id);
    expect(new Set(chosen).size).toBe(3);
  });
});

describe("cat perception at close range", () => {
  it("does not see a mouse right behind it or below the frame a step away", () => {
    const cat: Vec3 = [7, 0, 8];
    expect(onScreen("cat", cat, 0, { id: "m", kind: "mouse", pos: [7, 0, 7.75] }, FLAT.boxes, "hard")).toBe(false);
    expect(onScreen("cat", cat, 0, { id: "m", kind: "mouse", pos: [7, 0, 8.8] }, FLAT.boxes, "hard")).toBe(false);
    expect(onScreen("cat", cat, 0, { id: "m", kind: "mouse", pos: [7, 0, 9.3] }, FLAT.boxes, "hard")).toBe(true);
  });
});

describe("ghost bots", () => {
  it("move away from where they were caught, never lingering by a hiding mouse", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    let now = T0;
    for (; now < T0 + ROUND.hidingMs + 100; now += 50) {
      e.advance(now);
      d.tick(e, now);
      e.out = [];
    }
    const [g, survivor] = e.hidersInPlay();
    g!.role = "ghost";
    g!.caughtAt = 1000;
    survivor!.pos = [g!.pos[0] + 0.3, g!.pos[1], g!.pos[2]];
    let near = 0;
    for (const end = now + 5000; now < end; now += 50) {
      e.advance(now);
      d.tick(e, now);
      e.out = [];
      if (Math.hypot(g!.pos[0] - survivor!.pos[0], g!.pos[1] - survivor!.pos[1], g!.pos[2] - survivor!.pos[2]) < 1) near += 50;
    }
    expect(near).toBeLessThan(2000);
  });
});

describe("bounded bot work", () => {
  it("a round with 1 human and 9 bots keeps the tick well inside the limits (Node measurement)", () => {
    const e: RoomEngine = newRoom({ role: "seeker", bots: 9, difficulty: "hard" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    const ticks: number[] = [];
    const bots: number[] = [];
    const me = e.players.find((p) => !p.bot)!;
    for (let now = T0; now < T0 + ROUND.hidingMs + e.state.seekingMs && e.state.phase !== "results"; now += 50) {
      const t0 = performance.now();
      e.advance(now);
      const t1 = performance.now();
      d.tick(e, now);
      const t2 = performance.now();
      for (const p of e.players) if (!p.bot) e.statesFor(p);
      void me;
      e.out = [];
      ticks.push(performance.now() - t0);
      bots.push(t2 - t1);
    }
    const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)]!;
    console.log(`ticks ${ticks.length}: median ${q(ticks, 0.5).toFixed(3)} ms, p99 ${q(ticks, 0.99).toFixed(3)} ms, bots median ${q(bots, 0.5).toFixed(3)} ms`);
    expect(q(ticks, 0.5)).toBeLessThan(5);
    expect(q(ticks, 0.99)).toBeLessThan(12);
    expect(q(bots, 0.5)).toBeLessThan(3);
  });
});

describe("re-review of PR #38", () => {
  it("the first tick after a restore with a ghost bot does not crash, and the ghost drifts", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    let now = T0;
    const first = new BotDriver();
    for (; now < T0 + ROUND.hidingMs + 100; now += 50) {
      e.advance(now);
      first.tick(e, now);
      e.out = [];
    }
    const g = e.bots().find((b) => b.role === "hider")!;
    g.role = "ghost";
    g.caughtAt = 0;
    const start = [...g.pos];
    // A restart: a fresh driver meets a round with a ghost bot.
    const d = new BotDriver();
    for (const end = now + 2000; now < end; now += 50) {
      e.advance(now);
      d.tick(e, now);
      e.out = [];
    }
    expect(Math.hypot(g.pos[0] - start[0]!, g.pos[1] - start[1]!, g.pos[2] - start[2]!)).toBeGreaterThan(0.5);
  });

  it("the cat does not see a mouse diagonally below its frame", () => {
    expect(onScreen("cat", [7, 0, 8], 0, { id: "m", kind: "mouse", pos: [7.72, 0, 8.7] }, FLAT.boxes, "hard")).toBe(false);
  });
});
