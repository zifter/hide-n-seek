// Bots and ghost pranks (OpenSpec ghost-pranks): what the cat makes of one it sees, and how ghost bots prank.
import { describe, expect, it } from "vitest";
import { BOT_LEVEL, BOT_TUNING, DISGUISE, LIGHTS, PRANK, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Box, Vec3 } from "../../src/shared/geom";
import type { Light } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { insideForGhost } from "../../src/shared/physics";
import { freeTargets, lampsId, prankTargets, wayTo } from "../../src/shared/pranks";
import { rng, SeekerBrain } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import { GhostBrain, hoverAt } from "../../src/worker/bots/ghost";
import type { Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A bot cat after a person's mouse; the cat only stands and looks where it is put. */
function watched(light: Light = "day") {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 1, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => light, pranks: true });
  const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
  const driver = new BotDriver();
  let now = T0;
  const seen: Percept[] = [];
  const run = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      e.advance((now += 50));
      driver.tick(e, now);
    }
  };
  run(ROUND.hidingMs + 100);
  const cat = e.seeker()!;
  const brain = [...driver["bots"].values()].find((b) => b.role === "seeker")!.brain;
  brain.think = (p) => (seen.push(p), { vx: 0, vz: 0, jump: false, swing: false, yaw: cat.yaw });
  me.pos = [-4, 0, 1];
  return { e, cat, me, run, seen, now: () => now };
}

/** An object on the floor or low, and a place about 2 m from it, or `least`, from which the cat has it on its screen. */
function viewOf(w: ReturnType<typeof watched>, least = 1.8): { slot: string; pos: Vec3 } {
  for (const s of propSources(MAP).values())
    for (const p of MAP.waypoints) {
      const d = apart(p.pos, s.placement.pos);
      if (d < least || d > least + 1.2 || Math.abs(p.pos[1] - s.placement.pos[1]) > 1) continue;
      w.cat.pos = [...p.pos] as Vec3;
      w.cat.yaw = Math.atan2(s.placement.pos[0] - p.pos[0], s.placement.pos[2] - p.pos[2]);
      w.run(700);
      if (w.seen.at(-1)!.objects.some((o) => apart(o.pos, s.placement.pos) < 0.01)) return { slot: s.placement.slot, pos: s.placement.pos };
    }
  throw new Error("nothing in view");
}

describe("a bot cat and pranks", () => {
  it("gets the same of a real object's wobble as of a disguise's, once, and only what it has in view", () => {
    const w = watched();
    const { slot, pos } = viewOf(w);
    // A mouse as the same object, a little nearer to the cat.
    w.me.pos = pos.map((v, i) => (i === 1 ? w.cat.pos[1] : v + (w.cat.pos[i]! - v) * 0.4)) as Vec3;
    w.me.mask = { slot, seed: 5, tail: Math.PI, turn: 0, since: w.now() };
    w.run(700);
    w.seen.length = 0;
    w.run(DISGUISE.wobbleSlotMs * 2);
    const mine = w.seen.filter((p) => p.objects.some((o) => o.wobble !== null));
    expect(mine.length).toBeGreaterThan(0);
    w.me.mask = null;
    w.me.pos = [-4, 0, 1];
    w.run(700);
    w.seen.length = 0;
    w.e.state.pranks!.objects = [{ id: slot, how: "wobble", at: w.now() }];
    w.run(DISGUISE.wobbleMs + 500);
    const wobbles = w.seen.flatMap((p) => p.objects.filter((o) => o.wobble !== null));
    expect(wobbles.length).toBeGreaterThan(0);
    for (const o of wobbles) {
      expect(o.pos).toEqual(pos);
      expect(Object.keys(o).sort()).toEqual(["box", "pos", "tail", "track", "wobble", "yaw"]);
    }
    expect(new Set(wobbles.map((o) => o.wobble)).size).toBe(1);
    // Nothing else in the percept tells one from the other: no field more, and numbers of one kind.
    const form = (p: Percept) => [Object.keys(p).sort(), Object.keys(p.objects.find((o) => o.wobble !== null)!).sort()];
    for (const p of w.seen.filter((x) => x.objects.some((o) => o.wobble !== null))) expect(form(p)).toEqual(form(mine[0]!));
    const numbers = [...new Set([...mine.flatMap((p) => p.objects), ...wobbles].flatMap((o) => (o.wobble === null ? [] : [o.wobble])))];
    expect(numbers).toEqual(numbers.map((_, i) => i));
    // Turned away it sees neither.
    w.cat.yaw += Math.PI;
    w.run(700);
    w.seen.length = 0;
    w.e.state.pranks!.objects = [{ id: slot, how: "wobble", at: w.now() }];
    w.run(DISGUISE.wobbleMs + 500);
    expect(w.seen.flatMap((p) => p.objects.filter((o) => o.wobble !== null))).toEqual([]);
  });

  it("sees nothing fall in a room that has gone dark, though it saw the object before", () => {
    for (const dark of [false, true]) {
      const w = watched("evening");
      const { slot } = viewOf(w, LIGHTS.lantern + 0.6);
      if (dark) w.e.state.lamps!.dark = MAP.rooms.map((r) => ({ room: r.id, since: w.now(), until: w.now() + 60_000 }));
      w.run(100);
      w.seen.length = 0;
      w.e.state.pranks!.objects = [{ id: slot, how: "fall", at: w.now() }];
      w.run(2000);
      expect(w.seen.some((p) => p.objects.some((o) => o.lying)), `dark ${dark}`).toBe(!dark);
    }
  });

  it("goes to look where something fell in its view, half of the time", () => {
    let went = 0;
    const random = rng(3);
    for (let i = 0; i < 40; i++) {
      const b = new SeekerBrain(MAP, random);
      const o = { pos: [0, 0, 2] as Vec3, yaw: 0, box: { min: [-0.1, 0, 1.9], max: [0.1, 0.2, 2.1] } as Box, track: 1, wobble: null, tail: false };
      const p = { now: T0, objects: [o] } as unknown as Percept;
      Object.assign(p, { seen: [], level: BOT_LEVEL.normal, difficulty: "normal" });
      b["watchObjects"](p, [0, 0, 0]);
      const fallen = { ...p, now: T0 + 50, objects: [{ ...o, lying: true }] };
      b["watchObjects"](fallen, [0, 0, 0]);
      const first = b["lastSeen"];
      b["lastSeen"] = null;
      // It lies on: that is no news.
      b["watchObjects"]({ ...fallen, now: T0 + 100 }, [0, 0, 0]);
      expect(b["lastSeen"]).toBeNull();
      if (first) went++;
    }
    expect(went).toBeGreaterThan(10);
    expect(went).toBeLessThan(30);
  });

  it("knows that an object on its side is no mouse", () => {
    const w = watched();
    const { slot, pos } = viewOf(w);
    w.e.state.pranks!.objects = [{ id: slot, how: "fall", at: w.now() }];
    w.run(3000);
    expect(w.seen.at(-1)!.objects.find((o) => apart(o.pos, pos) < 0.01)).toMatchObject({ lying: true, wobble: null });
  });

  it("notices the lamps of its own room only", () => {
    const w = watched("evening");
    w.cat.pos = [1.2, 0, 3];
    for (const [room, times] of [["living", 1], ["kitchen", 0]] as const) {
      w.seen.length = 0;
      w.e.state.pranks!.objects = [{ id: lampsId(room), how: "dim", at: w.now() }];
      w.run(PRANK.dimMs);
      expect(new Set(w.seen.flatMap((p) => (p.dim ? [p.dim.id] : []))).size, room).toBe(times);
    }
    w.e.state.lamps!.dark = [{ room: "living", since: w.now(), until: w.now() + 60_000 }];
    w.seen.length = 0;
    w.e.state.pranks!.objects = [{ id: lampsId("living"), how: "dim", at: w.now() }];
    w.run(PRANK.dimMs);
    expect(w.seen.some((p) => p.dim)).toBe(false);
  });
});

describe("ghost bots", () => {
  const targets = freeTargets(MAP, null, [], 0);
  const cat = MAP.catSpawn.pos;

  it("prank near the cat after their rest, and leave breaks for others", () => {
    let k = 0;
    const g = new GhostBrain(() => (k = (k + 0.37) % 1));
    const pranks: number[] = [];
    let self: Vec3 = [...cat] as Vec3;
    let last: number | null = null;
    for (let now = 0; now < 200_000; now += 50) {
      const { to, prank } = g.think({ now, self, cat, mice: [], targets, last });
      // It flies there at once.
      if (to) self = to;
      if (!prank) continue;
      expect(targets.filter((t) => wayTo(t, self) <= PRANK.range && wayTo(t, cat) <= BOT_TUNING.prankNear).length).toBeGreaterThan(0);
      pranks.push(now);
      last = now;
      g.done(now);
    }
    expect(pranks.length).toBeGreaterThan(5);
    const [least, most] = BOT_TUNING.prankRestMs;
    for (let i = 1; i < pranks.length; i++) {
      expect(pranks[i]! - pranks[i - 1]!).toBeGreaterThanOrEqual(least);
      expect(pranks[i]! - pranks[i - 1]!).toBeLessThanOrEqual(most + 100);
    }
    // Somebody else has just pranked: it waits.
    const eager = new GhostBrain(() => 0);
    eager.think({ now: 0, self, cat, mice: [], targets, last: null });
    const view = { now: least, self, cat, mice: [], targets };
    const place = eager.think({ ...view, last: least - 1000 });
    expect(place.prank).toBe(false);
    expect(eager.think({ ...view, self: place.to!, last: least - 1000 }).prank).toBe(false);
    expect(eager.think({ ...view, self: place.to!, last: least - BOT_TUNING.prankBreakMs }).prank).toBe(true);
  });

  it("choose the same object wherever the mice are, and float away from those", () => {
    const goal = (mice: Vec3[]) => {
      const g = new GhostBrain(() => 0.4);
      const v = { self: cat, cat, mice, targets, last: null };
      g.think({ ...v, now: 0 });
      g.think({ ...v, now: 60_000 });
      return g["goal"];
    };
    const at = goal([])!.at;
    const above: Vec3 = [at[0], at[1] + BOT_TUNING.prankAbove, at[2]];
    expect(goal([at, above])).toEqual(goal([]));
    for (const mice of [[], [at], [above], [at, [at[0] + 1, at[1], at[2]]]] as Vec3[][]) {
      const p = hoverAt(at, mice);
      expect(apart(p, at)).toBeLessThanOrEqual(PRANK.range);
      for (const m of mice) expect(apart(p, m)).toBeGreaterThan(1);
    }
  });

  it("leaves a mouse it has come near to on its way, and gives up what it cannot reach", () => {
    const g = new GhostBrain(() => 0);
    const mouse: Vec3 = [cat[0] + 0.5, cat[1], cat[2]];
    const v = { self: cat, cat, mice: [mouse], targets, last: null };
    g.think({ ...v, now: 0 });
    let self: Vec3 = [...cat];
    let beside = 0;
    for (let now = 50; now < 5000; now += 50) {
      const { to } = g.think({ ...v, self, now });
      if (to) self = self.map((x, i) => x + Math.max(-0.1, Math.min(0.1, to[i]! - x))) as Vec3;
      if (apart(self, mouse) < 1) beside += 50;
    }
    expect(beside).toBeLessThanOrEqual(1500);
    expect(apart(self, mouse)).toBeGreaterThan(BOT_TUNING.prankApart);

    const far = new GhostBrain(() => 0);
    let was: unknown = null;
    const goals = new Set<unknown>();
    for (let now = 0; now < 60_000; now += 50) {
      far.think({ now, self: cat, cat, mice: [], targets, last: null });
      if (far["goal"] !== was) goals.add((was = far["goal"]));
    }
    expect(goals.size).toBeGreaterThan(2);
  });

  it("hovers only where a ghost can be", () => {
    const map = houseNamed("house:garden-stairs");
    const inside = (p: Vec3) => insideForGhost(p, map);
    for (const t of prankTargets(map)) {
      const p = hoverAt(t.at[0]!, [], inside);
      expect(inside(p), t.id).toEqual(p);
      expect(apart(p, t.at[0]!), t.id).toBeLessThanOrEqual(PRANK.range);
    }
  });

  it.each([["ground", "evening"], ["garden-stairs", "day"]] as const)("a whole round in %s, %s: pranks happen, no faster than the room allows, and no ghost bot stays by a hiding mouse", (house, light) => {
    let n = 0;
    const map = houseNamed(`house:${house}`);
    const e = new RoomEngine(RoomEngine.create("GHST", "ticket", T0, map, null).state, map, { botsEnabled: true, random: () => `tok${++n}`, light: () => light, pranks: true });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    e.state.settings.botsSeek = true;
    e.setBotCount(8, T0);
    const me = e.players.find((p) => !p.bot)!;
    me.seeks = 99;
    expect(e.startRound(T0)).toBe(true);
    const driver = new BotDriver();
    const times = new Set<number>();
    const beside = new Map<string, number>();
    let longest = 0;
    // Four of them are ghosts from the beginning of seeking.
    for (let now = T0; e.inRound() && now < T0 + 200_000; now += 50) {
      e.advance(now);
      if (e.state.phase === "seeking" && !times.size && !e.players.some((p) => p.role === "ghost")) for (const p of e.players.filter((x) => x.bot && x.role === "hider").slice(0, 4)) (p.role = "ghost"), (p.caughtAt = 0), (p.mask = null);
      driver.tick(e, now);
      e.out = [];
      for (const o of e.state.pranks?.objects ?? []) times.add(o.at);
      for (const g of e.players.filter((p) => p.bot && p.role === "ghost")) {
        const by = e.hidersInPlay().some((h) => apart(h.pos, g.pos) < 1);
        beside.set(g.id, by ? (beside.get(g.id) ?? 0) + 50 : 0);
        longest = Math.max(longest, beside.get(g.id)!);
      }
    }
    const sorted = [...times].sort((a, b) => a - b);
    expect(sorted.length).toBeGreaterThan(3);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(PRANK.roomMs);
    expect(longest).toBeLessThanOrEqual(2000);
  }, 30_000);
});
