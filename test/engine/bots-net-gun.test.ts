// Bots and the cat's net gun (OpenSpec net-gun): they buy it, shoot it and step out of its way by the rules of everybody.
import { describe, expect, it } from "vitest";
import { BODY, BOT_GUN, ECONOMY, MOVE, NET_GUN, ROUND } from "../../src/shared/constants";
import { forward, type Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import { clearWalk } from "../../src/shared/nav";
import { netWay } from "../../src/shared/net-gun";
import { step, type Body } from "../../src/shared/physics";
import type { Difficulty } from "../../src/shared/protocol";
import { MouseBrain, rng, SeekerBrain, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import type { Intent, ItemsPercept, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const LEVELS: Difficulty[] = ["easy", "normal", "hard"];
/** A place with clear floor for 6 m ahead and a metre to both sides. */
const [AT, YAW] = (() => {
  for (const w of MAP.waypoints)
    for (let yaw = 0; yaw < 6.2; yaw += 0.2) {
      const [fx, fz] = forward(yaw);
      const p = (d: number, s: number): Vec3 => [w.pos[0] + fx * d + fz * s, w.pos[1], w.pos[2] + fz * d - fx * s];
      if ([-0.9, 0, 0.9].every((s) => clearWalk(MAP, "cat", p(0, s), p(6, s))) && clearWalk(MAP, "cat", p(5, -1), p(5, 1))) return [w.pos, yaw] as const;
    }
  throw new Error("no place");
})();
const ahead = (d: number, aside = 0): Vec3 => [AT[0] + forward(YAW)[0] * d + forward(YAW)[1] * aside, AT[1], AT[2] + forward(YAW)[1] * d - forward(YAW)[0] * aside];
const body = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });
const none: ItemsPercept = { have: {}, traps: [], shown: [], held: [] };
const percept = (now: number, b: Body, yaw: number, items: ItemsPercept, more: Partial<Percept> = {}): Percept => ({ phase: "seeking", now, self: { pos: b.pos, yaw, onGround: true }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", items, ...more });

describe("a bot cat with a net gun", () => {
  /** The first shot at a mouse that is at `mouse(t)`, t ms after it came into view; the cat stands still. */
  function shot(difficulty: Difficulty, mouse: (t: number) => Vec3, items: Partial<ItemsPercept> = {}, seed = 5): { at: number; use: NonNullable<Intent["use"]> } | null {
    const brain = new SeekerBrain(MAP, rng(seed));
    for (let t = 0; t <= 2800; t += 50) {
      const use = brain.think(percept(100_000 + t, body(AT), YAW, { ...none, have: { netgun: 2 }, gunReady: true, ...items }, { difficulty, seen: [{ kind: "mouse", pos: mouse(t), yaw: 0, track: 1 }] }), body(AT)).use;
      if (use) return { at: t, use };
    }
    return null;
  }

  it("shoots at a mouse it has watched for a moment, from near enough, and at most so far off", () => {
    for (const d of LEVELS) {
      const s = shot(d, () => ahead(5))!;
      expect(s.use.item).toBe("netgun");
      expect(s.at).toBeGreaterThanOrEqual(BOT_GUN[d].afterMs);
      expect(s.at).toBeLessThan(BOT_GUN[d].afterMs + 200);
      expect(Math.abs(s.use.yaw - YAW)).toBeLessThanOrEqual((BOT_GUN[d].errorDeg * Math.PI) / 180 + 1e-6);
      expect(s.use.pitch).toBeLessThan(0);
    }
    expect(shot("hard", () => ahead(1.5))).toBeNull();
    expect(shot("hard", () => ahead(BOT_GUN.far + 0.5))).toBeNull();
  });

  it("does not shoot while it loads, without a gun, or at a mouse that is held already", () => {
    expect(shot("hard", () => ahead(5), { gunReady: false })).toBeNull();
    expect(shot("hard", () => ahead(5), { have: {} })).toBeNull();
    expect(shot("hard", () => ahead(5), { held: [ahead(5)] })).toBeNull();
  });

  it("aims ahead of a mouse that runs, the more the harder it is", () => {
    const mean = (d: Difficulty) => {
      const all = Array.from({ length: 40 }, (_, i) => shot(d, (t) => ahead(5, -0.9 + (t / 1000) * 0.9), {}, (i + 1) * 98_764_321)!);
      // From the straight line to the mouse at that moment, to the side it runs to.
      return all.reduce((sum, s) => sum + (s.use.yaw - YAW) - Math.atan2(-0.9 + (s.at / 1000) * 0.9, 5), 0) / all.length;
    };
    const [easy, normal, hard] = LEVELS.map(mean) as [number, number, number];
    expect(Math.abs(easy)).toBeLessThan(0.03);
    expect(normal).toBeGreaterThan(easy + 0.02);
    expect(hard).toBeGreaterThan(normal + 0.01);
    // Half a second of flight at 0.9 m/s.
    expect(hard).toBeCloseTo(0.09, 1);
  });
});

describe("a bot mouse and a net", () => {
  const claims: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => false, home: () => undefined, light: () => false, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
  const eye: Vec3 = [AT[0], AT[1] + 0.88, AT[2]];
  const net = { id: "n1", from: eye, at: 0, ...(() => { const { to, ms } = netWay(MAP, eye, YAW, Math.atan2(-0.7, 5)); return { to, endAt: ms }; })() };

  /** How far to the side of the net's way it gets by the time the net is there. */
  function aside(seed: number, difficulty: Difficulty, more: Partial<Percept> = {}, start = ahead(5, 0.05)): number {
    const brain = new MouseBrain(MAP, { ...MAP.hidingSpots[0]!, pos: start }, "b", claims, rng(seed));
    let b = body(start);
    for (let t = 250; t < 600; t += 50) {
      const i = brain.think(percept(t, b, 0, { ...none, nets: [net] }, { difficulty, ...more }), b);
      for (let k = 0; k < 3; k++) b = step(b, i, MOVE.dt, MAP, BODY.mouse);
    }
    const [fx, fz] = forward(YAW);
    return Math.abs((b.pos[0] - AT[0]) * fz - (b.pos[2] - AT[2]) * fx);
  }

  it("steps out of its way as often as its level says", () => {
    for (const d of LEVELS) {
      const n = Array.from({ length: 300 }, (_, i) => aside(i * 7919 + 1, d)).filter((x) => x > NET_GUN.radius + BODY.mouse.radius).length / 300;
      expect(Math.abs(n - BOT_GUN[d].dodge), d).toBeLessThan(0.1);
    }
  });

  it("stays where it is in disguise, and when the net goes past it", () => {
    for (let s = 1; s < 40; s++) {
      expect(aside(s, "hard", { mask: { on: true, ready: false } })).toBeLessThan(0.1);
      expect(aside(s, "hard", {}, ahead(5, 0.9))).toBeCloseTo(0.9, 1);
    }
  });
});

it("a net counts for a mouse bot from when it comes into its view, not from the shot", () => {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "seeker", bots: 1, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true, light: () => "day" });
  join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
  e.advance(T0 + ROUND.hidingMs);
  const bot = e.bots()[0]!;
  const st = { traps: new Map(), nets: new Map() };
  bot.pos = ahead(5);
  const start = T0 + ROUND.hidingMs;
  const eye: Vec3 = [AT[0], AT[1] + 0.88, AT[2]];
  e.state.items!.nets = [{ id: "n1", from: eye, to: ahead(5), at: start, endAt: start + 10_000, clear: {}, met: [], full: false }];
  const d = new BotDriver();
  const wall = { min: [-100, -100, -100], max: [100, 100, 100] } as never;
  const seen = (ms: number, cover: never[]) => d["itemsOf"](e, bot, st as never, cover, 250, start + ms).nets!.length;
  expect([seen(0, [wall]), seen(300, [wall]), seen(350, []), seen(550, []), seen(600, [])]).toEqual([0, 0, 0, 0, 1]);
  // Out of view for a moment: it has to notice it again.
  expect([seen(650, [wall]), seen(700, []), seen(900, []), seen(950, [])]).toEqual([0, 0, 0, 1]);
});

describe("whole rounds", () => {
  it("bots buy it where the shop has it", () => {
    const bought = new Set<string>();
    for (const difficulty of LEVELS)
      for (let i = 0; i < 12; i++) {
        let n = 0;
        const code = `AB${String.fromCharCode(65 + i)}D`;
        const e = new RoomEngine(RoomEngine.create(code, "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true });
        join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
        e.advance(T0 + ROUND.hidingMs);
        e.endRound("hiders", T0 + 60_000);
        for (const p of e.players) p.wallet = 15;
        drain(e);
        expect(e.startRound(T0 + 63_000)).toBe(true);
        const items = e.seeker()!.items;
        expect(items.reduce((sum, b) => sum + b.paid, 0)).toBeLessThanOrEqual(ECONOMY.seekerCap);
        if (items.some((b) => b.item === "netgun")) bought.add(difficulty);
      }
    expect([...bought].sort()).toEqual([...LEVELS].sort());
  });

  it.each(LEVELS)("a cat on %s hits mice with it, and never shoots more than twice", (difficulty) => {
    let hits = 0;
    let most = 0;
    for (let i = 0; i < 8 && !hits; i++) {
      let n = 0;
      const e = new RoomEngine(RoomEngine.create(`AB${String.fromCharCode(65 + i)}D`, "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true, light: () => "day" });
      const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
      e.seeker()!.items = [{ item: "netgun", paid: 6 }];
      const d = new BotDriver();
      const under = new Set<string>();
      for (let now = T0; e.state.phase !== "results"; now += 50) {
        e.advance(now);
        e.player(me)!.pos = [500, 0, 500];
        d.tick(e, now);
        for (const h of e.players) if (h.netUntil) under.add(`${h.id} ${h.netUntil}`);
        most = Math.max(most, e.state.items?.count ?? 0);
        e.out = [];
      }
      hits += under.size;
    }
    expect(hits).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(NET_GUN.shots);
  }, 30_000);
});
