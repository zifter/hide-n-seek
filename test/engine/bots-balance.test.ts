// The bot cat and the bot mice as an opponent (OpenSpec bot-cat-balance).
import { describe, expect, it } from "vitest";
import { BODY, BOT_LEVEL, BOT_TUNING, MOVE, NET } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { wholeHouse } from "../../src/shared/maps/house";
import type { MapDef } from "../../src/shared/maps/types";
import { clearWalk, reachableWaypoint } from "../../src/shared/nav";
import { step, type Body } from "../../src/shared/physics";
import type { Difficulty } from "../../src/shared/protocol";
import { MouseBrain, rng, SeekerBrain, spotView, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import { noticeTimes, onScreen, Sight } from "../../src/worker/bots/perceive";
import type { Observation, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const spot = (id: string) => FLAT.hidingSpots.find((s) => s.id === id)!;
const free: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
const percept = (now: number, body: Body, yaw: number, seen: Observation[], difficulty: Difficulty = "normal"): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw, onGround: body.onGround }, seen, objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty });
const at = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });

/** The longest the cat stayed within 0.5 m of a place, s. */
class Dwell {
  worst = 0;
  private from: { pos: Vec3; at: number } | null = null;
  add(pos: Vec3, now: number): void {
    if (!this.from || Math.hypot(pos[0] - this.from.pos[0], pos[2] - this.from.pos[2]) > 0.5) this.from = { pos: [...pos] as Vec3, at: now };
    this.worst = Math.max(this.worst, (now - this.from.at) / 1000);
  }
}

/** Rounds with an idle human mouse and four bot mice: when each bot mouse was caught, s, or null. */
function rounds(difficulty: Difficulty, count: number, dwells: number[] = [], still: number[] = []): (number | null)[] {
  let [stood, ticks] = [0, 0];
  const out: (number | null)[] = [];
  for (let r = 0; r < count; r++) {
    const code = `B${String.fromCharCode(65 + (r % 26))}${String.fromCharCode(65 + Math.floor(r / 26))}C`;
    let n = 0;
    const e = new RoomEngine(RoomEngine.create(code, "ticket", T0, FLAT, { role: "mouse", bots: 5, difficulty }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}` });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    const dwell = new Dwell();
    let last: Vec3 = [0, 0, 0];
    for (let now = T0; now < T0 + 300_000; now += 50) {
      e.advance(now);
      if (e.state.phase === "results") break;
      d.tick(e, now);
      if (e.state.phase === "seeking") {
        const pos = e.seeker()!.pos;
        if (Math.hypot(pos[0] - last[0], pos[2] - last[2]) < 0.01) stood++;
        ticks++;
        last = [...pos];
        dwell.add(pos, now);
      }
      e.out = [];
    }
    dwells.push(dwell.worst);
    for (const l of e.state.results!.lines) if (l.role === "hider" && l.id !== me) out.push(l.caughtAt === null ? null : l.caughtAt / 1000);
  }
  still.push(stood / ticks);
  return out;
}

describe("the bot cat as an opponent", () => {
  it("gives a round time to be played, and each difficulty is harder than the one before", { timeout: 180_000 }, () => {
    const share = (xs: (number | null)[]) => xs.filter((x) => x !== null).length / xs.length;
    const median = (xs: (number | null)[]) => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[xs.length >> 1]!;
    const early = (xs: (number | null)[], s: number) => xs.filter((x) => x !== null && x <= s).length / xs.length;
    const dwells: number[] = [];
    const still: number[] = [];
    // Normal and hard are some 12 points apart (150 rounds each: 0.56 and 0.68); fewer rounds than 40 turn that round by chance.
    // Easy has a limit of its own to keep, and 40 rounds are off by up to 0.07 (0.55 to 0.675, over 240 rounds 0.605): it plays 120.
    const [easy, normal, hard] = ([["easy", 120], ["normal", 40], ["hard", 40]] as const).map(([d, n]) => rounds(d, n, dwells, still)) as [(number | null)[], (number | null)[], (number | null)[]];
    console.log(`bot mice caught: easy ${share(easy).toFixed(2)}, normal ${share(normal).toFixed(2)} (median ${median(normal).toFixed(0)} s), hard ${share(hard).toFixed(2)} (median ${median(hard).toFixed(0)} s)`);
    expect(share(easy)).toBeGreaterThan(0.15);
    expect(share(easy)).toBeLessThan(0.65);
    expect(share(normal)).toBeGreaterThan(share(easy));
    expect(share(normal)).toBeLessThan(0.95);
    expect(early(normal, 30)).toBeLessThan(0.5);
    expect(share(hard)).toBeGreaterThan(share(normal));
    expect(early(hard, 15)).toBeLessThan(0.5);
    // Nor does it shuffle on one spot: a look around and a few swings are the longest it stays.
    expect(Math.max(...dwells)).toBeLessThan(10);
    // It searches on the move (OpenSpec cat-keeps-moving).
    console.log(`the cat stood still: ${still.map((s) => s.toFixed(2)).join(", ")}`);
    expect(still).toHaveLength(3);
    // The rule is a third. Easy is close to it (0.328 over 240 rounds without the echo, 0.329 with it), and 40 rounds are off by
    // up to 0.01 by chance.
    for (const s of still) expect(s).toBeLessThan(1 / 3 + 0.01);
  });

  /** A cat that sees nobody, for `ms`: every decision, where it stood and which way it faced. */
  function searches(map: MapDef, seed: number, difficulty: Difficulty, ms: number, each: (now: number, body: Body, yaw: number, brain: SeekerBrain) => void): void {
    const brain = new SeekerBrain(map, rng(seed));
    let body = at(map.catSpawn.pos);
    let yaw = map.catSpawn.yaw;
    for (let now = 0; now < ms; now += 50) {
      const i = brain.think(percept(now, body, yaw, [], difficulty), body);
      each(now, body, yaw, brain);
      yaw = i.yaw;
      for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, map, BODY.cat);
    }
  }
  const inside = (brain: SeekerBrain) => brain as unknown as { path: { stuck: boolean } | null; checked: string[] };

  it("does not leave out a spot for a whole round because nearer ones come round again", () => {
    // A mouse sat behind the TV stand for 100 s while the cat went three times round nine other spots.
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("BFFC", "ticket", T0, FLAT, { role: "mouse", bots: 1, difficulty: "hard" }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}` });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    for (let now = T0; now < T0 + 300_000 && e.state.phase !== "results"; now += 50) {
      e.advance(now);
      const mine = e.players.find((p) => p.id === me)!;
      if (e.state.phase === "hiding" || e.state.phase === "seeking") mine.pos = [0.3, 0, 4.25];
      d.tick(e, now);
      e.out = [];
    }
    expect(e.state.results!.lines.find((l) => l.id === me)!.caughtAt).not.toBeNull();
    for (let seed = 1; seed <= 12; seed++) {
      const seen = new Set<string>();
      searches(FLAT, seed, (["easy", "normal", "hard"] as const)[seed % 3]!, 130_000, (_now, _body, _yaw, b) => inside(b).checked.forEach((id) => seen.add(id)));
      expect(FLAT.hidingSpots.filter((s) => !seen.has(s.id)).map((s) => s.id), `seed ${seed}`).toEqual([]);
    }
  });

  it("counts a spot as looked at only when a mouse there was on its screen, or it went there", { timeout: 20_000 }, () => {
    const map = wholeHouse();
    let beside = 0;
    for (const [seed, difficulty] of [[6, "easy"], [7, "normal"], [38, "hard"]] as const) {
      const shown = new Set<string>();
      let had: string[] = [];
      searches(map, seed, difficulty, 200_000, (_now, body, yaw, b) => {
        for (const id of inside(b).checked) {
          if (had.includes(id)) continue;
          const s = map.hidingSpots.find((x) => x.id === id)!;
          const w = map.waypoints.find((x) => x.id === spotView(map, s))!;
          const went = Math.hypot(w.pos[0] - body.pos[0], w.pos[2] - body.pos[2]) < 0.2;
          if (!went) beside++;
          expect(went || shown.has(id), `${id}, seed ${seed}`).toBe(true);
        }
        had = [...inside(b).checked];
        for (const s of map.hidingSpots) if (Math.hypot(s.pos[0] - body.pos[0], s.pos[2] - body.pos[2]) < 3.2 && onScreen("cat", body.pos, yaw, { id: "m", kind: "mouse", pos: s.pos }, map.boxes, difficulty)) shown.add(s.id);
      });
    }
    expect(beside).toBeGreaterThan(0);
  });

  it("gets round every corner of the house it cuts short, without giving up on a way", { timeout: 20_000 }, () => {
    const map = wholeHouse();
    for (const [seed, difficulty] of [[38, "hard"], [7, "normal"], [3, "easy"], [11, "hard"], [23, "normal"]] as const) {
      let stuck = 0;
      searches(map, seed, difficulty, 200_000, (_now, _body, _yaw, b) => void (inside(b).path?.stuck && stuck++));
      expect(stuck, `seed ${seed}`).toBe(0);
    }
  });

  it("only stops for a short look, and not at one place twice in a row", () => {
    for (let seed = 1; seed <= 21; seed++) {
      const difficulty = (["easy", "normal", "hard"] as const)[seed % 3]!;
      const brain = new SeekerBrain(FLAT, rng(seed));
      let body = at(FLAT.catSpawn.pos);
      let yaw = 0;
      let stands = 0;
      const looks: { pos: Vec3; ms: number }[] = [];
      for (let now = 0; now < 60_000; now += 50) {
        const i = brain.think(percept(now, body, yaw, [], difficulty), body);
        yaw = i.yaw;
        const was = body.pos;
        for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, FLAT, BODY.cat);
        if (Math.hypot(body.pos[0] - was[0], body.pos[2] - was[2]) < 0.01) stands += 50;
        else if (stands) {
          if (stands > 300) looks.push({ pos: was, ms: stands });
          stands = 0;
        }
      }
      if (stands > 300) looks.push({ pos: body.pos, ms: stands });
      looks.slice(1).forEach((l, i) => expect(Math.hypot(l.pos[0] - looks[i]!.pos[0], l.pos[2] - looks[i]!.pos[2]), `seed ${seed}, stop ${i + 2}`).toBeGreaterThan(0.5));
      expect(looks.length, `seed ${seed}`).toBeGreaterThan(5);
      expect(Math.max(...looks.map((l) => l.ms)), `seed ${seed}`).toBeLessThanOrEqual(1500);
    }
  });

  it("does not go to and fro at the coffee table between mice it sees across it", () => {
    const people: Vec3[] = [[2, 0, 4.5], [1.6, 0, 4.5], [0.34, 0, 4.26]];
    // A solo room and one with three people sitting still, where it once stayed for 13 s and 46 s.
    for (const [code, friends, difficulty] of [["BALC", false, "hard"], ["BAMD", true, "hard"], ["BAID", true, "easy"]] as const) {
      let n = 0;
      const e = new RoomEngine(RoomEngine.create(code, "ticket", T0, FLAT, friends ? null : { role: "mouse", bots: 5, difficulty }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}` });
      const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
      if (friends) {
        join(e, "c2", "A", 2);
        join(e, "c3", "B", 3);
        e.message(me, { t: "settings", bots: 5, difficulty, botsSeek: true }, T0);
        for (const p of e.players) if (!p.bot) p.seeks = 1;
        e.startRound(T0);
      }
      expect(e.seeker()!.bot).toBe(true);
      const d = new BotDriver();
      const dwell = new Dwell();
      for (let now = T0; now < T0 + 300_000; now += 50) {
        e.advance(now);
        if (e.state.phase === "results") break;
        if (friends && e.state.phase === "seeking") e.players.filter((p) => !p.bot && p.role === "hider").forEach((p, i) => (p.pos = [...people[i]!] as Vec3));
        d.tick(e, now);
        e.out = [];
        if (e.state.phase === "seeking") dwell.add(e.seeker()!.pos, now);
      }
      expect(dwell.worst, code).toBeLessThan(10);
    }
  });

  it("looks at every hiding spot on its floor from where a mouse there is in its view", () => {
    for (const s of FLAT.hidingSpots.filter((x) => x.pos[1] < 1)) {
      const w = FLAT.waypoints.find((x) => x.id === spotView(FLAT, s))!;
      const yaw = Math.atan2(s.pos[0] - w.pos[0], s.pos[2] - w.pos[2]);
      expect(onScreen("cat", w.pos, yaw, { id: "m", kind: "mouse", pos: s.pos }, FLAT.boxes, "normal"), `${s.id} from ${w.id}`).toBe(true);
    }
  });

  it("looks at every hiding spot from a waypoint on the same side of the wall", () => {
    for (const s of FLAT.hidingSpots) {
      const w = FLAT.waypoints.find((x) => x.id === spotView(FLAT, s))!;
      expect(FLAT.rooms.find((r) => w.pos[0] >= r.min[0] && w.pos[0] <= r.max[0] && w.pos[2] >= r.min[2] && w.pos[2] <= r.max[2])!.id, s.id).toBe(s.room);
    }
  });

  it("starts a route from a waypoint it can walk to, not from the other side of a wall", () => {
    // Right behind the wall between the living room and the kitchen.
    expect(reachableWaypoint(FLAT, [8.4, 0, 2.6], "cat")!.id).toMatch(/^K-/);
    expect(reachableWaypoint(FLAT, [7.5, 0, 2.2], "cat")!.id).toMatch(/^L-/);
    // Behind a chair, which is narrower than the cat: once it walked against it for the rest of the round.
    expect(clearWalk(FLAT, "cat", [9.6, 0, 2.98], [9.6, 0, 1.8])).toBe(false);
    // Past the end of a wall that the body would brush.
    expect(clearWalk(FLAT, "cat", [3.76, 0, 5.65], [3.76, 0, 6.35])).toBe(false);
    expect(reachableWaypoint(FLAT, [9.6, 0, 2.98], "cat")!.id).toBe("K-w");
  });

  it("stops where the net reaches the mouse instead of running over it", () => {
    const cat = new SeekerBrain(FLAT, rng(3));
    let body = at([4, 0, 8]);
    let yaw = Math.PI / 2;
    const mouse: Vec3 = [8, 0, 8];
    let swings = 0;
    let nearest = Infinity;
    for (let now = 0; now < 4000 && !swings; now += 50) {
      const i = cat.think(percept(now, body, yaw, [{ kind: "mouse", pos: mouse, yaw: 0, track: 1 }]), body);
      for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: false }, MOVE.dt, FLAT, BODY.cat);
      yaw = i.yaw;
      if (i.swing) swings++;
      nearest = Math.min(nearest, Math.hypot(body.pos[0] - 8, body.pos[2] - 8));
    }
    expect(swings).toBe(1);
    expect(nearest).toBeGreaterThan(0.95);
  });

  it("keeps facing where it swung until the net lands, so its aim error counts", () => {
    const cat = new SeekerBrain(FLAT, rng(5));
    const body = at([4, 0, 8]);
    const seen: Observation[] = [{ kind: "mouse", pos: [5, 0, 8], yaw: 0, track: 1 }];
    let yaw = Math.PI / 2;
    let swungAt = -1;
    let aim = 0;
    for (let now = 0; now < 3000; now += 50) {
      const i = cat.think(percept(now, body, yaw, seen, "easy"), body);
      yaw = i.yaw;
      if (i.swing && swungAt < 0) (swungAt = now), (aim = i.yaw);
      if (swungAt >= 0 && now - swungAt <= NET.windUpMs) expect(i.yaw).toBe(aim);
    }
    expect(swungAt).toBeGreaterThanOrEqual(BOT_LEVEL.easy.swingDelayMs);
    expect(Math.abs(aim - Math.PI / 2)).toBeGreaterThan(0.01);
  });
});

describe("noticing", () => {
  it("a moving mouse takes one reaction time; a still one longer, farther and half hidden longest", () => {
    expect(noticeTimes(8, 9, true, 1)).toBe(1);
    const near = noticeTimes(1, 9, false, 5);
    const far = noticeTimes(8, 9, false, 5);
    expect(near).toBeGreaterThan(1);
    expect(far).toBeGreaterThan(near);
    expect(noticeTimes(8, 9, false, 2)).toBeGreaterThan(far);
  });

  it("a still mouse in view is noticed at once when it starts to run", () => {
    const s = new Sight();
    const m = (notice: number) => ({ id: "m", kind: "mouse" as const, pos: [8, 0, 8] as Vec3, notice });
    expect(s.update(0, [m(4)], 500)).toHaveLength(0);
    expect(s.update(600, [m(4)], 500)).toHaveLength(0);
    expect(s.update(650, [m(1)], 500)).toHaveLength(1);
    // And stays noticed when it stops again.
    expect(s.update(700, [m(4)], 500)).toHaveLength(1);
  });

  it("a glance away does not make the cat forget a mouse in plain view, but the time away does not count", () => {
    const m = { id: "m", kind: "mouse" as const, pos: [8, 0, 8] as Vec3, notice: 2, plain: true };
    /** When it is noticed, seen for 300 ms and then not for `away`, over and over. */
    const at = (mouse: typeof m | Omit<typeof m, "plain">, away: number, shift = 0): number | null => {
      const s = new Sight();
      for (let now = 0; now < 20_000; now += 50) {
        const turn = Math.floor(now / (300 + away));
        const seen = now % (300 + away) < 300;
        if (s.update(now, seen ? [{ ...mouse, pos: [8 + turn * shift, 0, 8] }] : [], 400).length) return now;
      }
      return null;
    };
    const inView = at(m, 0)!;
    expect(inView).toBe(800);
    const glances = at(m, 700)!;
    expect(glances).toBeGreaterThanOrEqual(inView + 2 * 700);
    expect(glances).toBeLessThan(inView + 4 * 700);
    // Half hidden or far off, after a long time, or somewhere else, it is a new sight each time.
    const { plain: _, ...hidden } = m;
    expect(at(hidden, 700)).toBeNull();
    expect(at(m, BOT_TUNING.glanceAwayMs)).toBeNull();
    expect(at(m, 700, 0.5)).toBeNull();
  });

  it("a mouse that leaves the view over the edge of the frame, where only a part of it shows, is not forgotten either", () => {
    const s = new Sight();
    const m = (plain: boolean) => ({ id: "m", kind: "mouse" as const, pos: [8, 0, 8] as Vec3, notice: plain ? 2 : 7, plain });
    let noticed: number | null = null;
    for (let now = 0; now < 5000 && noticed === null; now += 50) {
      const t = now % 1000;
      if (s.update(now, t < 300 ? [m(true)] : t < 350 ? [m(false)] : [], 400).length) noticed = now;
    }
    expect(noticed).toBeGreaterThanOrEqual(2000);
    expect(noticed).toBeLessThan(3000);
  });

  it("a mouse in plain view that starts to run stays the same mouse", () => {
    const s = new Sight();
    const m = (x: number) => ({ id: "m", kind: "mouse" as const, pos: [x, 0, 8] as Vec3, plain: x === 8 });
    s.update(0, [m(8)], 400);
    const [was] = s.update(400, [m(8)], 400);
    const [now] = s.update(450, [m(8.15)], 400);
    expect(now?.track).toBe(was!.track);
  });

  it("the cat sees a mouse right before its feet, but not one behind it or on a shelf over its head", () => {
    const on = (pos: Vec3) => onScreen("cat", [7, 0, 8], 0, { id: "m", kind: "mouse", pos }, [], "easy");
    expect(on([7, 0, 8.3])).toBe(true);
    expect(on([7, 0, 7.7])).toBe(false);
    expect(on([7, 1.6, 8.5])).toBe(false);
  });
});

describe("a bot mouse keeps its nerve", () => {
  /** The cat comes from 4 m away at `speed` toward the mouse; how near it was when the mouse ran. */
  const ranAt = (speed: number): number | null => {
    const home = spot("under-kitchen-table");
    const b = new MouseBrain(FLAT, home, "m1", free, rng(2));
    const body = at(home.pos);
    b.think(percept(0, body, 0, []), body);
    for (let now = 50; now < 4000; now += 50) {
      const d = 4 - (speed * now) / 1000;
      if (d < 0.5) break;
      const i = b.think(percept(now, body, 0, [{ kind: "cat", pos: [10.8, 0, 2.5 + d], yaw: Math.PI, track: 1 }]), body);
      if (Math.hypot(i.vx, i.vz) > 0.1) return d;
    }
    return null;
  };

  it("sits still while the cat walks up, and bolts early when the cat runs at it", () => {
    const walking = ranAt(MOVE.catSpeed * BOT_LEVEL.normal.searchSpeed)!;
    const running = ranAt(MOVE.catSpeed * BOT_LEVEL.normal.chaseSpeed)!;
    expect(walking).toBeLessThan(1.6);
    expect(running).toBeGreaterThan(2);
  });

  it("sits still too when a person's cat walks up, whose place comes every 100 ms", () => {
    const home = spot("under-kitchen-table");
    const b = new MouseBrain(FLAT, home, "m1", free, rng(2));
    const body = at(home.pos);
    let ran = Infinity;
    for (let now = 0; now < 2400 && ran === Infinity; now += 50) {
      const d = 4 - 1.6 * (Math.floor(now / 100) / 10);
      const i = b.think(percept(now, body, 0, [{ kind: "cat", pos: [10.8, 0, 2.5 + d], yaw: Math.PI, track: 1 }]), body);
      if (Math.hypot(i.vx, i.vz) > 0.1) ran = d;
    }
    expect(ran).toBeLessThan(1.6);
  });

  it("goes to another spot when it sees a person sitting in its own", () => {
    const home = spot("under-kitchen-table");
    const claimed: string[] = [];
    const b = new MouseBrain(FLAT, home, "m1", { claim: (_, s) => void claimed.push(s), takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined }, rng(2));
    const body = at(FLAT.mouseSpawns[0]!.pos);
    // It waits its own moment first.
    for (let now = 0; now < 2600; now += 50) b.think({ ...percept(now, body, 0, []), phase: "hiding", taken: [home.id] }, body);
    expect(claimed).toHaveLength(2);
    expect(claimed[1]).not.toBe(home.id);
  });

  it("keeps its plan when the room's searches for this tick are used up", () => {
    const home = spot("under-kitchen-table");
    const claimed: string[] = [];
    const b = new MouseBrain(FLAT, home, "m1", { claim: (_, s) => void claimed.push(s), takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined }, rng(2));
    const body = at(home.pos);
    const cat: Observation = { kind: "cat", pos: [10.8, 0, 3.6], yaw: Math.PI, track: 1 };
    for (let now = 0; now < 1000; now += 50) expect(b.think(percept(now, body, 0, [cat]), body, { search: () => false })).toMatchObject({ vx: 0, vz: 0 });
    expect(claimed).toEqual([home.id]);
    b.think(percept(1050, body, 0, [cat]), body);
    expect(claimed).toHaveLength(2);
  });
});
