// The mode Infection (OpenSpec infection-mode): a caught mouse turns into a cat, the last mouse wins; several cats in one
// round, and what each of them may do and know.
import { describe, expect, it } from "vitest";
import { BODY, CHEESE, ECHO, ECONOMY, FINALE, INFECTION, LIGHTS, MOVE, NET, ROOM, ROUND, SCORE } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { infectionOn } from "../../src/shared/infection-switch";
import { roomAt, type Light } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { wayOut } from "../../src/shared/nav";
import { bodyBlocked } from "../../src/shared/physics";
import { parseClientMsg, parseSolo, type ServerMsg } from "../../src/shared/protocol";
import { BotDriver } from "../../src/worker/bots/driver";
import { RoomEngine, type EngineOptions, type Player } from "../../src/worker/engine";
import { catPlace, newInfection } from "../../src/worker/infection";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const START = T0 + ROUND.hidingMs;
const AWAY: Vec3 = [-9, 20, 0];
const far = (i: number): Vec3 => [i * 5, 20, 0];
const ends = (at: number) => at + NET.windUpMs;
type Of<T extends ServerMsg["t"]> = Extract<ServerMsg, { t: T }>;

function room(people: number, over: Partial<EngineOptions> = {}) {
  let n = 0;
  const opts: EngineOptions = { botsEnabled: true, random: () => `tok${++n}`, light: () => "day" as Light, infection: true, economy: true, ...over };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const all = Array.from({ length: people }, (_, i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!);
  const of = <T extends ServerMsg["t"]>(conn: string, t: T) => sent(e, conn).filter((x) => x.t === t) as Of<T>[];
  return { e, all, of, opts };
}

/** One cat and `mice` mice, all people, at the beginning of the seeking. */
function seeking(mice = 5, { watcher: watched, ...over }: Partial<EngineOptions> & { watcher?: boolean } = {}) {
  const r = room(mice + 1, over);
  const { e } = r;
  const [cat, ...m] = r.all as [Player, ...Player[]];
  e.message(cat.id, { t: "settings", seekerMode: "host", mode: "infection" }, T0);
  expect(e.start(T0)).toBe(true);
  const watcher = watched ? e.player(join(e, "w", "Watcher", 11, T0 + 10)!)! : null;
  e.advance(START);
  const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], air: false });
  // Far over the house, where nothing is in the way of the net and nobody is near anybody.
  put(cat, AWAY);
  m.forEach((p, i) => put(p, far(i)));
  /** The net of `by` comes down on these mice; the result stays where it was made. */
  const caught = (by: Player, mouse: Player | Player[], at: number) => {
    const mice = [mouse].flat();
    const was = [...by.pos] as Vec3;
    for (const x of mice) put(x, mice[0]!.pos);
    put(by, [mice[0]!.pos[0] - 0.6, mice[0]!.pos[1], mice[0]!.pos[2]]);
    by.nextSwingAt = 0;
    e.message(by.id, { t: "swing", yaw: Math.PI / 2 }, at);
    e.advance(ends(at));
    put(by, was);
    for (const x of mice) if (x.role === "seeker") put(x, [x.pos[0], 30, 0]);
  };
  const line = (p: Player) => e.state.results!.lines.find((l) => l.id === p.id)!;
  drain(e);
  return { ...r, cat, m, put, caught, watcher, line };
}

describe("choosing the mode", () => {
  it("is there while the switch is on, and one word turns it on or off for a development server", () => {
    expect([infectionOn(false, ""), infectionOn(false, "on"), infectionOn(true, ""), infectionOn(true, "off")]).toEqual([false, true, true, false]);
    const { e, all, of } = room(6, { infection: false });
    e.message(all[0]!.id, { t: "settings", mode: "infection" }, T0);
    expect(e.state.settings).not.toHaveProperty("mode");
    expect(of("c0", "error").at(-1)!.code).toBe("not_allowed");
  });

  it("needs five players, bots count; with fewer nobody can choose it", () => {
    const { e, all, of } = room(3);
    const choose = (at: number, more = {}) => e.message(all[0]!.id, { t: "settings", mode: "infection", ...more }, at);
    choose(T0);
    expect(e.view().settings.mode).toBeUndefined();
    expect(of("c0", "error")).toHaveLength(1);
    choose(T0 + 5000, { bots: 2 });
    expect(e.view().settings.mode).toBe("infection");
    expect(e.expected(T0 + 5000)).toBe(INFECTION.minPlayers);
    // Only the host.
    e.message(all[1]!.id, { t: "settings", mode: "hide" }, T0 + 9000);
    expect(e.view().settings.mode).toBe("infection");
    e.message(all[0]!.id, { t: "settings", mode: "hide" }, T0 + 9000);
    expect(e.view().settings).not.toHaveProperty("mode");
  });

  it("if somebody has left before the start, that round is hide and seek, and everybody is told", () => {
    const { e, all, of } = room(5);
    e.message(all[0]!.id, { t: "settings", mode: "infection" }, T0);
    e.disconnect("c4", T0 + 100);
    drain(e);
    e.start(T0 + 200);
    expect([e.state.infection, e.view().mode, e.view().settings.mode]).toEqual([null, undefined, "infection"]);
    expect(of("c1", "notice").at(-1)).toMatchObject({ code: "infectionFew", params: { n: INFECTION.minPlayers } });
    expect(e.map.cage).toBeDefined();
  });

  it("goes with the solo settings", () => {
    expect(parseSolo({ role: "mouse", bots: 5, mode: "infection" })).toMatchObject({ mode: "infection" });
    expect(parseSolo({ role: "mouse", bots: 5, mode: "x" })).not.toHaveProperty("mode");
    expect(parseClientMsg(JSON.stringify({ t: "settings", mode: "infection" }))).toEqual({ t: "settings", mode: "infection" });
    expect(parseClientMsg(JSON.stringify({ t: "settings", mode: 1 }))).toEqual({ t: "settings" });
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "easy", mode: "infection" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, infection: true });
    join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
    expect([e.state.phase, e.view().mode]).toEqual(["hiding", "infection"]);
    // The server does not take it with too few bots, whatever a page sends.
    e.endRound("hiders", T0 + 1000);
    e.message(e.state.hostId!, { t: "soloNext", solo: { role: "mouse", bots: 3, difficulty: "easy", mode: "infection" } }, T0 + 4000);
    expect([e.state.phase, e.view().mode, e.state.settings.mode]).toEqual(["hiding", undefined, undefined]);
  });

  it("nothing of a round is left in the lobby", () => {
    const { e, m } = seeking();
    e.endRound("aborted", START + 1000);
    e.state.infection = newInfection();
    e.message(e.state.hostId!, { t: "toLobby" }, START + 10_000);
    expect([e.state.phase, e.view().mode, e.state.infection]).toEqual(["lobby", undefined, null]);
    expect(m).toHaveLength(5);
  });
});

describe("a caught mouse", () => {
  it("is a cat from then on, where it was caught, and everybody knows it; the round goes on", () => {
    const { e, cat, m, caught, of, put } = seeking();
    const [a, b] = m as [Player, Player];
    const floor = [...e.map.catSpawn.pos] as Vec3;
    put(a, floor);
    caught(cat, a, START + 5000);
    expect([a.role, a.turnedAt, e.state.phase]).toEqual(["seeker", ends(START + 5000), "seeking"]);
    expect(of("c2", "catch")).toMatchObject([{ ids: [a.id], by: cat.id, left: 4, turned: true, pos: floor }]);
    expect(of("c1", "correct").at(-1)!.pos).toEqual(floor);
    const seen = of("c2", "room").at(-1)!.room;
    expect(seen.mode).toBe("infection");
    expect(seen.players.find((p) => p.id === a.id)).toMatchObject({ role: "seeker", turned: a.turnedAt });
    // It has no disguise any more, and no ghost and no cage is there for it.
    expect([a.mask, a.charges, e.map.cage, e.state.pranks]).toEqual([null, 0, undefined, null]);
    expect(e.statesFor(b).map((s) => s.id)).toContain(a.id);
    expect(e.statesFor(a).map((s) => s.id).sort()).toEqual([cat, ...m.slice(1)].map((p) => p.id).sort());
  });

  it("can only look around for a moment, then it runs and catches", () => {
    const { e, cat, m, caught, put } = seeking();
    const [a, b] = m as [Player, Player];
    caught(cat, a, START + 1000);
    const at = a.turnedAt!;
    const from = [...e.map.catSpawn.pos] as Vec3;
    put(a, from);
    // The way it looks there is free.
    const { yaw } = e.map.catSpawn;
    const to = (by: number): Vec3 => [from[0] + Math.sin(yaw) * by, from[1], from[2] + Math.cos(yaw) * by];
    const walk = (now: number, by: number) => e.message(a.id, { t: "move", pos: to(by), yaw: 1, air: false }, now);
    walk(at + INFECTION.turnMs - 100, 0.3);
    expect([a.pos, a.yaw === 1]).toEqual([from, false]);
    walk(at + INFECTION.turnMs - 100, 0);
    expect(a.yaw).toBe(1);
    put(b, [a.pos[0] + 0.6, a.pos[1], a.pos[2]]);
    e.message(a.id, { t: "swing", yaw: Math.PI / 2 }, at + INFECTION.turnMs - 10);
    expect(a.swing).toBeNull();
    // The time it was held earns no way.
    walk(at + INFECTION.turnMs + 100, (MOVE.catSpeed * INFECTION.newCatSpeed * 500) / 1000 + MOVE.tolerance);
    expect(a.pos).toEqual(from);
    walk(at + INFECTION.turnMs + 200, 0.2);
    expect(a.pos).toEqual(to(0.2));
    e.message(a.id, { t: "swing", yaw: Math.PI / 2 }, at + INFECTION.turnMs + 300);
    e.advance(ends(at + INFECTION.turnMs + 300));
    expect([b.role, a.catches, cat.catches]).toEqual(["seeker", 1, 1]);
    expect(e.state.infection!.turned.map((t) => [t.id, t.by])).toEqual([[a.id, cat.id], [b.id, a.id]]);
  });

  it("drops its cheese, and one caught in a jump comes down first", () => {
    const { e, cat, m, caught, put } = seeking();
    const a = m[0]!;
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: a.id });
    caught(cat, a, START + 1000);
    expect([e.state.cheese[0]!.state, e.state.cheese[0]!.carrier, cat.recovered]).toEqual(["dropped", null, 1]);
    const b = m[1]!;
    const floor = e.map.catSpawn.pos;
    put(b, [floor[0], 0.5, floor[2]]);
    b.air = true;
    put(cat, [floor[0] - 0.6, 0, floor[2]]);
    cat.nextSwingAt = 0;
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, START + 3000);
    e.advance(ends(START + 3000));
    expect([b.role, b.air]).toEqual(["seeker", false]);
    expect(b.pos[1]).toBeLessThan(0.2);
  });

  it("stands where a cat fits and finds a way from, from every hiding spot of every house", () => {
    for (const v of HOUSE_VARIANTS) {
      const map = houseNamed(`house:${v.id}`);
      for (const s of map.hidingSpots) {
        const p = catPlace(map, s.pos);
        const where = `${v.id} ${s.id}`;
        expect(bodyBlocked(map.boxes, p, BODY.cat), where).toBe(false);
        expect(wayOut(map, p, "cat"), where).not.toBeNull();
        expect(Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]), where).toBeLessThan(4);
        expect(roomAt(map, p), where).toBe(roomAt(map, s.pos));
      }
    }
  });

  it("comes down in the same room when it was caught high up", () => {
    const places: [string, Vec3, string][] = [
      ["chimney", [7.81, 1.53, 1.18], "living"],
      ["garden-flat", [13.81, 1.53, 4.6], "kitchen"],
      ["cellar", [14.19, 1.53, 4.93], "pantry"],
      ["big-cellar", [9.73, 4.45, 12.55], "stairs"],
      ["attic-nursery", [0.3, 5.08, 2.55], "bedroom"],
      ["gallery", [10.05, 0, 14.3], "stairs"],
      ["balcony", [6.55, 4.41, 9.05], "library"],
    ];
    for (const [house, pos, room] of places) {
      const map = houseNamed(`house:${house}`);
      const p = catPlace(map, pos);
      expect([house, roomAt(map, pos), roomAt(map, p)]).toEqual([house, room, room]);
      expect(p[1], house).toBeLessThan(pos[1] + 0.2);
      expect(bodyBlocked(map.boxes, p, BODY.cat), house).toBe(false);
      expect(wayOut(map, p, "cat"), house).not.toBeNull();
      expect(Math.hypot(p[0] - pos[0], p[2] - pos[2]), house).toBeLessThan(4);
    }
  });

  it("does not come through a wall it is close to", () => {
    const map = houseNamed("house:chimney");
    const shelf: Vec3 = [3.02, 2.88, 6.24];
    expect([bodyBlocked(map.boxes, shelf, BODY.mouse), bodyBlocked(map.boxes, shelf, BODY.cat), roomAt(map, shelf)]).toEqual([false, true, "library"]);
    const p = catPlace(map, shelf);
    expect(roomAt(map, p)).toBe("library");
    expect(bodyBlocked(map.boxes, p, BODY.cat)).toBe(false);
    expect(wayOut(map, p, "cat")).not.toBeNull();
  });
});

describe("several cats", () => {
  it("only the first has the echo and the items, and what they show", () => {
    const { e, cat, m, caught, of, put } = seeking();
    const [a, b] = m as [Player, Player];
    cat.items = [{ item: "popper", paid: 5 }];
    a.items = [{ item: "popper", paid: 5 }];
    caught(cat, a, START + 1000);
    const t = a.turnedAt! + INFECTION.turnMs + 100;
    put(cat, [0, 20, 5]);
    put(a, [0, 20, 5]);
    put(b, [0, 20, 6]);
    // The others are out of reach of the wave.
    m.slice(2).forEach((x, i) => put(x, [30 + i * 5, 20, 0]));
    drain(e);
    e.message(a.id, { t: "echo" }, t);
    e.message(a.id, { t: "use", item: "popper", yaw: 0, pitch: 0 }, t);
    expect(of("c0", "echo")).toEqual([]);
    expect(of("c1", "items").at(-1)!.error).toBe("not_allowed");
    e.message(cat.id, { t: "echo" }, t);
    e.message(cat.id, { t: "use", item: "popper", yaw: 0, pitch: 0 }, t);
    e.state.items!.poppers[0]!.to = [...b.pos] as Vec3;
    for (let now = t; now < t + ECHO.waveMs + 1000; now += 50) e.advance(now);
    expect(of("c0", "echoed").flatMap((x) => x.mice)).toHaveLength(1);
    expect(of("c1", "echoed")).toEqual([]);
    expect(of("c1", "echo")).toEqual([{ t: "echo", wave: expect.anything() }]);
    const pops = (conn: string) => of(conn, "items").map((x) => x.event).filter((x) => x?.kind === "popped");
    expect(pops("c0")).toMatchObject([{ ids: [b.id] }]);
    expect(pops("c1")).toHaveLength(1);
    expect(pops("c1")[0]).not.toHaveProperty("ids");
    expect(e.state.echo!.readyAt).toBe(t + ECHO.cooldownMs);
  });

  it("each sees in the dark by its own lantern, and the cheese with it; cats see each other", () => {
    const { e, cat, m, caught, of, put } = seeking(5, { light: () => "evening" });
    const [a, b, c] = m as [Player, Player, Player];
    caught(cat, a, START + 1000);
    const t = START + 6000;
    const cord = e.map.cords[0]!;
    e.state.lamps!.dark = [];
    // The whole house is out.
    e.state.lamps!.fuse = { until: t + 10_000 } as never;
    put(cat, [0, 20, 0]);
    put(a, [LIGHTS.lantern * 3, 20, 0]);
    put(b, [1, 20, 0]);
    put(c, [LIGHTS.lantern * 3 - 1, 20, 0]);
    for (const p of m.slice(3)) put(p, [0, 20, 40]);
    const piece = e.state.cheese[0]!;
    Object.assign(piece, { state: "carried", carrier: c.id });
    drain(e);
    e.advance(t);
    expect(cord).toBeDefined();
    expect(e.statesFor(cat).map((s) => s.id).sort()).toEqual([a.id, b.id].sort());
    expect(e.statesFor(a).map((s) => s.id).sort()).toEqual([cat.id, c.id].sort());
    expect(e.cheeseFor(cat).pieces.some((x) => x.by === c.id)).toBe(false);
    expect(e.cheeseFor(a).pieces.some((x) => x.by === c.id)).toBe(true);
    // At the edge a mouse stays in the sight of the cat that had it, not of another one.
    put(b, [LIGHTS.lantern + LIGHTS.lanternEdge / 2, 20, 0]);
    put(a, [LIGHTS.lantern + LIGHTS.lanternEdge / 2, 20, LIGHTS.lantern + LIGHTS.lanternEdge / 2]);
    e.advance(t + 50);
    expect(e.statesFor(cat).map((s) => s.id)).toContain(b.id);
    expect(e.statesFor(a).map((s) => s.id)).not.toContain(b.id);
    // Told of the cheese once, not with every tick.
    drain(e);
    e.advance(t + 100);
    expect([...of("c0", "cheese"), ...of("c1", "cheese")]).toEqual([]);
  });

  it("a new cat knows no more of the cheese in the dark than any other", () => {
    const { e, cat, m, put, of } = seeking(5, { light: () => "evening" });
    const a = m[0]!;
    e.state.lamps!.fuse = { until: START + 60_000 } as never;
    put(a, [0, 20, 0]);
    put(cat, [-0.6, 20, 0]);
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, START + 1000);
    e.advance(ends(START + 1000));
    expect(a.role).toBe("seeker");
    expect(of("c1", "cheese").at(-1)!.cheese.pieces).toEqual([]);
  });

  it("a cat far away in the dark is not told that a caught mouse had cheese", () => {
    const { e, cat, m, caught, put, of } = seeking(5, { light: () => "evening" });
    const [a, b] = m as [Player, Player];
    caught(cat, a, START + 1000);
    e.state.lamps!.fuse = { until: START + 60_000 } as never;
    put(a, [0, 20, 60]);
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: b.id });
    e.advance(START + 5000);
    drain(e);
    caught(cat, b, START + 6000);
    expect(of("c1", "catch")).toMatchObject([{ ids: [b.id], turned: true }]);
    expect(of("c1", "catch")[0]).not.toHaveProperty("cheese");
    for (const conn of ["c0", "c2", "c3"]) expect(of(conn, "catch")).toMatchObject([{ ids: [b.id], cheese: true, turned: true }]);
    expect(cat.recovered).toBe(1);
  });

  it("two nets on one mouse: the first one has it", () => {
    const { e, cat, m, caught, put } = seeking();
    const [a, b] = m as [Player, Player];
    caught(cat, a, START + 1000);
    const t = START + 8000;
    put(cat, [b.pos[0] - 0.6, 20, 0]);
    put(a, [b.pos[0] + 0.6, 20, 0]);
    e.message(a.id, { t: "swing", yaw: -Math.PI / 2 }, t);
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, t + 20);
    e.advance(t + 1000);
    expect([a.catches, cat.catches, e.state.infection!.turned.length]).toEqual([1, 1, 2]);
  });

  it("the hiding places count every cat that comes by", () => {
    const { e, cat, m, caught, put, of } = seeking(5, { hiding: true });
    const [a, b] = m as [Player, Player];
    caught(cat, a, START + 1000);
    const { pos } = e.map.catSpawn;
    put(b, [pos[0], 0, pos[2]]);
    let t = START + 5000;
    const wait = (ms: number) => {
      for (const to = t + ms; t < to; t += 50) e.advance(t);
    };
    wait(3000);
    put(a, [pos[0] + 1.2, 0, pos[2]]);
    wait(500);
    put(a, [0, 30, 0]);
    wait(500);
    e.advance(e.state.deadline!);
    const story = of("c0", "hiding").at(-1)!.story;
    expect(story.mice.find((x) => x.id === b.id)!.near!.d).toBeCloseTo(1.2);
  });

  it("a new cat that only waited beside a hidden mouse and went away has passed it", () => {
    const { e, cat, m, caught, put, of } = seeking(5, { hiding: true });
    const [a, b] = m as [Player, Player];
    const { pos } = e.map.catSpawn;
    put(b, [pos[0], 0, pos[2]]);
    let t = START;
    const wait = (ms: number) => {
      for (const to = t + ms; t < to; t += 50) e.advance(t);
    };
    wait(3000);
    caught(cat, a, t);
    put(a, [pos[0] + 1.2, 0, pos[2]]);
    t = a.turnedAt! + 50;
    wait(1000);
    put(a, [0, 30, 0]);
    wait(500);
    e.advance(e.state.deadline!);
    expect(of("c0", "hiding").at(-1)!.story.mice.find((x) => x.id === b.id)!.near!.d).toBeCloseTo(1.2);
  });

  it("no net gun in the shop, and one bought before is paid back", () => {
    const { e, m, all } = seeking(5);
    e.advance(e.state.deadline!);
    expect(e.state.phase).toBe("results");
    const cat = all[0]!;
    cat.wallet = 15;
    drain(e);
    e.message(cat.id, { t: "buy", item: "netgun" }, e.state.endedAt! + 100);
    expect(cat.reserved).toEqual([]);
    e.message(cat.id, { t: "settings", mode: "hide" }, e.state.endedAt! + 5000);
    e.message(cat.id, { t: "buy", item: "netgun" }, e.state.endedAt! + 5100);
    expect(cat.reserved).toHaveLength(1);
    e.message(cat.id, { t: "settings", mode: "infection" }, e.state.endedAt! + 9000);
    e.start(e.state.endedAt! + 9100);
    expect([cat.role, cat.items, cat.wallet]).toEqual(["seeker", [], 15]);
    expect(m).toHaveLength(5);
  });
});

describe("the end", () => {
  const allBut = (s: ReturnType<typeof seeking>, n: number, at = START + 1000) => {
    for (const [i, p] of s.m.slice(n).entries()) s.caught(s.cat, p, at + i * 2000);
    return at + (s.m.length - n - 1) * 2000 + NET.windUpMs;
  };

  it("the last mouse has won, and is hunted for 20 s in a finale of its own", () => {
    const s = seeking();
    const { e, m, of } = s;
    allBut(s, 2);
    expect([e.view().last, e.finaleAt]).toEqual([undefined, START + e.state.seekingMs - FINALE.ms]);
    s.caught(s.cat, m[1]!, START + 20_000);
    const at = ends(START + 20_000);
    expect([e.view().last, e.state.deadline, e.finaleAt]).toEqual([m[0]!.id, at + INFECTION.huntMs, at]);
    expect(of("c1", "room").at(-1)!.room).toMatchObject({ last: m[0]!.id, deadline: at + INFECTION.huntMs });
    e.advance(at + INFECTION.huntMs);
    expect(e.state.results).toMatchObject({ outcome: "last", mode: "infection" });
    expect(s.line(m[0]!)).toMatchObject({ won: true, caughtAt: null, round: SCORE.survivalSixths + SCORE.survivalBonus + INFECTION.huntBonus });
    expect(e.view()).not.toHaveProperty("mode");
  });

  it("caught in the hunt it has still won, without the extra points", () => {
    const s = seeking();
    const { e, m, cat } = s;
    const at = allBut(s, 1);
    s.caught(cat, m[0]!, at + 5000);
    expect(e.state.results!.outcome).toBe("last");
    expect(s.line(m[0]!)).toMatchObject({ won: true, round: SCORE.survivalSixths + SCORE.survivalBonus, turned: { by: cat.id, n: 5 } });
    expect(s.line(cat)).toMatchObject({ role: "seeker", catches: 5, round: 5 * SCORE.perCatch });
    expect(s.line(m[4]!)).not.toHaveProperty("won");
  });

  it("the hunt ends with the time of the round", () => {
    const s = seeking();
    const end = s.e.state.deadline!;
    allBut(s, 1, end - 15_000);
    expect(s.e.state.deadline).toBe(end);
    s.e.advance(end);
    expect(s.line(s.m[0]!).round).toBe(SCORE.survivalSixths + SCORE.survivalBonus + INFECTION.huntBonus);
  });

  it("when the time is up, everybody who is still a mouse has won", () => {
    const s = seeking();
    allBut(s, 3);
    s.e.advance(s.e.state.deadline!);
    expect(s.e.state.results!.outcome).toBe("hiders");
    expect(s.m.map((p) => !!s.line(p).won)).toEqual([true, true, true, false, false]);
    expect(s.line(s.m[0]!).round).toBe(SCORE.survivalSixths + SCORE.survivalBonus);
  });

  it("one net over all that were left: those mice have won", () => {
    const s = seeking();
    allBut(s, 2);
    s.caught(s.cat, [s.m[0]!, s.m[1]!], START + 30_000);
    expect(s.e.state.results!.outcome).toBe("last");
    expect(s.m.map((p) => !!s.line(p).won)).toEqual([true, true, false, false, false]);
  });

  it("two nets in the same moment: only the mice under the last one have won", () => {
    const s = seeking();
    const { e, cat, m, put } = s;
    const [a, b, c, d, f] = m as [Player, Player, Player, Player, Player];
    s.caught(cat, a, START + 1000);
    s.caught(cat, f, START + 3000);
    const t = START + 10_000;
    put(d, c.pos);
    put(cat, [b.pos[0] - 0.6, 20, 0]);
    put(a, [c.pos[0] - 0.6, 20, 0]);
    for (const x of [cat, a]) e.message(x.id, { t: "swing", yaw: Math.PI / 2 }, t);
    e.advance(ends(t));
    expect(e.state.results!.outcome).toBe("last");
    expect([b, c, d].map((p) => p.caughtAt)).toEqual([b.caughtAt, b.caughtAt, b.caughtAt]);
    expect(m.filter((p) => s.line(p).won)).toEqual([c, d]);
  });

  it("the third piece of cheese does not end the round; cheese and catches go together", () => {
    const s = seeking();
    const { e, m, cat } = s;
    const hole = e.map.mouseHoles[0]!.pos;
    e.state.cheese.forEach((c, i) => {
      s.put(m[0]!, hole);
      Object.assign(c, { state: "carried", carrier: m[0]!.id });
      e.message(m[0]!.id, { t: "move", pos: [...hole], yaw: 0, air: false }, START + 1000 + i * 100);
    });
    expect([e.state.cheese.filter((c) => c.state === "delivered").length, e.state.phase]).toEqual([CHEESE.pieces, "seeking"]);
    s.put(m[0]!, far(0));
    const sixth = e.state.seekingMs / 6;
    s.caught(cat, m[0]!, START + sixth);
    s.caught(m[0]!, m[1]!, START + sixth + 10_000);
    e.advance(e.state.deadline!);
    const [a, b] = [s.line(m[0]!), s.line(m[1]!)];
    expect(a).toMatchObject({ role: "hider", cheese: 3, catches: 1, round: 1 + 3 * SCORE.courier + SCORE.perCatch, turned: { by: cat.id, n: 1 } });
    expect(b).toMatchObject({ round: 1 + 3 * SCORE.cheeseTeam, turned: { by: m[0]!.id, n: 2 } });
    expect(m[0]!.wallet).toBe(Math.min(ECONOMY.walletCap, a.round + ECONOMY.participation));
    expect(s.line(cat).round).toBe(SCORE.perCatch);
  });
});

describe("who comes and goes", () => {
  it("the first cat leaves: the others hunt on; without any other cat the round is over", () => {
    const s = seeking();
    const { e, cat, m } = s;
    s.caught(cat, m[0]!, START + 1000);
    e.disconnect("c0", START + 2000);
    e.advance(START + 2000 + ROOM.graceMs);
    expect([e.state.phase, cat.left, e.cats().map((p) => p.id)]).toEqual(["seeking", true, [m[0]!.id]]);
    // Nobody gets its echo.
    e.message(m[0]!.id, { t: "echo" }, START + 40_000);
    expect(e.state.echo!.wave).toBeNull();
    s.caught(m[0]!, m[1]!, START + 41_000);
    expect(m[1]!.role).toBe("seeker");
    for (const conn of ["c1", "c2"]) e.disconnect(conn, START + 45_000);
    e.advance(START + 45_000 + ROOM.graceMs);
    expect(e.state.results!.outcome).toBe("aborted");
    // They keep what they had.
    expect(s.line(m[0]!)).toMatchObject({ forfeited: false, catches: 1 });
    expect(s.line(m[0]!).round).toBeGreaterThanOrEqual(SCORE.perCatch);
    expect(s.line(cat).round).toBe(0);
  });

  it("a mouse that leaves can make another one the last", () => {
    const s = seeking();
    const { e, cat, m } = s;
    for (const [i, p] of m.slice(2).entries()) s.caught(cat, p, START + 1000 + i * 2000);
    e.disconnect("c1", START + 10_000);
    e.advance(START + 10_000 + ROOM.graceMs);
    expect(e.view().last).toBe(m[1]!.id);
    e.disconnect("c2", START + 41_000);
    e.advance(START + 41_000 + ROOM.graceMs);
    expect(e.state.results!.outcome).toBe("last");
    expect(s.line(m[1]!).won).toBe(true);
  });

  it("the last mouse leaves: nobody has won", () => {
    const s = seeking();
    const { e, cat, m } = s;
    for (const [i, p] of m.slice(1).entries()) s.caught(cat, p, START + 1000 + i * 2000);
    e.state.deadline! += 60_000;
    e.disconnect("c1", START + 10_000);
    e.advance(START + 10_000 + ROOM.graceMs);
    expect(e.state.results!.outcome).toBe("last");
    expect(e.state.results!.lines.some((l) => l.won)).toBe(false);
  });

  it("mice that leave while they hide: the last one is hunted from the beginning of the seeking", () => {
    const { e, all } = room(5);
    e.message(all[0]!.id, { t: "settings", seekerMode: "host", mode: "infection" }, T0);
    // The round begins later than they leave the room, so that their time is over while the cat waits.
    e.start(T0 + 100);
    for (const p of all.slice(1, 4)) {
      p.conn = null;
      p.graceUntil = T0 + 1000;
    }
    e.advance(T0 + 2000);
    expect([e.state.phase, e.view().last]).toEqual(["hiding", undefined]);
    e.advance(T0 + 100 + ROUND.hidingMs);
    expect([e.view().last, e.state.deadline]).toEqual([all[4]!.id, T0 + 100 + ROUND.hidingMs + INFECTION.huntMs]);
  });

  it("a new cat comes back to its body and to the rest of its wait, also after a restart", () => {
    const s = seeking();
    const { e, cat, m, opts } = s;
    const a = m[0]!;
    s.caught(cat, a, START + 1000);
    e.state.checkpointAt = START + 1500;
    const conns = new Set(e.players.map((p) => p.conn!));
    const back = RoomEngine.restore(e.serialize(), MAP, START + 2000, conns, opts);
    const it2 = back.player(a.id)!;
    expect([it2.role, it2.turnedAt, it2.heldUntil, back.map.cage, back.state.pranks]).toEqual(["seeker", a.turnedAt, a.turnedAt! + INFECTION.turnMs, undefined, null]);
    drain(back);
    join(back, "c1b", "P1", 1, START + 2500, { token: a.token });
    const welcome = sent(back, "c1b").find((x) => x.t === "welcome") as Of<"welcome">;
    expect(welcome.room.players.find((p) => p.id === a.id)).toMatchObject({ role: "seeker", turned: a.turnedAt });
    expect(sent(back, "c1b").some((x) => x.t === "echo")).toBe(false);
    // Neither does it get out of the wait when the shop is switched off meanwhile.
    const noShop = RoomEngine.restore(e.serialize(), MAP, START + 2000, conns, { ...opts, economy: false });
    expect(noShop.player(a.id)!.heldUntil).toBe(a.turnedAt! + INFECTION.turnMs);
    // Switched off since: such a round cannot go on.
    const off = RoomEngine.restore(e.serialize(), MAP, START + 2000, conns, { ...opts, infection: false });
    expect([off.state.phase, off.state.results!.outcome]).toEqual(["results", "cold"]);
  });

  it("a watcher sees the cats, and nothing of the mice", () => {
    const s = seeking(5, { watcher: true });
    s.caught(s.cat, s.m[0]!, START + 1000);
    expect(s.e.statesFor(s.watcher!).map((x) => x.id).sort()).toEqual([s.cat.id, s.m[0]!.id].sort());
    expect(s.of("w", "catch")).toEqual([]);
    expect(s.e.view(true).players.find((p) => p.id === s.m[0]!.id)!.role).toBe("seeker");
  });
});

describe("bots", () => {
  it("play whole rounds of it: those that turn hunt too, and every round has a winner", () => {
    let byNew = 0;
    for (let r = 0; r < 4; r++) {
      let n = 0;
      const e = new RoomEngine(RoomEngine.create(`R${r}`, "ticket", T0, MAP, { role: "mouse", bots: 7, difficulty: "hard", mode: "infection" }).state, MAP, { botsEnabled: true, random: () => `tok${r}-${++n}`, light: () => (r % 2 ? "evening" : "day"), infection: true });
      join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
      const d = new BotDriver();
      for (let now = T0; now < T0 + 400_000 && e.inRound(); now += 50) {
        e.advance(now);
        d.tick(e, now);
        e.out = [];
      }
      const { outcome, lines } = e.state.results!;
      expect(["last", "hiders"]).toContain(outcome);
      expect(lines.some((l) => l.won)).toBe(true);
      const turned = lines.filter((l) => l.turned);
      expect(turned.map((l) => l.turned!.n).sort((a, b) => a - b)).toEqual(turned.map((_, i) => i + 1));
      expect(lines.reduce((sum, l) => sum + l.catches!, 0)).toBe(turned.length);
      byNew += lines.filter((l) => l.role === "hider").reduce((sum, l) => sum + l.catches!, 0);
    }
    expect(byNew).toBeGreaterThan(0);
  }, 60_000);
});
