// Bots with coins and the cat's items (spec bot-players, OpenSpec coins-and-shop), and a ghost that disarms a trap.
import { describe, expect, it } from "vitest";
import { BOT_ITEMS, ECONOMY, LIGHTS, PRANK, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { crossesTrap, type ItemEvent, type ItemsView } from "../../src/shared/items";
import { houseById, houseNamed } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS, houseId } from "../../src/shared/maps/house-variants";
import { routesFrom, routeTo } from "../../src/shared/nav";
import { step, type Body } from "../../src/shared/physics";
import { MouseBrain, rng, SeekerBrain, type SpotClaims } from "../../src/worker/bots/brain";
import { busyPlaces } from "../../src/worker/bots/busy";
import { BotDriver } from "../../src/worker/bots/driver";
import type { Intent, ItemsPercept, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { BODY, MOVE } from "../../src/shared/constants";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const at = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });
const none: ItemsPercept = { have: {}, traps: [], shown: [], held: [] };
const percept = (now: number, body: Body, yaw: number, items: ItemsPercept, more: Partial<Percept> = {}): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw, onGround: body.onGround }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", items, ...more });

/** Lets a brain walk for `ms` and returns every item it used, with where it stood. */
function walk(brain: SeekerBrain | MouseBrain, body: Body, ms: number, items: (now: number) => ItemsPercept, each: (body: Body, i: Intent, now: number) => boolean | void = () => undefined): Body {
  const cat = brain instanceof SeekerBrain;
  let yaw = 0;
  for (let now = 100_000; now < 100_000 + ms; now += 50) {
    const i = brain.think(percept(now, body, yaw, items(now)), body);
    yaw = i.yaw;
    if (each(body, i, now)) break;
    for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, MAP, cat ? BODY.cat : BODY.mouse);
  }
  return body;
}

describe("bots in the shop", () => {
  /** A room after a round, alone with bots; the next cat is a bot. */
  function results(wallet: number, economy = true) {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "hard" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, economy });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    e.advance(T0 + ROUND.hidingMs);
    e.endRound("hiders", T0 + 60_000);
    for (const p of e.players) p.wallet = wallet;
    drain(e);
    return e;
  }

  it("the next cat buys for its coins, mice a spare mask at most, by the prices and limits of everybody", () => {
    const seen = new Set<string>();
    for (const wallet of [2, 5, 9, 15]) {
      const e = results(wallet);
      expect(e.startRound(T0 + 63_000)).toBe(true);
      for (const p of e.players) {
        const paid = p.items.reduce((sum, b) => sum + b.paid, 0);
        expect(p.wallet).toBe(wallet - paid);
        expect(paid).toBeLessThanOrEqual(p.role === "seeker" ? ECONOMY.seekerCap : ECONOMY.items.spare.price);
        for (const b of p.items) expect(ECONOMY.items[b.item].role).toBe(p.role);
        if (!p.bot) expect(p.items).toEqual([]);
        for (const b of p.items) seen.add(b.item);
      }
      expect(e.seeker()!.bot).toBe(true);
      expect(e.seeker()!.items.length > 0).toBe(wallet >= 4);
    }
    expect([...seen].sort()).toEqual(["mousetrap", "netgun", "popper", "spare"]);
  });

  it("nobody hears of it, and without coins nothing is bought", () => {
    const e = results(15);
    e.startRound(T0 + 63_000);
    expect(sent(e, "c1").filter((m) => m.t === "purse" && m.purse.coins !== 15)).toEqual([]);
    const off = results(15, false);
    off.startRound(T0 + 63_000);
    expect(off.players.every((p) => p.items.length === 0 && p.wallet === 15)).toBe(true);
  });
});

describe("a bot cat with items", () => {
  it("puts a trap where mice pass, and the second one somewhere else", () => {
    const placed: Vec3[] = [];
    let have = 2;
    const items = (): ItemsPercept => ({ ...none, have: { mousetrap: have }, traps: placed.map((pos, i) => ({ id: `t${i}`, pos })) });
    walk(new SeekerBrain(MAP, rng(7)), at(MAP.catSpawn.pos), 60_000, items, (body, i) => {
      if (i.use?.item !== "mousetrap") return;
      have--;
      placed.push([body.pos[0] + Math.sin(i.use.yaw) * ECONOMY.trapForward, body.pos[1], body.pos[2] + Math.cos(i.use.yaw) * ECONOMY.trapForward]);
    });
    expect(placed).toHaveLength(2);
    const busy = MAP.waypoints.filter((w) => busyPlaces(MAP)!.has(w.id));
    for (const p of placed) expect(Math.min(...busy.map((w) => Math.hypot(w.pos[0] - p[0], w.pos[2] - p[2])))).toBeLessThan(0.1);
    expect(Math.hypot(placed[0]![0] - placed[1]![0], placed[0]![2] - placed[1]![2])).toBeGreaterThan(3);
  });

  it("every house has places where mice pass", () => {
    for (const v of HOUSE_VARIANTS) {
      const map = houseById(houseId(v))!;
      expect(busyPlaces(map)!.size / map.waypoints.length, v.id).toBeGreaterThan(0.03);
      expect(busyPlaces(map)!.size / map.waypoints.length, v.id).toBeLessThan(0.5);
    }
  });

  it("throws a popper where it has not looked yet, and goes to what it shows, not before", () => {
    const brain = new SeekerBrain(MAP, rng(3));
    let thrownAt: number | null = null;
    let from: Vec3 | null = null;
    const shown = MAP.hidingSpots.map((s) => s.pos).sort((a, b) => Math.hypot(b[0] - MAP.catSpawn.pos[0], b[2] - MAP.catSpawn.pos[2]) - Math.hypot(a[0] - MAP.catSpawn.pos[0], a[2] - MAP.catSpawn.pos[2]))[0]!;
    const pop = () => thrownAt! + ECONOMY.popperFlightMs + ECONOMY.popperFuseMs;
    const end = walk(
      brain,
      at(MAP.catSpawn.pos),
      60_000,
      (now) => ({ ...none, have: { popper: thrownAt === null ? 1 : 0 }, shown: thrownAt !== null && now >= pop() && now < pop() + ECONOMY.revealMs ? [shown] : [] }),
      (body, i, now) => {
        if (i.use) [thrownAt, from] = [now, [...body.pos] as Vec3];
        return thrownAt !== null && now > pop() && Math.hypot(body.pos[0] - shown[0], body.pos[2] - shown[2]) < 2.5;
      },
    );
    expect(from).not.toBeNull();
    expect(Math.hypot(end.pos[0] - shown[0], end.pos[2] - shown[2])).toBeLessThan(2.5);
  });

  it("everything a popper shows waits for its reaction time", () => {
    const [near, far] = [MAP.hidingSpots.find((s) => s.id === "behind-tree")!, MAP.hidingSpots.find((s) => s.id === "on-balcony")!];
    const brain = new SeekerBrain(MAP, rng(31));
    const body = at(MAP.catSpawn.pos);
    brain["watchItems"](percept(1000, body, 0, none), { ...none, shown: [near.pos, far.pos] }, body.pos, 285);
    const first = brain["knock"]!.pos;
    const other = first === near.pos ? far : near;
    const picks = (now: number) => new Set(Array.from({ length: 30 }, () => (brain["tips"] = brain["tips"].length ? brain["tips"] : [{ pos: other.pos, from: 1285, until: 16_000 }], brain["pickSpot"](body.pos, now)!.id)));
    expect(brain["knock"]!.from).toBe(1285);
    expect(brain["tips"]).toMatchObject([{ pos: other.pos, from: 1285 }]);
    expect(picks(1050).size).toBeGreaterThan(1);
    expect([...picks(1300)]).toEqual([other.id]);
  });

  it("goes to a mouse in its trap, also where it has just been because of a sound", () => {
    const brain = new SeekerBrain(MAP, rng(7));
    const body = at(MAP.catSpawn.pos);
    const held = MAP.hidingSpots[0]!.pos;
    brain["knock"] = { pos: [held[0] + 0.5, held[1], held[2]], from: 500, went: true };
    const watch = (now: number, h: Vec3[]) => brain["watchItems"](percept(now, body, 0, none), { ...none, held: h }, body.pos, 285);
    watch(1000, [held]);
    expect(brain["knock"]).toEqual({ pos: held, from: 1285, went: false });
    // Told once, not again and again.
    brain["knock"]!.went = true;
    watch(1050, [held]);
    expect(brain["knock"]!.went).toBe(true);
  });

  it("does not throw one into the dark, nor without having one", () => {
    let used = 0;
    const lights = { dark: MAP.rooms.map((r) => ({ room: r.id, since: 0, until: 1e9 })), resting: [], fuse: null, cord: null } as never;
    const brain = new SeekerBrain(MAP, rng(3));
    const body = at(MAP.catSpawn.pos);
    expect(brain["popperFrom"](percept(1000, body, 0, { ...none, have: { popper: 1 } }), body, true)).not.toBeNull();
    expect(brain["popperFrom"](percept(1000, body, 0, { ...none, have: { popper: 1 } }, { lights }), body, true)).toBeNull();
    walk(brain, body, 20_000, () => none, (_, i) => void (i.use && used++));
    expect(used).toBe(0);
  });
});

describe("a bot mouse and a trap it sees", () => {
  const claims: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => true, home: () => undefined, light: () => true, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
  /** A way with another one that is a little longer, and a trap on it. */
  const [from, to, trap] = (() => {
    for (const a of MAP.hidingSpots)
      for (const b of MAP.hidingSpots) {
        const ids = routeTo(routesFrom(MAP, "mouse", a.near), b.near) ?? [];
        if (ids.length < 4) continue;
        const pos = MAP.waypoints.find((w) => w.id === ids[ids.length >> 1])!.pos;
        const plain = routesFrom(MAP, "mouse", a.near).dist.get(b.near)!;
        const round = routesFrom(MAP, "mouse", a.near, (x, y) => (crossesTrap(y, x, pos) ? 100 : 0)).dist.get(b.near)!;
        if (round - plain < 4 && Math.hypot(pos[0] - a.pos[0], pos[2] - a.pos[2]) > 1) return [a, b, pos] as const;
      }
    throw new Error("no such way");
  })();
  const crossed = (items: ItemsPercept) => {
    let over = false;
    let last: Vec3 | null = null;
    const end = walk(new MouseBrain(MAP, to, "m", claims, rng(1)), at(MAP.waypoints.find((w) => w.id === from.near)!.pos), 20_000, () => items, (body) => {
      if (last && crossesTrap(last, body.pos, trap)) over = true;
      last = [...body.pos] as Vec3;
    });
    expect(Math.hypot(end.pos[0] - to.pos[0], end.pos[2] - to.pos[2])).toBeLessThan(0.3);
    return over;
  };

  it("goes another way, and over it when it has not seen it", () => {
    expect(crossed(none)).toBe(true);
    expect(crossed({ ...none, traps: [{ id: "t", pos: trap }] })).toBe(false);
  });

  it("knows only of those it has had in view for a moment", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "seeker", bots: 1, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, economy: true });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const driver = new BotDriver();
    const bot = e.bots()[0]!;
    let last: Percept | null = null;
    let now = T0;
    const run = (ms: number) => {
      for (const end = now + ms; now < end; ) {
        e.advance((now += 50));
        driver.tick(e, now);
      }
    };
    run(ROUND.hidingMs + 100);
    const brain = [...driver["bots"].values()][0]!.brain;
    brain.think = (p) => ((last = p), { vx: 0, vz: 0, jump: false, swing: false, yaw: 0 });
    const w = MAP.waypoints.find((x) => x.id === from.near)!;
    bot.pos = [...w.pos] as Vec3;
    const far = [...MAP.waypoints].sort((a, b) => Math.hypot(b.pos[0] - w.pos[0], b.pos[2] - w.pos[2]) - Math.hypot(a.pos[0] - w.pos[0], a.pos[2] - w.pos[2]))[0]!;
    e.state.items!.traps.push({ id: "near", pos: [w.pos[0] + 0.8, w.pos[1], w.pos[2]], yaw: 0 }, { id: "far", pos: far.pos, yaw: 0 });
    run(100);
    expect(last!.items!.traps).toEqual([]);
    run(1000);
    expect(last!.items!.traps.map((t) => t.id)).toEqual(["near"]);
    expect(BOT_ITEMS.trapSight).toBeLessThan(Math.hypot(far.pos[0] - w.pos[0], far.pos[2] - w.pos[2]));
  });
});

describe("a ghost and a trap", () => {
  function haunted(light: "day" | "evening" = "day") {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => light, economy: true, pranks: true });
    const [cat, mouse, ghost, other] = [1, 2, 3, 4].map((i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i === 1 ? { ticket: "ticket" } : {})!)!) as [never, never, never, never] as unknown as import("../../src/worker/engine").Player[];
    e.message(cat!.id, { t: "settings", seekerMode: "host" }, T0);
    expect(e.start(T0)).toBe(true);
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    // A place with nothing else to prank.
    const spot = MAP.waypoints.map((w) => w.pos).find((p) => !e.prankTargets(start, ghost!).some((t) => t.at.some((x) => Math.hypot(x[0] - p[0], x[1] - p[1] - 0.6, x[2] - p[2]) <= PRANK.range)))!;
    for (const g of [ghost!, other!]) Object.assign(g, { role: "ghost", caughtAt: 0, pos: [spot[0], spot[1] + 0.6, spot[2]] });
    const lay = (id: string) => e.state.items!.traps.push({ id, pos: [...spot] as Vec3, yaw: 0 });
    lay("t1");
    e.advance(start + 50);
    drain(e);
    const told = (c: string) => sent(e, c).flatMap((m) => (m.t === "items" ? [m as { items: ItemsView; event?: ItemEvent }] : []));
    return { e, cat: cat!, mouse: mouse!, ghost: ghost!, other: other!, start, lay, told, spot };
  }

  it("makes one snap at nothing, once a round, and nobody is told who did it", () => {
    const { e, mouse, ghost, other, start, lay, told, spot } = haunted();
    e.message(ghost.id, { t: "prank" }, start + 100);
    expect(e.state.items!.traps).toEqual([]);
    expect(mouse.heldUntil ?? null).toBeNull();
    for (const c of ["c1", "c2", "c3", "c4"]) expect(told(c)).toEqual([{ t: "items", items: { traps: [], poppers: [], held: [] }, event: { kind: "disarmed", id: "t1", pos: spot, at: start + 100 } }]);
    for (const c of ["c1", "c2", "c4"]) expect(JSON.stringify(sent(e, c))).not.toContain(`"${ghost.id}"`);
    lay("t2");
    drain(e);
    const later = start + 100 + PRANK.ghostMs + PRANK.roomMs;
    e.message(ghost.id, { t: "prank" }, later);
    expect(sent(e, "c3").find((m) => m.t === "prank")).toMatchObject({ error: "nothing" });
    expect(e.state.items!.traps).toHaveLength(1);
    // Another one still can.
    e.message(other.id, { t: "prank" }, later + 10);
    expect(e.state.items!.traps).toEqual([]);
  });

  it("the cat hears nothing of it where the dark hides the trap", () => {
    const { e, cat, ghost, start, told, spot } = haunted("evening");
    e.state.lamps!.fuse = { since: start, until: start + LIGHTS.fuseMs };
    cat.pos = [...MAP.waypoints].sort((a, b) => Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) - Math.hypot(a.pos[0] - spot[0], a.pos[2] - spot[2]))[0]!.pos;
    e.advance(start + 100);
    drain(e);
    e.message(ghost.id, { t: "prank" }, start + 200);
    expect(e.state.items!.traps).toEqual([]);
    expect(told("c1")).toEqual([]);
    expect(told("c2")).toHaveLength(1);
  });
});
