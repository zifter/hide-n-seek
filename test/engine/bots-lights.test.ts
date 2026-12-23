// Bots in an evening round (OpenSpec lights-out): the cat sees by the lantern and goes to the click, mice use cords.
import { describe, expect, it } from "vitest";
import { LIGHTS, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { standAt } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import type { Body } from "../../src/shared/physics";
import { MouseBrain, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import type { Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const cord = (room: string) => MAP.cords.find((c) => c.room === room)!;

/** A bot cat after a person's mouse, at the start of seeking in the evening. */
function hunted() {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 1, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "evening" });
  const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
  const driver = new BotDriver();
  let now = T0;
  /** What the cat's brain was given last. */
  const last: { percept?: Percept } = {};
  const run = (ms: number, each?: () => boolean | void) => {
    for (const end = now + ms; now < end; ) {
      e.advance((now += 50));
      driver.tick(e, now);
      if (each?.()) return true;
    }
    return false;
  };
  run(ROUND.hidingMs + 100);
  expect(e.state.phase).toBe("seeking");
  const cat = e.seeker()!;
  const brain = [...driver["bots"].values()].find((b) => b.role === "seeker")!.brain;
  const think = brain.think.bind(brain);
  brain.think = (p, ...rest) => ((last.percept = p), think(p, ...rest));
  const put = (p: typeof me, pos: Vec3) => (p.pos = [...pos] as Vec3);
  return { e, me, cat, run, last, put, brain, now: () => now };
}

describe("a bot cat in the dark", () => {
  it("does not perceive a mouse beyond the lantern, nor objects and cheese spots there", () => {
    const { e, me, cat, last, put, run, brain, now } = hunted();
    // It only stands and looks.
    brain.think = (p) => ((last.percept = p), { vx: 0, vz: 0, jump: false, swing: false, yaw: Math.PI / 2 });
    const look = (d: number) => {
      put(cat, [1.2, 0, 3]);
      cat.yaw = Math.PI / 2;
      put(me, [1.2 + d, 0, 3]);
      run(3000);
      return last.percept!;
    };
    expect(look(5).seen).toHaveLength(1);
    const lit = last.percept!.objects.length;
    put(me, standAt(cord("living"), "mouse"));
    e.message(me.id, { t: "pull", id: "cord-living" }, now());
    const p = look(5);
    expect(p.seen).toHaveLength(0);
    expect(p.lights!.dark.map((d) => d.room)).toEqual(["living"]);
    expect(p.objects.length).toBeLessThanOrEqual(lit);
    for (const o of [...p.objects.map((x) => x.pos), ...p.cheese!.spots.map((s) => MAP.cheeseSpots.find((x) => x.id === s.id)!.pos)]) expect(Math.hypot(o[0] - 1.2, o[1], o[2] - 3)).toBeLessThanOrEqual(LIGHTS.lantern);
    expect(look(2.5).seen).toHaveLength(1);
    // An object hopping out there is not heard either: a person's client does not know of it.
    const hop = (d: number) => {
      put(cat, [1.2, 0, 3]);
      put(me, [1.2 + d, 0, 3]);
      me.mask = { slot: [...propSources(MAP).keys()][0]!, seed: 1, tail: 0, turn: 0, since: now() } as never;
      const heard: Vec3[] = [];
      for (const air of [false, true, false]) {
        me.air = air;
        me.groundAt = now();
        run(50);
        heard.push(...last.percept!.knocks!);
      }
      me.mask = null;
      return heard.length;
    };
    expect([hop(4), hop(2.5)]).toEqual([0, 2]);
  });

  it("goes to the click in the next room and switches the light on again", () => {
    const { e, me, cat, put, run, now } = hunted();
    put(cat, [7.7, 0, 8]);
    put(me, standAt(cord("living"), "mouse"));
    e.message(me.id, { t: "pull", id: "cord-living" }, now());
    // Gone at once: nobody to chase.
    put(me, [-4, 0, 1]);
    const from = now();
    expect(run(LIGHTS.darkMs - 1000, () => !e.state.lamps!.dark.length)).toBe(true);
    expect(now() - from).toBeGreaterThan(500);
    expect(sent(e, "c1").flatMap((m) => (m.t === "lights" && m.event ? [m.event.kind] : []))).toEqual(["off", "on"]);
  });

  it("goes to look at the fuse box it hears, and to no cord while the whole house is out", () => {
    const { e, me, cat, put, run, brain, now } = hunted();
    const box = MAP.fuseBox!;
    put(cat, [6, 0, 8]);
    cat.yaw = -Math.PI / 2;
    put(me, standAt(box, "mouse"));
    e.message(me.id, { t: "pull", id: box.id }, now());
    expect(e.state.lamps!.fuse!.until).not.toBeNull();
    put(me, [-4, 0, 1]);
    const seeker = brain as unknown as { lamp: unknown };
    expect(run(6000, () => (expect(seeker.lamp).toBeNull(), Math.hypot(cat.pos[0] - box.pos[0], cat.pos[2] - box.pos[2]) < 3))).toBe(true);
  });

  it("finds only crumbs that fell where it could see the carrier", () => {
    const { e, me, cat, last, put, run, brain, now } = hunted();
    brain.think = (p) => ((last.percept = p), { vx: 0, vz: 0, jump: false, swing: false, yaw: Math.PI / 2 });
    put(cat, [7, 0, 8.1]);
    put(me, [12, 0, 8.1]);
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: me.id });
    const walk = () => {
      for (let x = 12; x > 11; x -= 0.1) (put(me, [x, 0, 8.1]), run(50));
      put(me, [13.65, 0, 8.1]);
      put(cat, [10, 0, 8.1]);
      cat.yaw = Math.PI / 2;
      run(100);
      return last.percept!.cheese!.crumbs.length;
    };
    e.state.lamps!.fuse = { since: now(), until: now() + LIGHTS.fuseMs };
    expect(walk()).toBe(0);
    // Lit, the same walk leaves a trail.
    e.state.lamps!.fuse.until = null;
    put(cat, [7, 0, 8.1]);
    expect(walk()).toBeGreaterThan(1);
  });

  it("stays after a mouse it sees, whatever clicks", () => {
    const { e, me, cat, put, run, brain, now } = hunted();
    put(cat, [2, 0, 8]);
    cat.yaw = Math.PI / 2;
    put(me, [6, 0, 8]);
    const seeker = brain as unknown as { chase: unknown; lamp: unknown };
    expect(run(8000, () => !!seeker.chase)).toBe(true);
    // The click comes from the next room.
    e.state.lamps!.dark.push({ room: "living", since: now(), until: now() + LIGHTS.darkMs });
    expect(run(6000, () => (expect(seeker.lamp).toBeNull(), e.state.phase === "results"))).toBe(true);
    expect(e.state.results!.outcome).toBe("seeker");
  });
});

describe("mouse bots and the cords", () => {
  it("one that hides again after its cord leaves the cheese run to the others", () => {
    const calls: string[] = [];
    const claims: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => (calls.push("run"), true), home: () => void calls.push("home"), light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
    const spot = MAP.hidingSpots.find((s) => s.room === "kitchen")!;
    // Always in the mood for a cord.
    const brain = new MouseBrain(MAP, spot, "b1", claims, () => 0.01);
    const body: Body = { pos: [...spot.pos] as Vec3, vy: 0, onGround: true };
    const percept = (now: number, cat: boolean): Percept => ({
      phase: "seeking", now, self: { pos: body.pos, yaw: 0, onGround: true }, seen: cat ? [{ kind: "cat", pos: [spot.pos[0] - 6, 0, spot.pos[2]], yaw: Math.PI, track: 1 }] : [], objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal",
      cheese: { delivered: 0, carrying: false, pieces: [{ id: "c1", pos: MAP.cheeseSpots[0]!.pos }], spots: [], crumbs: [] }, lights: { dark: [], resting: [], fuse: null, cord: null },
    });
    let now = 0;
    const inside = brain as unknown as { lamp: unknown };
    while (!inside.lamp && now < 120_000) brain.think(percept((now += 50), false), body);
    expect(inside.lamp).not.toBeNull();
    expect(calls.at(-1)).toBe("run");
    // The cord is pulled, and there is the cat.
    inside.lamp = null;
    brain.think(percept((now += 50), true), body);
    expect(calls.at(-1)).toBe("home");
  });

  it("use them in some rounds, seldom two at once, and never by day", { timeout: 60_000 }, () => {
    const at: number[][] = [];
    for (const light of ["evening", "day"] as const)
      for (let r = 0; r < 8; r++) {
        let n = 0;
        const e = new RoomEngine(RoomEngine.create(`L${r}`, "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => light });
        join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
        const d = new BotDriver();
        const pulls: number[] = [];
        for (let now = T0; now < T0 + 200_000 && e.state.phase !== "results"; now += 50) {
          e.advance(now);
          d.tick(e, now);
          for (const m of sent(e, "c1")) if (m.t === "lights" && m.event?.kind === "off") pulls.push(m.event.at);
          e.out = [];
        }
        if (light === "day") expect(pulls).toEqual([]);
        else at.push(pulls);
      }
    expect(at.filter((p) => p.length).length).toBeGreaterThan(2);
    for (const p of at) for (let i = 1; i < p.length; i++) expect(p[i]! - p[i - 1]!).toBeGreaterThan(5000);
  });
});

describe("a bot cat on top of furniture it can walk up", () => {
  it("comes down again and goes on searching, by day too", () => {
    const map = houseNamed("house:gallery");
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, map, { role: "mouse", bots: 1, difficulty: "normal" }).state, map, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const driver = new BotDriver();
    let now = T0;
    const run = (ms: number) => {
      for (const end = now + ms; now < end; ) {
        e.advance((now += 50));
        driver.tick(e, now);
      }
    };
    run(ROUND.hidingMs + 100);
    const cat = e.seeker()!;
    // The top step of the toy castle, higher over the floor than a waypoint may be from a body.
    cat.pos = [11.45, 3.24, 3.6];
    const bot = [...driver["bots"].values()].find((b) => b.role === "seeker")!;
    bot.body.pos = [11.45, 3.24, 3.6];
    // With no way it is on already, as after a noise.
    Object.assign(bot.brain, { path: null, goal: null, look: null });
    run(8000);
    expect(Math.hypot(cat.pos[0] - 11.45, cat.pos[2] - 3.6)).toBeGreaterThan(1);
  });
});
