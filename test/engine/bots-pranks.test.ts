// Bots and ghost pranks (OpenSpec ghost-pranks): what the cat makes of one it sees, and how ghost bots prank.
import { describe, expect, it } from "vitest";
import { BOT_TUNING, PRANK, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import type { Light } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { freeTargets, lampsId, wayTo } from "../../src/shared/pranks";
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
  return { e, cat, run, seen, now: () => now };
}

/** An object on the floor or low, and a place 2 m from it from which the cat has it on its screen. */
function viewOf(w: ReturnType<typeof watched>): { slot: string; pos: Vec3 } {
  for (const s of propSources(MAP).values())
    for (const p of MAP.waypoints) {
      const d = apart(p.pos, s.placement.pos);
      if (d < 1.8 || d > 3 || Math.abs(p.pos[1] - s.placement.pos[1]) > 1) continue;
      w.cat.pos = [...p.pos] as Vec3;
      w.cat.yaw = Math.atan2(s.placement.pos[0] - p.pos[0], s.placement.pos[2] - p.pos[2]);
      w.run(700);
      if (w.seen.at(-1)!.objects.some((o) => apart(o.pos, s.placement.pos) < 0.01)) return { slot: s.placement.slot, pos: s.placement.pos };
    }
  throw new Error("nothing in view");
}

describe("a bot cat and pranks", () => {
  it("sees a wobble in the form of a disguise's wobble, once, and where a prank was", () => {
    const w = watched();
    const { slot, pos } = viewOf(w);
    w.seen.length = 0;
    w.e.state.pranks!.objects = [{ id: slot, how: "wobble", at: w.now() }];
    w.run(PRANK.wobbleMs + 500);
    const wobbles = w.seen.flatMap((p) => p.objects.filter((o) => o.wobble !== null));
    expect(wobbles.length).toBeGreaterThan(0);
    for (const o of wobbles) {
      expect(o.pos).toEqual(pos);
      expect(Object.keys(o).sort()).toEqual(["box", "pos", "tail", "track", "wobble", "yaw"]);
    }
    expect(new Set(wobbles.map((o) => o.wobble)).size).toBe(1);
    expect(new Set(w.seen.flatMap((p) => p.pranks!.map((x) => x.id))).size).toBe(1);
    // Turned away it sees neither.
    w.cat.yaw += Math.PI;
    w.run(700);
    w.seen.length = 0;
    w.e.state.pranks!.objects = [{ id: slot, how: "wobble", at: w.now() }];
    w.run(PRANK.wobbleMs + 500);
    expect(w.seen.flatMap((p) => [...p.pranks!, ...p.objects.filter((o) => o.wobble !== null)])).toEqual([]);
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
      expect(new Set(w.seen.flatMap((p) => p.pranks!.map((x) => x.id))).size, room).toBe(times);
    }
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

  it("a whole round: pranks happen, no faster than the room allows, and no ghost bot stays by a hiding mouse", () => {
    let n = 0;
    const map = houseNamed("house:ground");
    const e = new RoomEngine(RoomEngine.create("GHST", "ticket", T0, map, null).state, map, { botsEnabled: true, random: () => `tok${++n}`, light: () => "evening", pranks: true });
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
  });
});
