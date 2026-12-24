// Bots in the mode Infection (OpenSpec infection-mode, spec bot-players): bot cats share the house, bot mice flee from every cat.
import { describe, expect, it } from "vitest";
import { BODY, BOT_PACK, INFECTION, MOVE } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { standAt } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { step, type Body } from "../../src/shared/physics";
import { apart, MouseBrain, rng, SeekerBrain, type Pack, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import { levelFor, packLevel } from "../../src/worker/bots/level";
import type { Observation, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const BIG = houseNamed("house:ground");
const at = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });
const percept = (now: number, body: Body, yaw: number, seen: Observation[], over: Partial<Percept> = {}): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw, onGround: body.onGround }, seen, objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", infection: true, ...over });
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** The others' notes, as the driver keeps them. */
function pack(): Pack & { goes: Map<string, { at: Vec3; to: Vec3 }>; looks: { cat: string; spot: string; now: number }[] } {
  const goes = new Map<string, { at: Vec3; to: Vec3 }>();
  const looks: { cat: string; spot: string; now: number }[] = [];
  return {
    goes,
    looks,
    tell: (cat, a, to) => void goes.set(cat, { at: [...a], to: [...to] }),
    others: (cat) => [...goes].filter(([id]) => id !== cat).map(([, g]) => g),
    looked: (cat, spot, now) => void looks.push({ cat, spot, now }),
    lately: (cat, spot, now) => looks.some((l) => l.cat !== cat && l.spot === spot && now - l.now < BOT_PACK.latelyMs),
  };
}

describe("several bot cats", () => {
  /** Three cats from one place that see no mouse, for 60 s: how much of the time after the first 10 s two of them are close together. */
  const together = (shared: boolean, seed: number) => {
    const p = pack();
    const cats = ["a", "b", "c"].map((id, i) => ({ brain: new SeekerBrain(BIG, rng(seed * 10 + i), shared ? { id, all: p } : null), body: at(BIG.catSpawn.pos), yaw: BIG.catSpawn.yaw }));
    let [near, all] = [0, 0];
    for (let now = 0; now < 60_000; now += 50) {
      for (const c of cats) {
        const i = c.brain.think(percept(now, c.body, c.yaw, []), c.body);
        c.yaw = i.yaw;
        for (let k = 0; k < 3; k++) c.body = step(c.body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, BIG, BODY.cat);
      }
      if (now < 10_000) continue;
      for (const c of cats) if (cats.some((o) => o !== c && apart(o.body.pos, c.body.pos) < 3)) near++;
      all += cats.length;
    }
    return near / all;
  };

  it("search different parts of the house", () => {
    const seeds = [1, 2, 3, 4, 5, 6];
    const mean = (shared: boolean) => seeds.reduce((s, x) => s + together(shared, x), 0) / seeds.length;
    const [apartFrom, alone] = [mean(true), mean(false)];
    console.log(`three cats close together: ${apartFrom.toFixed(2)} of the time, without telling each other ${alone.toFixed(2)}`);
    expect(apartFrom).toBeLessThan(0.15);
    expect(apartFrom).toBeLessThan(alone * 0.6);
  });

  it("take a mouse each, if there are two; the only one both go for", () => {
    const p = pack();
    const open = at(MAP.catSpawn.pos);
    const [sin, cos] = [Math.sin(MAP.catSpawn.yaw), Math.cos(MAP.catSpawn.yaw)];
    const ahead = (d: number, side: number): Vec3 => [open.pos[0] + sin * d + cos * side, open.pos[1], open.pos[2] + cos * d - sin * side];
    const mice: Observation[] = [{ kind: "mouse", pos: ahead(2, -1), yaw: 0, track: 1 }, { kind: "mouse", pos: ahead(3, 1), yaw: 0, track: 2 }];
    const after = (seen: Observation[]) => {
      const brain = new SeekerBrain(MAP, rng(1), { id: "b", all: p });
      brain.think(percept(1000, open, MAP.catSpawn.yaw, seen), open);
      return (brain as unknown as { chase: { track: number } | null }).chase?.track;
    };
    expect(after([...mice])).toBe(1);
    // Another cat stands beside the first mouse and is after it.
    p.tell("a", ahead(2, -1.5), mice[0]!.pos);
    expect(after([...mice])).toBe(2);
    expect(after([mice[0]!])).toBe(1);
  });

  it("in a small house full of cats, one never looks at the spot again that it comes from", () => {
    const p = pack();
    // The others stand all over the house, so that only one spot is away from them all.
    const ring = (s: { pos: Vec3 }) => MAP.waypoints.filter((w) => apart(w.pos, s.pos) >= BOT_PACK.apart);
    const free = (s: { pos: Vec3 }) => MAP.hidingSpots.filter((x) => ring(s).every((w) => apart(w.pos, x.pos) >= BOT_PACK.apart));
    const only = MAP.hidingSpots.find((s) => free(s).length === 1)!;
    ring(only).forEach((w, i) => p.goes.set(`o${i}`, { at: w.pos, to: w.pos }));
    const brain = new SeekerBrain(MAP, rng(3), { id: "me", all: p });
    let body = at(MAP.catSpawn.pos);
    let yaw = MAP.catSpawn.yaw;
    const picked: string[] = [];
    let goal: unknown = null;
    for (let now = 0; now < 60_000; now += 50) {
      const i = brain.think(percept(now, body, yaw, []), body);
      yaw = i.yaw;
      for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, MAP, BODY.cat);
      const next = (brain as unknown as { goal: { id: string } | null }).goal;
      if (next && next !== goal) picked.push(next.id);
      goal = next;
    }
    expect(picked).toContain(only.id);
    expect(picked.length).toBeGreaterThan(8);
    expect(picked.filter((id, i) => id === picked[i - 1])).toEqual([]);
  });

  it("one goes to a cord, not all", () => {
    const cord = BIG.cords[0]!;
    const goes = (other: Vec3 | null) => {
      const p = pack();
      if (other) p.tell("a", other, standAt(cord, "cat"));
      const body = at(BIG.waypoints.find((w) => w.id === cord.near)!.pos);
      const brain = new SeekerBrain(BIG, rng(1), { id: "b", all: p });
      const lights = { dark: [{ room: cord.room, since: 0, until: 60_000 }], fuse: "ready" } as unknown as Percept["lights"];
      for (let now = 0; now < 3000; now += 50) {
        brain.think(percept(now, body, 0, [], { lights }), body);
        if ((brain as unknown as { lamp: unknown }).lamp) return p.goes.get("b")!.to;
      }
      return null;
    };
    // It tells the others where it goes, too.
    expect(goes(null)).toEqual(standAt(cord, "cat"));
    expect(goes([0, 0, 0])).toBeNull();
  });

  it("gives up the way to a lost mouse with the mouse, when another cat is nearer", () => {
    const p = pack();
    const body = at(BIG.catSpawn.pos);
    const brain = new SeekerBrain(BIG, rng(1), { id: "b", all: p });
    const inside = brain as unknown as { lastSeen: unknown; path: unknown; goal: unknown };
    const lost = BIG.waypoints.reduce((a, w) => (apart(w.pos, body.pos) > apart(a.pos, body.pos) ? w : a)).pos;
    brain.think(percept(0, body, 0, []), body);
    const way = (inside.path = { stuck: false, done: false, next: () => ({ vx: 0, vz: 0, jump: false }), nextId: () => null });
    inside.goal = null;
    inside.lastSeen = { pos: lost, at: 0 };
    p.tell("a", lost, lost);
    brain.think(percept(50, body, 0, []), body);
    expect(inside.lastSeen).toBeNull();
    expect(inside.path).not.toBe(way);
  });

  it("a bot that has just turned does not go to a hole for cheese that was delivered long ago", () => {
    const brain = new SeekerBrain(MAP, rng(1));
    brain.begin(2, false);
    const body = at(MAP.catSpawn.pos);
    brain.think(percept(1000, body, 0, [], { cheese: { delivered: 2, carrying: false, pieces: [], spots: [], crumbs: [] } }), body);
    expect((brain as unknown as { focus: unknown }).focus).toBeNull();
    brain.think(percept(1050, body, 0, [], { cheese: { delivered: 3, carrying: false, pieces: [], spots: [], crumbs: [] } }), body);
    expect((brain as unknown as { focus: unknown }).focus).not.toBeNull();
  });
});

describe("a bot mouse among several cats", () => {
  const free: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };

  it("runs from the one that comes at it, and not into the net of another one", () => {
    let ran = 0;
    for (const spot of MAP.hidingSpots) {
      const near = MAP.waypoints.find((w) => w.id === spot.near)!.pos;
      for (let seed = 1; seed <= 4; seed++) {
        const brain = new MouseBrain(MAP, spot, "m", free, rng(seed));
        const inside = brain as unknown as { at: unknown; fleeing: boolean; spot: { pos: Vec3 } };
        const body = at(spot.pos);
        brain.think(percept(0, body, 0, []), body);
        // One charges, the other stands at another hiding spot, where it might have run to.
        const other = MAP.hidingSpots[(MAP.hidingSpots.indexOf(spot) + seed * 2) % MAP.hidingSpots.length]!.pos;
        if (flat(other, spot.pos) < 4) continue;
        for (let k = 1; k <= 20 && !inside.fleeing; k++) {
          const f = Math.max(0.1, 1 - k * 0.05);
          const cat: Vec3 = [spot.pos[0] + (near[0] - spot.pos[0]) * f * 2, near[1], spot.pos[2] + (near[2] - spot.pos[2]) * f * 2];
          const yaw = Math.atan2(spot.pos[0] - cat[0], spot.pos[2] - cat[2]);
          brain.think(percept(k * 50, body, 0, [{ kind: "cat", pos: [...other], yaw: 0, track: 2 }, { kind: "cat", pos: cat, yaw, track: 1 }]), body);
        }
        if (!inside.fleeing) continue;
        ran++;
        expect(apart(inside.spot.pos, other), `${spot.id}, seed ${seed}`).toBeGreaterThanOrEqual(3.5);
      }
    }
    expect(ran).toBeGreaterThan(20);
  });

  it("a cat that walks up from the other side is one it has to run from too", () => {
    const spot = MAP.hidingSpots[0]!;
    const brain = new MouseBrain(MAP, spot, "m", free, rng(3));
    const inside = brain as unknown as { fleeing: boolean };
    const body = at(spot.pos);
    const still: Observation = { kind: "cat", pos: [spot.pos[0] + 2, spot.pos[1], spot.pos[2]], yaw: Math.PI / 2, track: 1 };
    for (let k = 0; k < 20; k++) brain.think(percept(k * 50, body, 0, [still]), body);
    expect(inside.fleeing).toBe(false);
    // Farther off than the first one all the time, and running at it.
    for (let k = 0; k < 14 && !inside.fleeing; k++) brain.think(percept(1000 + k * 50, body, 0, [still, { kind: "cat", pos: [spot.pos[0] - 4.2 + k * 0.15, spot.pos[1], spot.pos[2]], yaw: Math.PI / 2, track: 2 }]), body);
    expect(inside.fleeing).toBe(true);
  });

  it("the last one does not set out for cheese", () => {
    const spot = MAP.hidingSpots[0]!;
    const goes = (miceLeft: number) => {
      const brain = new MouseBrain(MAP, spot, "m", free, rng(3));
      const body = at(spot.pos);
      const pieces = MAP.cheeseSpots.slice(0, 1).map((c) => ({ id: "c1", pos: c.pos }));
      let went = false;
      for (let now = 0; now < 90_000; now += 1000) {
        brain.think(percept(now, body, 0, [], { miceLeft, cheese: { delivered: 0, carrying: false, pieces, spots: [], crumbs: [] } }), body);
        went ||= !!(brain as unknown as { errand: unknown }).errand;
      }
      return went;
    };
    expect(goes(3)).toBe(true);
    expect(goes(1)).toBe(false);
  });
});

describe("a bot mouse that knows several cats", () => {
  it("does not take one for the other: they wear different scarves", () => {
    const spot = MAP.hidingSpots[0]!;
    const brain = new MouseBrain(MAP, spot, "m", { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined }, rng(3));
    const body = at(spot.pos);
    const cat = (who: string, track: number, x: number): Observation => ({ kind: "cat", who, pos: [spot.pos[0] + x, spot.pos[1], spot.pos[2]], yaw: Math.PI / 2, track });
    const known = () => [...(brain as unknown as { catsAt: Map<string, unknown> }).catsAt.keys()];
    brain.think(percept(0, body, 0, [cat("a", 1, 6)]), body);
    // The first is out of sight; the second could be it, by the distance.
    brain.think(percept(3000, body, 0, [cat("b", 2, 8)]), body);
    expect(known()).toEqual(["a", "b"]);
    // The first comes back: still two.
    brain.think(percept(3500, body, 0, [cat("a", 3, 5), cat("b", 2, 8)]), body);
    expect(known()).toHaveLength(2);
  });
});

describe("whole rounds", () => {
  it("after a restart of the server a bot cat does not take old deliveries for a new one", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("REST", "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "normal", mode: "infection" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", infection: true });
    join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
    let d = new BotDriver();
    let now = T0;
    for (; e.state.phase !== "seeking"; now += 50) e.advance(now), d.tick(e, now);
    for (const c of e.state.cheese.slice(0, 2)) c.state = "delivered";
    // The driver lives in memory only.
    d = new BotDriver();
    e.advance(now);
    d.tick(e, now);
    const brain = (d as unknown as { bots: Map<string, { brain: { delivered: number; lastSeen: unknown; focus: unknown } }> }).bots.get(e.seeker()!.id)!.brain;
    expect([brain.delivered, brain.lastSeen, brain.focus]).toEqual([2, null, null]);
  });

  it("a cat finds only the crumbs that fell in its own view", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("CRUM", "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "normal", mode: "infection" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", infection: true });
    join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
    const d = new BotDriver();
    let now = T0;
    for (; e.state.phase !== "seeking"; now += 50) e.advance(now), d.tick(e, now);
    const [carrier, other] = e.players.filter((p) => p.role === "hider");
    const first = e.seeker()!;
    other!.role = "seeker";
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: carrier!.id });
    const sees = e.canSee.bind(e);
    e.canSee = (a, b) => (b === carrier ? a === other : sees(a, b));
    const inside = d as unknown as { dropCrumbs(e: RoomEngine, now: number): void; crumbs: Map<string, { lying: unknown[] }> };
    inside.dropCrumbs(e, now);
    expect(inside.crumbs.get(first.id)!.lying).toHaveLength(0);
    expect(inside.crumbs.get(other!.id)!.lying).toHaveLength(1);
  });

  it("bot cats are rarely in one place", { timeout: 60_000 }, () => {
    let [near, all] = [0, 0];
    for (let r = 0; r < 4; r++) {
      let n = 0;
      const e = new RoomEngine(RoomEngine.create(`P${r}`, "ticket", T0, BIG, { role: "mouse", bots: 9, difficulty: "normal", mode: "infection" }).state, BIG, { botsEnabled: true, random: () => `tok${r}-${++n}`, light: () => "day", infection: true });
      join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
      const d = new BotDriver();
      for (let now = T0; now < T0 + 400_000 && e.inRound(); now += 50) {
        e.advance(now);
        d.tick(e, now);
        e.out = [];
        const cats = e.players.filter((p) => p.bot && p.role === "seeker" && (!p.turnedAt || now - p.turnedAt > 6000));
        if (e.state.phase !== "seeking" || cats.length < 2) continue;
        for (const c of cats) if (cats.some((o) => o !== c && apart(o.pos, c.pos) < 1.5)) near++;
        all += cats.length;
      }
    }
    console.log(`bot cats within 1.5 m of another one: ${(near / all).toFixed(2)} of the time`);
    expect(near / all).toBeLessThan(0.25);
  });
});

describe("the balance of several cats", () => {
  it("with each cat more every cat bot is slower to notice and to swing, less so on easy", () => {
    const base = levelFor(MAP, 6, "normal");
    expect(packLevel(base, 1, "normal")).toEqual(base);
    const [two, four] = [packLevel(base, 2, "normal"), packLevel(base, 4, "normal")];
    expect(two.reactionMs).toBeGreaterThan(base.reactionMs);
    expect(four.reactionMs).toBeGreaterThan(two.reactionMs);
    expect(four.swingDelayMs).toBeGreaterThan(two.swingDelayMs);
    expect(packLevel(base, 4, "easy").reactionMs).toBeLessThan(four.reactionMs);
  });

  it("a cat that has turned runs slower than the first one, but not slower than a mouse", () => {
    expect(INFECTION.newCatSpeed).toBeLessThan(1);
    expect(MOVE.catSpeed * INFECTION.newCatSpeed).toBeGreaterThan(MOVE.mouseSpeed);
    const run = (speed?: number) => {
      const brain = new SeekerBrain(BIG, rng(1));
      let body = at(BIG.catSpawn.pos);
      let [yaw, way] = [BIG.catSpawn.yaw, 0];
      for (let now = 0; now < 5000; now += 50) {
        const i = brain.think(percept(now, body, yaw, [], speed ? { speed } : {}), body);
        way = Math.max(way, Math.hypot(i.vx, i.vz));
        yaw = i.yaw;
        for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: false }, MOVE.dt, BIG, BODY.cat);
      }
      return way;
    };
    expect(run(INFECTION.newCatSpeed)).toBeCloseTo(run() * INFECTION.newCatSpeed, 3);
  });
});
