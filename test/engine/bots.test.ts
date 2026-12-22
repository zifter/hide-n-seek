import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BODY, BOT_LEVEL, MOVE, ROOM, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { BotDriver } from "../../src/worker/bots/driver";
import { MouseBrain, rng, SeekerBrain } from "../../src/worker/bots/brain";
import { objectOnScreen, onScreen, Sight, tailInView } from "../../src/worker/bots/perceive";
import type { Percept } from "../../src/worker/bots/types";
import { step, type Body } from "../../src/shared/physics";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "./helpers";

/** Runs the room like the Durable Object's loop: 50 ms ticks of deadlines and bots. */
function run(e: RoomEngine, d: BotDriver, from: number, to: number, each?: (now: number) => boolean | void): number {
  let now = from;
  for (; now <= to; now += 50) {
    e.advance(now);
    d.tick(e, now);
    e.out = [];
    if (each?.(now)) break;
  }
  return now;
}

describe("bot brains (spec bot-players)", () => {
  it("cannot import room state, the room or perception", () => {
    const src = readFileSync(new URL("../../src/worker/bots/brain.ts", import.meta.url), "utf8");
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const bad of ["../engine", "../room", "./perceive", "./driver"]) expect(imports).not.toContain(bad);
  });
});

describe("bot perception", () => {
  const cat: Vec3 = [5, 0, 8];
  it("does not see a mouse behind a wall", () => {
    expect(onScreen("cat", [2, 0, 5], 0, { id: "m", kind: "mouse", pos: [2, 0, 7] }, FLAT.boxes, "hard")).toBe(false);
  });
  it("does not see a mouse behind it", () => {
    expect(onScreen("cat", cat, Math.PI / 2, { id: "m", kind: "mouse", pos: [3, 0, 8] }, FLAT.boxes, "hard")).toBe(false);
  });
  it("sees a mouse in front in the open", () => {
    expect(onScreen("cat", cat, Math.PI / 2, { id: "m", kind: "mouse", pos: [8, 0, 8] }, FLAT.boxes, "normal")).toBe(true);
  });
  it("simplification: the size test is the view range (easy sees less far than hard)", () => {
    const far = { id: "m", kind: "mouse" as const, pos: [13, 0, 8] as Vec3 };
    expect(onScreen("cat", [1, 0, 8], Math.PI / 2, far, FLAT.boxes, "easy")).toBe(false);
    expect(onScreen("cat", [1, 0, 8], Math.PI / 2, far, FLAT.boxes, "hard")).toBe(true);
  });
  it("simplification: a mouse bot sees the cat all around within its range", () => {
    expect(onScreen("mouse", [6, 0, 8], Math.PI / 2, { id: "c", kind: "cat", pos: [4, 0, 8] }, FLAT.boxes, "normal")).toBe(true);
  });

  it("ignores a brief glimpse shorter than the reaction time", () => {
    const s = new Sight();
    const m = { id: "m", kind: "mouse" as const, pos: [8, 0, 8] as Vec3 };
    expect(s.update(0, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    expect(s.update(300, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    expect(s.update(310, [], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    // Back in view: the clock starts again, and the track number is new.
    expect(s.update(400, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    const seen = s.update(900, [m], BOT_LEVEL.normal.reactionMs);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.track).toBe(2);
  });
});

describe("bots in a room", () => {
  it("mouse bots hide in different spots, through the same movement checks as humans", () => {
    const e = newRoom({ role: "seeker", bots: 5, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    let corrections = 0;
    const orig = e.move.bind(e);
    e.move = (p, pos, yaw, air, now) => {
      const before = p.pos;
      orig(p, pos, yaw, air, now);
      if (p.bot && p.pos === before && pos.some((v, i) => Math.abs(v - before[i]!) > 1e-6)) corrections++;
    };
    run(e, d, T0, T0 + ROUND.hidingMs - 50);
    const spots = e.bots().map((b) => FLAT.hidingSpots.findIndex((s) => Math.hypot(s.pos[0] - b.pos[0], s.pos[2] - b.pos[2]) < 0.3 && Math.abs(s.pos[1] - b.pos[1]) < 0.05));
    expect(spots.filter((i) => i >= 0)).toHaveLength(5);
    expect(new Set(spots).size).toBe(5);
    expect(corrections).toBe(0);
  });

  it("a bot cat searches and catches a mouse standing in the open; the round ends", () => {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "hard" });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const d = new BotDriver();
    const end = T0 + ROUND.hidingMs + e.state.seekingMs + 100;
    let over = false;
    run(e, d, T0, end, () => (over ||= e.state.phase === "results"));
    // The round ended early (and with bots the next one may have started); look at its results.
    expect(over).toBe(true);
    const line = e.state.results!.lines.find((l) => l.id === me)!;
    expect(line.caughtAt).not.toBeNull();
    expect(e.state.results!.outcome).toBe("seeker");
  });

  it("a bot round with a human cat plays to the end by time", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "easy" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    run(e, d, T0, T0 + ROUND.hidingMs + 100);
    // With an idle cat they would win by the cheese before the time is up (bots-cheese.test.ts).
    e.state.cheese = [];
    run(e, d, T0 + ROUND.hidingMs + 150, T0 + ROUND.hidingMs + e.state.seekingMs + 100);
    expect(e.state.results!.outcome).toBe("hiders");
  });

  it("bots freeze while the only human is offline", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    run(e, d, T0, T0 + 2000);
    e.disconnect("c1", T0 + 2000);
    const before = e.bots().map((b) => [...b.pos]);
    run(e, d, T0 + 2050, T0 + 6000);
    expect(e.bots().map((b) => [...b.pos])).toEqual(before);
    void ROOM;
  });
});

describe("bots and disguises (spec bot-players)", () => {
  const box = (p: Vec3) => ({ min: [p[0] - 0.06, p[1], p[2] - 0.06] as Vec3, max: [p[0] + 0.06, p[1] + 0.13, p[2] + 0.06] as Vec3 });
  const thing = (id: string, pos: Vec3, wobble: number | null = null, tail: Vec3 | null = null) => ({ id, pos, yaw: 0, box: box(pos), wobble, tail });
  const body = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });

  it("a disguised mouse is observed exactly like a real object", () => {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "hard" });
    const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
    e.advance(T0 + ROUND.hidingMs);
    const cat = e.seeker()!;
    cat.pos = [3.4, 0, 4.5];
    cat.yaw = Math.PI;
    me.pos = [3.4, 0, 2.6];
    e.setMask(me, true, T0 + ROUND.hidingMs);
    expect(me.mask).not.toBeNull();
    const d = new BotDriver();
    const seen: Percept[] = [];
    const spy = vi.spyOn(SeekerBrain.prototype, "think").mockImplementation((p) => (seen.push(p), { vx: 0, vz: 0, jump: false, yaw: p.self.yaw + 0.05, swing: false }));
    // One look all around the room.
    for (let now = T0 + ROUND.hidingMs; now < T0 + ROUND.hidingMs + 6500; now += 50) d.tick(e, now);
    spy.mockRestore();
    expect(seen.every((p) => p.seen.length === 0)).toBe(true);
    const objects = seen.flatMap((p) => p.objects);
    const isMine = (o: Percept["objects"][number]) => Math.hypot(o.pos[0] - 3.4, o.pos[2] - 2.6) < 0.01;
    expect(objects.some(isMine)).toBe(true);
    expect(objects.some((o) => !isMine(o))).toBe(true);
    // The same fields as the real ones, and nothing that names a player.
    for (const o of objects) expect(Object.keys(o).sort()).toEqual(["box", "pos", "tail", "track", "wobble", "yaw"]);
    expect(JSON.stringify(seen)).not.toContain(`"${me.id}"`);
  });

  it("does not see a tail through another disguised mouse", () => {
    const e = newRoom({ role: "mouse", bots: 2, difficulty: "hard" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const now = T0 + ROUND.hidingMs;
    e.advance(now);
    const cat = e.seeker()!;
    const still = vi.spyOn(MouseBrain.prototype, "think").mockImplementation((p) => ({ vx: 0, vz: 0, jump: false, yaw: p.self.yaw, swing: false }));
    const [front, back] = e.hidersInPlay();
    cat.pos = [8.5, 0, 3];
    cat.yaw = Math.PI;
    const jar = (z: number, tail: number) => ({ slot: "floor-jar", seed: 1, tail, turn: 0, since: now, z });
    back!.pos = [8.5, 0, 1];
    back!.mask = jar(1, 0);
    const look = (hidden: boolean) => {
      front!.pos = hidden ? [8.5, 0, 1.5] : [13, 0, 9];
      front!.mask = jar(1.5, Math.PI);
      const seen: Percept[] = [];
      const spy = vi.spyOn(SeekerBrain.prototype, "think").mockImplementation((p) => (seen.push(p), { vx: 0, vz: 0, jump: false, yaw: p.self.yaw, swing: false }));
      const d = new BotDriver();
      for (let t = now; t < now + 1500; t += 50) d.tick(e, t);
      spy.mockRestore();
      return seen.some((p) => p.objects.some((o) => o.tail && Math.abs(o.pos[2] - 1) < 0.01));
    };
    expect(look(false)).toBe(true);
    expect(look(true)).toBe(false);
    still.mockRestore();
  });

  it("sees a tail only from near, in its view, and not through the object", () => {
    const at: Vec3 = [8, 0, 8];
    const tail: Vec3 = [7.8, 0.03, 8];
    const o = thing("x", at, null, tail);
    expect(tailInView([5.5, 0, 8], Math.PI / 2, o, FLAT.boxes)).toBe(true);
    expect(tailInView([4, 0, 8], Math.PI / 2, o, FLAT.boxes)).toBe(false);
    expect(tailInView([5.5, 0, 8], -Math.PI / 2, o, FLAT.boxes)).toBe(false);
    expect(tailInView([5.5, 0, 8], Math.PI / 2, thing("y", at, null, null), FLAT.boxes)).toBe(false);
  });

  it("a wobble out of view is no event; objects need the reaction time like mice", () => {
    expect(objectOnScreen([5, 0, 8], Math.PI / 2, thing("x", [3, 0, 8], 5), FLAT.boxes, "hard")).toBe(false);
    const s = new Sight();
    const o = thing("x", [8, 0, 8], 5);
    expect(s.objects(0, [o], 300, () => false)).toHaveLength(0);
    expect(s.objects(300, [o], 300, () => false)[0]!.wobble).toBe(5);
  });

  /** The cat 1.2 m from an object that behaves as told; how many of 200 seeds swing at it. */
  function swings(clue: (k: number) => Partial<{ wobble: number; tail: boolean; pos: Vec3; yaw: number }>, ms: number): number {
    let n = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const brain = new SeekerBrain(FLAT, rng(seed * 7919));
      const cat = body([5, 0, 8]);
      for (let k = 0; k * 50 < ms; k++) {
        const pos: Vec3 = clue(k).pos ?? [6.2, 0, 8];
        const i = brain.think({ phase: "seeking", now: T0 + k * 50, self: { pos: cat.pos, yaw: Math.PI / 2, onGround: true }, seen: [], objects: [{ yaw: 0, box: box(pos), track: 1, wobble: null, tail: false, ...clue(k), pos }], mask: { on: false, ready: false }, miceLeft: 1, difficulty: "normal" }, cat);
        if (i.swing) {
          n++;
          break;
        }
      }
    }
    return n;
  }

  it("the cat leaves an object alone that shows nothing", () => {
    expect(swings(() => ({}), 10_000)).toBe(0);
  });
  it("one wobble is one chance, however many ticks it lasts", () => {
    const one = swings((k) => (k >= 10 && k < 14 ? { wobble: 3 } : {}), 2000);
    const chance = BOT_LEVEL.normal.wobbleNotice * (1 - 1.2 / BOT_LEVEL.normal.viewRange);
    expect(one / 200).toBeGreaterThan(chance * 0.6);
    expect(one / 200).toBeLessThan(chance * 1.4);
  });
  it("a tail is noticed sooner or later, an object that moves at once", () => {
    const tail = swings(() => ({ tail: true }), 3000);
    expect(tail).toBeGreaterThan(40);
    expect(tail).toBeLessThan(130);
    expect(swings((k) => ({ pos: [6.2, 0, k < 10 ? 8 : 8.1] }), 2000)).toBe(200);
    // So is one that turns on the spot; facing any way it likes is no clue.
    expect(swings((k) => ({ yaw: 2 + Math.max(0, k - 10) * 0.1 }), 2000)).toBe(200);
    expect(swings(() => ({ yaw: 2 }), 5000)).toBe(0);
  });
  it("swings once at an object that is only an object, then leaves it", () => {
    const brain = new SeekerBrain(FLAT, rng(5));
    const cat = body([5, 0, 8]);
    let n = 0;
    for (let k = 0; k < 200; k++) {
      const pos: Vec3 = [6.2, 0, k < 10 ? 8 : 8.1];
      if (brain.think({ phase: "seeking", now: T0 + k * 50, self: { pos: cat.pos, yaw: Math.PI / 2, onGround: true }, seen: [], objects: [{ pos, yaw: 0, box: box(pos), track: 1, wobble: null, tail: false }], mask: { on: false, ready: false }, miceLeft: 1, difficulty: "normal" }, cat).swing) n++;
    }
    expect(n).toBe(1);
  });

  it("an object that hops on after the swing is no object: the cat swings again", () => {
    const brain = new SeekerBrain(FLAT, rng(5));
    const cat = body([5, 0, 8]);
    let n = 0;
    for (let k = 0; k < 200; k++) {
      // A hop every two seconds.
      const pos: Vec3 = [6.2, k % 40 < 12 ? 0.3 : 0, 8];
      if (brain.think({ phase: "seeking", now: T0 + k * 50, self: { pos: cat.pos, yaw: Math.PI / 2, onGround: true }, seen: [], objects: [{ pos, yaw: 0, box: box(pos), track: 1, wobble: null, tail: false }], mask: { on: false, ready: false }, miceLeft: 1, difficulty: "normal" }, cat).swing) n++;
    }
    expect(n).toBeGreaterThan(1);
  });

  /** A round with a person's disguised mouse at `at`; it hops once and the cat's percepts are kept. */
  function knocks(at: Vec3, catAt: Vec3, disguised = true): Percept[] {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "normal" });
    const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const cat = e.seeker()!;
    cat.pos = [...catAt];
    me.pos = [...at];
    me.groundY = at[1];
    if (disguised) e.setMask(me, true, start);
    expect(!!me.mask).toBe(disguised);
    const seen: Percept[] = [];
    const spy = vi.spyOn(SeekerBrain.prototype, "think").mockImplementation((p) => (seen.push(p), { vx: 0, vz: 0, jump: false, yaw: 0, swing: false }));
    const d = new BotDriver();
    for (let now = start; now < start + 1500; now += 50) {
      me.air = now >= start + 500 && now < start + 1100;
      d.tick(e, now);
    }
    spy.mockRestore();
    return seen;
  }

  it("hears a disguised mouse take off and land from near, by the place only; not from afar", () => {
    const near = knocks([3.4, 0, 2.6], [3.4, 0, 5]).flatMap((p) => p.knocks ?? []);
    expect(near).toEqual([[3.4, 0, 2.6], [3.4, 0, 2.6]]);
    expect(knocks([3.4, 0, 2.6], [12, 0, 8]).flatMap((p) => p.knocks ?? [])).toEqual([]);
    // A plain mouse is no hopping object.
    expect(knocks([3.4, 0, 2.6], [3.4, 0, 5], false).flatMap((p) => p.knocks ?? [])).toEqual([]);
  });

  it("goes to look where it heard a hop, and swings at the object that stands there", () => {
    const at: Vec3 = [5.2, 0, 8];
    let came = 0;
    let swung = 0;
    let without = 0;
    for (let seed = 1; seed <= 20; seed++)
      for (const loud of [true, false]) {
        const brain = new SeekerBrain(FLAT, rng(seed * 7919));
        let b = body([8.5, 0, 8]);
        let yaw = Math.PI / 2;
        let near = false;
        let swing = false;
        for (let k = 0; k < 160 && !swing; k++) {
          const view = objectOnScreen(b.pos, yaw, thing("x", at), FLAT.boxes, "normal");
          const i = brain.think({ phase: "seeking", now: T0 + k * 50, self: { pos: b.pos, yaw, onGround: true }, seen: [], objects: view ? [{ pos: at, yaw: 0, box: box(at), track: 1, wobble: null, tail: false }] : [], knocks: loud && k === 5 ? [at] : [], mask: { on: false, ready: false }, miceLeft: 1, difficulty: "normal" }, b);
          yaw = i.yaw;
          swing = i.swing;
          for (let n = 0; n < 3; n++) b = step(b, { vx: i.vx, vz: i.vz, jump: false }, MOVE.dt, FLAT, BODY.cat);
          near ||= Math.hypot(b.pos[0] - at[0], b.pos[2] - at[2]) < 2;
        }
        if (loud) (came += near ? 1 : 0), (swung += swing ? 1 : 0);
        else without += swing ? 1 : 0;
      }
    expect(came).toBe(20);
    expect(swung).toBeGreaterThan(17);
    expect(without).toBe(0);
  });

  it("mouse bots use the disguise while seeking, hold still in it, and break no rule", () => {
    const e = newRoom({ role: "seeker", bots: 7, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    let refused = 0;
    let moved = 0;
    const used = new Set<string>();
    const move = e.move.bind(e);
    e.move = (p, pos, yaw, air, now) => {
      const before = [...p.pos];
      move(p, pos, yaw, air, now);
      if (p.bot && pos.some((v, i) => Math.abs(v - before[i]!) > 1e-6)) {
        if (p.pos.every((v, i) => v === before[i])) refused++;
        if (p.mask) moved++;
      }
    };
    run(e, d, T0, T0 + ROUND.hidingMs - 50, () => void e.bots().forEach((b) => b.mask && used.add(b.id)));
    expect(used.size).toBe(0);
    run(e, d, T0 + ROUND.hidingMs, T0 + ROUND.hidingMs + 60_000, () => void e.bots().forEach((b) => b.mask && used.add(b.id)));
    expect(used.size).toBeGreaterThanOrEqual(2);
    expect(refused).toBe(0);
    expect(moved).toBe(0);
  });
});
