// The finale of a round (OpenSpec finale): when it is, a faster cat, double coins, and what bots make of it.
import { describe, expect, it } from "vitest";
import { BOT_FINALE, FINALE, MOVE, ROUND, SCORE } from "../../src/shared/constants";
import { catSpeed, catWay, finaleMs, inFinale } from "../../src/shared/finale";
import { finaleOn } from "../../src/shared/finale-switch";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { MouseBrain, rng, SeekerBrain, type SpotClaims } from "../../src/worker/bots/brain";
import type { Percept } from "../../src/worker/bots/types";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const [HOLE] = FLAT.mouseHoles;
const AT_HOLE: Vec3 = [HOLE!.pos[0] + 0.3, 0, HOLE!.pos[2]];

function seeking(finale = true, seekingMs = 150_000) {
  let n = 0;
  const map = { ...FLAT, seekingMs: () => seekingMs };
  const opts = { botsEnabled: true, random: () => `tok${++n}`, economy: true, finale };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, map, null).state, map, opts);
  const [cat, a, b] = ["Cat", "A", "B"].map((name, i) => e.player(join(e, `c${i + 1}`, name, i + 1, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
  e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
  expect(e.start(T0)).toBe(true);
  expect(e.finaleAt).toBeNull();
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  drain(e);
  const bring = (p: Player, i: number, now: number) => {
    const c = e.state.cheese[i]!;
    Object.assign(c, { state: "carried", carrier: p.id });
    Object.assign(p, { pos: [...AT_HOLE], groundY: 0, groundAt: now - 100, lastMoveAt: now - 100, air: false, budget: 0 });
    e.message(p.id, { t: "move", pos: [AT_HOLE[0] - 0.05, 0, AT_HOLE[2]], yaw: 0, air: false }, now);
    expect(c.state).toBe("delivered");
  };
  return { e, map, opts, cat, a, b, start, end: start + seekingMs, bring };
}

describe("when it is", () => {
  it("the last 30 s, or 20 s where the search is shorter than two minutes", () => {
    expect([finaleMs(100_000), finaleMs(119_999), finaleMs(120_000), finaleMs(200_000)]).toEqual([20_000, 20_000, 30_000, 30_000]);
    expect([inFinale(null, 5), inFinale(undefined, 5), inFinale(5, 4), inFinale(5, 5)]).toEqual([false, false, false, true]);
  });

  it("everybody is told from the start of the search when it will be, also after a restart; without it nobody is", () => {
    const { e, map, opts, start, end } = seeking();
    expect(e.view().finaleAt).toBe(end - 30_000);
    e.state.checkpointAt = start;
    expect(RoomEngine.restore(e.serialize(), map, start + 100, new Set(["c1", "c2", "c3"]), opts).view().finaleAt).toBe(end - 30_000);
    expect("finaleAt" in seeking(false).e.view()).toBe(false);
    e.advance(end);
    expect("finaleAt" in e.view()).toBe(false);
  });

  it("can be switched off", () => {
    expect([finaleOn(true, ""), finaleOn(true, "off"), finaleOn(false, ""), finaleOn(false, "on")]).toEqual([true, false, false, true]);
  });
});

describe("the cat", () => {
  /** Walks to and fro for 2 s at this speed; how often the server puts it back. */
  const refused = (s: ReturnType<typeof seeking>, p: Player, speed: number, from: number) => {
    p.pos = [4, 0, 8];
    p.groundY = 0;
    p.budget = 0;
    p.lastMoveAt = from;
    drain(s.e);
    for (let i = 1; i <= 20; i++) s.e.message(p.id, { t: "move", pos: [4 + (i % 2) * speed * 0.1, 0, 8], yaw: 0, air: false }, from + i * 100);
    return sent(s.e, p.conn!).filter((m) => m.t === "correct").length;
  };

  it("may run 15% faster in the finale and not before; a mouse may not", () => {
    const s = seeking();
    const fast = MOVE.catSpeed * FINALE.catSpeed;
    expect(catSpeed(true)).toBeCloseTo(fast);
    expect(refused(s, s.cat, fast, s.start + 1000)).toBeGreaterThan(0);
    expect(refused(s, s.cat, fast, s.end - 30_000)).toBe(0);
    expect(refused(s, s.cat, fast * 1.12, s.end - 25_000)).toBeGreaterThan(0);
    expect(refused(s, s.a, MOVE.mouseSpeed * FINALE.catSpeed, s.end - 20_000)).toBeGreaterThan(0);
    const off = seeking(false);
    expect(refused(off, off.cat, fast, off.end - 30_000)).toBeGreaterThan(0);
  });

  it("gets no way at the new speed for the time before the finale", () => {
    expect([catWay(null, 5000, 1000), catWay(5000, 5000, 1000), catWay(4400, 5000, 1000), catWay(0, 5000, 1000)].map((v) => +v.toFixed(3))).toEqual([3.4, 3.4, 3.706, 3.91]);
    const { e, cat, end } = seeking();
    const begins = end - 30_000;
    const jump = (way: number, now: number) => {
      Object.assign(cat, { pos: [4, 0, 8], groundY: 0, budget: MOVE.tolerance, lastMoveAt: now - 500, air: false });
      drain(e);
      e.message(cat.id, { t: "move", pos: [4 + way, 0, 8], yaw: 0, air: false }, now);
      return sent(e, "c1").every((m) => m.t !== "correct");
    };
    expect([jump(1.99, begins), jump(2.2, begins), jump(2.2, begins + 500)]).toEqual([true, false, true]);
  });
});

describe("cheese in the finale", () => {
  it("is said to be worth double by the server, whenever the news arrives", () => {
    const { e, a, start, end, bring } = seeking();
    const news = () => ["c1", "c2", "c3"].map((c) => sent(e, c).flatMap((m) => (m.t === "cheese" && m.event?.kind === "delivered" ? [m.event.finale] : [])));
    drain(e);
    bring(a, 0, start + 1000);
    expect(news()).toEqual([[undefined], [undefined], [undefined]]);
    drain(e);
    bring(a, 1, end - 30_000);
    expect(news()).toEqual([[true], [true], [true]]);
  });

  it("pays double coins and the usual points", () => {
    const { e, cat, a, b, start, end, bring } = seeking();
    bring(a, 0, start + 1000);
    expect([a.finaleCoins, b.finaleCoins]).toEqual([0, 0]);
    a.wallet = b.wallet = cat.wallet = 0;
    bring(b, 1, end - 20_000);
    expect([a.finaleCoins, b.finaleCoins]).toEqual([SCORE.cheeseTeam, SCORE.courier]);
    drain(e);
    e.advance(end);
    const line = (p: Player) => e.state.results!.lines.find((l) => l.id === p.id)!.round;
    // Eight for staying free, four for the cheese, whenever it came home.
    expect([line(a), line(b)]).toEqual([12, 12]);
    expect([a.score, b.score]).toEqual([12, 12]);
    expect([a.wallet, b.wallet]).toEqual([12 + 1 + 2, 15]);
    // What the wallet had room for is what it is told.
    const purse = (c: string) => sent(e, c).flatMap((m) => (m.t === "purse" ? [m.purse] : [])).at(-1);
    e.advance(end + 50);
    expect([purse("c2")?.finale, purse("c3")?.finale, purse("c1")?.finale]).toEqual([1, 3, undefined]);
    e.start(end + 1000);
    expect([a.finaleCoins, b.finaleCoins]).toEqual([0, 0]);
  });

  it("a mouse that leaves gets nothing of it", () => {
    const { e, a, b, end, bring } = seeking();
    bring(a, 0, end - 20_000);
    b.forfeited = true;
    b.wallet = 0;
    e.advance(end);
    expect(b.wallet).toBe(0);
  });
});

describe("bots", () => {
  const at = (pos: Vec3) => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });
  const percept = (now: number, pos: Vec3, more: Partial<Percept>): Percept => ({ phase: "seeking", now, self: { pos, yaw: 0, onGround: true }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", ...more });

  it("a cat goes faster in it, on easy only by half", () => {
    const top = (difficulty: "easy" | "normal" | "hard", finale: boolean) => {
      const cat = new SeekerBrain(FLAT, rng(3));
      const body = at(FLAT.catSpawn.pos);
      let most = 0;
      for (let now = 1000; now < 6000; now += 50) {
        const i = cat.think(percept(now, body.pos, { difficulty, finale }), body);
        most = Math.max(most, Math.hypot(i.vx, i.vz));
        body.pos = [body.pos[0] + i.vx * 0.05, body.pos[1], body.pos[2] + i.vz * 0.05];
      }
      return most;
    };
    for (const d of ["easy", "normal", "hard"] as const) expect(top(d, true) / top(d, false)).toBeCloseTo(1 + (FINALE.catSpeed - 1) * BOT_FINALE[d].hurry, 2);
  });

  it("a mouse goes for the cheese sooner, but not on easy", () => {
    const claims: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => false, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
    const sets = (difficulty: "easy" | "normal" | "hard", finale: boolean) => {
      const mouse = new MouseBrain(FLAT, FLAT.hidingSpots[0]!, "b1", claims, rng(11));
      const body = at(FLAT.hidingSpots[0]!.pos);
      const cheese = { delivered: 0, carrying: false, pieces: FLAT.cheeseSpots.slice(0, 1).map((s) => ({ id: "x", pos: s.pos })), spots: [], crumbs: [] };
      for (let now = 1000; now < 90_000; now += 50) {
        mouse.think(percept(now, body.pos, { difficulty, finale, cheese }), body);
        if (mouse["errand"]) return now - 1000;
      }
      return Infinity;
    };
    expect(sets("normal", true)).toBeLessThan(sets("normal", false));
    expect(sets("hard", true)).toBeLessThan(sets("hard", false));
    expect(sets("easy", true)).toBe(sets("easy", false));
  });
});
