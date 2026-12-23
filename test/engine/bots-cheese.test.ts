// Bots and the cheese (specs cheese-heist, bot-players): runs by mouse bots, clues for the bot cat.
import { describe, expect, it } from "vitest";
import { BOT_LEVEL, BOT_TUNING, CHEESE, MOVE, ROUND } from "../../src/shared/constants";
import { piecesAt } from "../../src/shared/cheese";
import type { Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import type { Body } from "../../src/shared/physics";
import { angleDiff, MouseBrain, rng, SeekerBrain } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import type { CheesePercept, Percept } from "../../src/worker/bots/types";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "./helpers";

const SEEK = T0 + ROUND.hidingMs;
const spotPos = (id: string) => FLAT.cheeseSpots.find((s) => s.id === id)!.pos;

/** A solo room with a human cat who looks into a corner far from everything. */
function round(difficulty: "normal" | "hard", code: string): { e: RoomEngine; d: BotDriver } {
  const e = newRoom({ role: "seeker", bots: 4, difficulty });
  e.state.code = code;
  join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
  const cat = e.seeker()!;
  expect(cat.bot).toBe(false);
  return { e, d: new BotDriver() };
}

const quiet: CheesePercept = { delivered: 0, carrying: false, pieces: [], spots: [], crumbs: [] };
const percept = (now: number, body: Body, yaw: number, cheese: Partial<CheesePercept>, seen: Percept["seen"] = []): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw, onGround: true }, seen, objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", cheese: { ...quiet, ...cheese } });

describe("mouse bots and the cheese", () => {
  it("fetch pieces after a calm time and bring them to a hole at a carrier's speed, without a jump or a correction", () => {
    let delivered = 0;
    for (const code of ["CHSA", "CHSB", "CHSC"]) {
      const { e, d } = round("hard", code);
      let corrections = 0;
      const move = e.move.bind(e);
      e.move = (p, pos, yaw, air, now) => {
        const before = p.pos;
        const loaded = !!e.carriedBy(p);
        move(p, pos, yaw, air, now);
        if (!p.bot) return;
        if (p.pos === before && pos.some((v, i) => Math.abs(v - before[i]!) > 1e-6)) corrections++;
        if (!loaded || p.pos === before) return;
        expect(Math.hypot(pos[0] - before[0], pos[2] - before[2])).toBeLessThanOrEqual(MOVE.carrierSpeed * 0.0667 + 1e-6);
        expect(pos[1] - before[1]).toBeLessThanOrEqual(MOVE.stepUp + 1e-3);
      };
      let first = 0;
      for (let now = T0; e.state.phase !== "results" && now < T0 + 300_000; now += 50) {
        // The cat stands in a corner of the kitchen with its face to the wall.
        const cat = e.seeker();
        if (cat && e.state.phase === "seeking") Object.assign(cat, { pos: [13.6, 0, 5.5] as Vec3, yaw: Math.PI / 2 });
        e.advance(now);
        d.tick(e, now);
        const n = e.state.cheese.filter((c) => c.state === "delivered").length;
        if (e.state.cheese.some((c) => c.state === "carried")) first ||= now;
        delivered = Math.max(delivered, n);
        e.out = [];
      }
      expect(corrections).toBe(0);
      if (first) expect(first - SEEK).toBeGreaterThan(BOT_LEVEL.hard.cheeseCalmMs);
    }
    expect(delivered).toBeGreaterThan(0);
  });

  it("nearly at a hole it runs for it, with the cat right there; farther off it lets go", () => {
    const drops = (x: number, catX: number) => {
      const spot = FLAT.hidingSpots[0]!;
      const b = new MouseBrain(FLAT, spot, "m1", { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined }, rng(2));
      const body: Body = { pos: [x, 0, 8.4], vy: 0, onGround: true };
      const cat = { kind: "cat" as const, pos: [catX, 0, 8.4] as Vec3, yaw: -Math.PI / 2, track: 1 };
      return [0, 50, 100, 150, 200].some((now) => b.think(percept(now, body, Math.PI / 2, { carrying: true }, [cat]), body).drop);
    };
    expect(drops(0.7, 2.1)).toBe(false);
    expect(drops(3, 4.4)).toBe(true);
  });

  it("do not finish a take while nobody is connected", () => {
    const { e } = round("hard", "CHSE");
    e.advance(SEEK);
    const bot = e.hidersInPlay()[0]!;
    const at = e.state.cheese[0]!.pos;
    Object.assign(bot, { pos: [at[0], at[1], at[2] + 0.3] as Vec3, air: false });
    e.startTake(bot, e.state.cheese[0]!.id, SEEK + 100);
    expect(bot.take).not.toBeNull();
    e.disconnect("c1", SEEK + 600);
    e.advance(SEEK + 1300);
    expect(e.state.cheese[0]!.state).toBe("home");
  });

  it("one at a time goes for cheese, with a rest in between", () => {
    const { e, d } = round("hard", "CHSD");
    let done = 0;
    let homeAt = 0;
    for (let now = T0; e.state.phase !== "results" && now < T0 + 300_000; now += 50) {
      const cat = e.seeker();
      if (cat && e.state.phase === "seeking") Object.assign(cat, { pos: [13.6, 0, 5.5] as Vec3, yaw: Math.PI / 2 });
      e.advance(now);
      d.tick(e, now);
      expect(e.hidersInPlay().filter((p) => e.carriedBy(p) || p.take).length).toBeLessThanOrEqual(1);
      const n = e.state.cheese.filter((c) => c.state === "delivered").length;
      if (n > done) homeAt = now;
      done = Math.max(done, n);
      if (homeAt && now - homeAt < BOT_LEVEL.hard.cheeseCalmMs * BOT_TUNING.cheeseRest && e.state.phase === "seeking") expect(e.state.cheese.some((c) => c.state === "carried")).toBe(false);
      e.out = [];
    }
    expect(done).toBeGreaterThan(1);
  });
});

describe("the bot cat's clues", () => {
  /** Where the cat is after `ms` with these percepts. */
  function walk(clues: (now: number, pos: Vec3) => Partial<CheesePercept>, ms: number, seed = 5) {
    const brain = new SeekerBrain(FLAT, rng(seed));
    const pos: Vec3 = [...FLAT.catSpawn.pos] as Vec3;
    let yaw = FLAT.catSpawn.yaw;
    const track: { pos: Vec3; yaw: number }[] = [];
    for (let now = 0; now < ms; now += 50) {
      const body: Body = { pos: [...pos] as Vec3, vy: 0, onGround: true };
      const i = brain.think(percept(now, body, yaw, clues(now, pos)), body);
      yaw = i.yaw;
      pos[0] += i.vx * 0.05;
      pos[2] += i.vz * 0.05;
      track.push({ pos: [...pos] as Vec3, yaw });
    }
    return {
      pos,
      near: (p: Vec3) => Math.min(...track.map((t) => Math.hypot(t.pos[0] - p[0], t.pos[2] - p[2]))),
      /** Whether it looked straight at a place from up to 4 m away with nothing in between. */
      lookedAt: (p: Vec3) =>
        track.some((t) => {
          const [dx, dz] = [p[0] - t.pos[0], p[2] - t.pos[2]];
          return Math.hypot(dx, dz) < 4 && Math.abs(angleDiff(t.yaw, Math.atan2(dx, dz))) < 0.1 && lineOfSight([t.pos[0], 0.88, t.pos[2]], [p[0], p[1] + 0.18, p[2]], FLAT.boxes);
        }),
    };
  }

  it("a spot seen empty after it was seen full draws it there; one it never saw full does not", () => {
    const at = spotPos("kitchen-table");
    const missing = walk((now) => ({ spots: [{ id: "kitchen-table", full: now < 500 }] }), 6000);
    const unknown = walk(() => ({ spots: [{ id: "kitchen-table", full: false }] }), 6000);
    const nothing = walk(() => ({}), 6000);
    expect(missing.near(at)).toBeLessThan(2.5);
    expect(unknown.pos).toEqual(nothing.pos);
  });

  it("the counter going up sends it to look at a mouse hole, not always the same one", () => {
    const looked = [1, 2, 3, 4, 5, 6].map((seed) => {
      const r = walk((now) => ({ delivered: now < 500 ? 0 : 1 }), 7000, seed);
      return FLAT.mouseHoles.filter((h) => r.lookedAt(h.pos)).map((h) => h.id);
    });
    for (const l of looked) expect(l.length).toBeGreaterThan(0);
    expect(new Set(looked.flat()).size).toBe(2);
  });

  it("follows crumbs to the end that is nearer to a hole", () => {
    const trail: Vec3[] = [4, 3.5, 3, 2.5, 2].map((x) => [x, 0, 8.4]);
    for (const seed of [2, 4, 5, 6]) {
      expect(walk(() => ({ crumbs: trail }), 6000, seed).lookedAt([2, 0, 8.4]), `seed ${seed}`).toBe(true);
      expect(walk(() => ({}), 6000, seed).near([2, 0, 8.4]), `seed ${seed} without crumbs`).toBeGreaterThan(4);
    }
  });

  it("goes for a mouse with cheese before a slightly nearer one without", () => {
    const brain = new SeekerBrain(FLAT, rng(3));
    const body: Body = { pos: [7, 0, 8], vy: 0, onGround: true };
    const seen: Percept["seen"] = [
      { kind: "mouse", pos: [10, 0, 8], yaw: 0, track: 1 },
      { kind: "mouse", pos: [3, 0, 8], yaw: 0, track: 2, cheese: true },
    ];
    expect(brain.think(percept(0, body, 0, {}, seen), body).vx).toBeLessThan(0);
  });

  it("the driver shows it crumbs and spots only on its screen, and a mouse what its marks show", () => {
    const e = newRoom({ role: "mouse", bots: 3, difficulty: "hard" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    d.tick(e, T0);
    e.advance(SEEK);
    e.state.cheese = piecesAt(["armchair", "kitchen-table", "counter"].map((id) => FLAT.cheeseSpots.find((s) => s.id === id)!));
    const cat = e.seeker()!;
    const me = e.players.find((p) => !p.bot)!;
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: me.id });
    const got = new Map<string, Percept>();
    type Bots = Map<string, { brain: { think(p: Percept): unknown } }>;
    for (const [id, st] of (d as unknown as { bots: Bots }).bots) st.brain.think = (p) => (got.set(id, p), { vx: 0, vz: 0, jump: false, swing: false, yaw: p.self.yaw });
    // I walk along the hall with the cheese; the cat stands behind me and looks my way.
    cat.pos = [7, 0, 8];
    cat.yaw = -Math.PI / 2;
    for (let i = 0; i <= 40; i++) {
      me.pos = [6 - i * 0.05, 0, 8];
      me.groundY = 0;
      d.tick(e, SEEK + i * 50);
    }
    const seen = got.get(cat.id)!;
    expect(seen.cheese!.crumbs.length).toBeGreaterThan(2);
    expect(seen.cheese!.pieces).toEqual([]);
    expect(seen.cheese!.spots).toEqual([]);
    expect(seen.seen.find((o) => o.kind === "mouse")!.cheese).toBe(true);
    const mouse = [...got].find(([id]) => id !== cat.id)![1];
    expect(mouse.cheese!.pieces.map((p) => p.id)).toEqual(["c2", "c3"]);
    expect(mouse.cheese!.crumbs).toEqual([]);
    // It turns away: nothing of it is left on its screen; and crumbs go after their time.
    cat.yaw = Math.PI / 2;
    d.tick(e, SEEK + 2100);
    expect(got.get(cat.id)!.cheese!.crumbs).toEqual([]);
    cat.yaw = -Math.PI / 2;
    e.state.cheese[0]!.state = "delivered";
    e.state.cheese[0]!.carrier = null;
    d.tick(e, SEEK + 2100 + CHEESE.crumbMs);
    expect(got.get(cat.id)!.cheese!.crumbs).toEqual([]);
  });
});
