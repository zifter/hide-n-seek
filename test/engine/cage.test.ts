// The cage for caught mice (OpenSpec cage-rescue): who goes in, who opens it, who comes out, what it is worth, and what
// nobody is told.
import { describe, expect, it } from "vitest";
import { BODY, CAGE, DISGUISE, NET, ROOM, ROUND, SCORE } from "../../src/shared/constants";
import { CAGE_SEATS, cageExits, mapWithCage, seatAt } from "../../src/shared/cage";
import { cageOn } from "../../src/shared/cage-switch";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import type { Light } from "../../src/shared/lights";
import { FLAT } from "../../src/shared/maps/flat";
import { houseById, houseNamed } from "../../src/shared/maps/house";
import { houseId, HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { survivalPoints } from "../../src/shared/net-check";
import { bodyBlocked, simulate, type Body } from "../../src/shared/physics";
import type { ServerMsg } from "../../src/shared/protocol";
import { isSafe } from "../../src/worker/cage";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { isHeld } from "../../src/worker/items";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const START = T0 + ROUND.hidingMs;
const AWAY: Vec3 = [-9, 20, 0];
const far = (i: number): Vec3 => [i * 5, 20, 0];
type Of<T extends ServerMsg["t"]> = Extract<ServerMsg, { t: T }>;

function seeking(mice = 3, over: { cage?: boolean; light?: Light; watcher?: boolean } = {}) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => over.light ?? ("day" as Light), cage: over.cage ?? true, economy: true, finale: false };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const all = Array.from({ length: mice + 1 }, (_, i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!);
  const [cat, ...m] = all as [Player, ...Player[]];
  e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
  expect(e.start(T0)).toBe(true);
  const watcher = over.watcher ? e.player(join(e, "w", "Watcher", 11, T0 + 10)!)! : null;
  e.advance(START);
  const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], air: false });
  // Far over the house, where nothing is in the way of the net and nobody is near anybody.
  put(cat, AWAY);
  m.forEach((p, i) => put(p, far(i)));
  /** The cat's net comes down on this mouse. */
  const caught = (p: Player, at: number) => {
    const was = [...cat.pos] as Vec3;
    put(cat, [p.pos[0] - 0.6, p.pos[1], p.pos[2]]);
    cat.nextSwingAt = 0;
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, at);
    e.advance(at + NET.windUpMs);
    put(cat, was);
  };
  const toDoor = (p: Player) => put(p, cageExits(e.map)[0]!.pos);
  const open = (p: Player, at: number) => e.message(p.id, { t: "open" }, at);
  const of = <T extends ServerMsg["t"]>(conn: string, t: T) => sent(e, conn).filter((x) => x.t === t) as Of<T>[];
  drain(e);
  return { e, cat, m, put, caught, toDoor, open, of, opts, watcher };
}

describe("into the cage", () => {
  it("a caught mouse goes to a place in the cage, everybody sees it there, and the round goes on", () => {
    const { e, cat, m, caught, of } = seeking();
    caught(m[0]!, START + 5000);
    expect([m[0]!.role, m[1]!.role, e.state.phase]).toEqual(["caged", "hider", "seeking"]);
    expect(m[0]!.pos).toEqual(seatAt(e.map.cage!, 0).pos);
    for (const viewer of [cat, m[1]!]) expect(e.statesFor(viewer).find((s) => s.id === m[0]!.id)?.pos).toEqual(m[0]!.pos);
    expect(of("c2", "catch")).toMatchObject([{ ids: [m[0]!.id], left: 2, caged: [m[0]!.id] }]);
    // The puff is where it was caught, not in the cage.
    expect(of("c2", "catch")[0]!.pos).toEqual(far(0));
    expect(of("c2", "cage").at(-1)!.event!.kind).toBe("in");
    // It sees what a living mouse sees: friends and the cat.
    expect(e.statesFor(m[0]!).map((s) => s.id).sort()).toEqual([cat, m[1]!, m[2]!].map((p) => p.id).sort());
  });

  it("everybody in it has a place of their own, all inside the bars", () => {
    const seats = CAGE_SEATS.map((_, i) => seatAt({ pos: [0, 0, 0], yaw: 0.7 }, i).pos);
    expect(seats).toHaveLength(ROOM.maxPlayers - 1);
    for (const [i, a] of seats.entries()) {
      expect(Math.hypot(a[0], a[2])).toBeLessThan(CAGE.size / 2 - 0.12);
      for (const b of seats.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(0.2);
    }
    const { m, caught, e } = seeking(4);
    caught(m[0]!, START + 1000);
    caught(m[1]!, START + 3000);
    expect(e.state.players.filter((p) => p.role === "caged").map((p) => p.caged!.seat).sort()).toEqual([0, 1]);
  });

  it("it may look around there and do nothing else", () => {
    const { e, m, caught, of } = seeking();
    const [p] = m as [Player];
    caught(p, START + 1000);
    drain(e);
    const seat = [...p.pos] as Vec3;
    e.message(p.id, { t: "move", pos: seat, yaw: 1.3, air: false }, START + 1500);
    expect([p.pos, p.yaw]).toEqual([seat, 1.3]);
    e.message(p.id, { t: "move", pos: [seat[0] + 0.5, 0, seat[2]], yaw: 1, air: false }, START + 1700);
    expect(p.pos).toEqual(seat);
    expect(of("c1", "correct")).toHaveLength(1);
    for (const msg of [{ t: "mask", on: true }, { t: "open" }, { t: "take", piece: "c1" }, { t: "prank" }] as const) e.message(p.id, msg, START + 2000);
    expect([p.mask, p.opening, p.take]).toEqual([null, null, null]);
  });

  it("nor does somebody who joins at the moment of the catch", () => {
    const { e, cat, m, put, of } = seeking();
    put(cat, [m[0]!.pos[0] - 0.6, m[0]!.pos[1], m[0]!.pos[2]]);
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, START + 1000);
    // The join itself lets the net come down first.
    join(e, "late", "Late", 9, START + 1000 + NET.windUpMs);
    expect(m[0]!.role).toBe("caged");
    const rooms = of("late", "room");
    expect(rooms.length).toBeGreaterThan(0);
    for (const r of rooms) expect(r.room.players.map((p) => p.role)).not.toContain("caged");
  });

  it("a watcher learns nothing of it, and the echo and a popper do not show who is in it", () => {
    const { e, cat, m, caught, of, put, watcher } = seeking(3, { watcher: true });
    caught(m[0]!, START + 1000);
    expect(of("w", "cage")).toEqual([]);
    expect(of("w", "room").every((r) => r.room.players.find((p) => p.id === m[0]!.id)!.role === "hider")).toBe(true);
    expect(e.statesFor(watcher!).map((s) => s.id)).toEqual([cat.id]);
    put(cat, [e.map.cage!.pos[0], 0, e.map.cage!.pos[2] - 1]);
    put(m[1]!, [e.map.cage!.pos[0], 0, e.map.cage!.pos[2] - 2]);
    drain(e);
    e.message(cat.id, { t: "echo" }, START + 2000);
    for (let t = START + 2000; t < START + 4000; t += 50) e.advance(t);
    const shown = of("c0", "echoed").flatMap((x) => x.mice.map((y) => y.pos));
    expect(shown).toEqual([m[1]!.pos]);
    expect(e.hidersInPlay()).toHaveLength(2);
  });

  it("no mouse begins a round beside it, and switched off everything is as before", () => {
    expect(cageOn(true, "off") || cageOn(false, "")).toBe(false);
    expect(cageOn(false, "on")).toBe(true);
    const off = seeking(3, { cage: false });
    expect(off.e.map).toBe(MAP);
    off.caught(off.m[0]!, START + 1000);
    expect(off.m[0]!.role).toBe("ghost");
    expect(off.of("c1", "cage")).toEqual([]);
    expect(off.of("c1", "catch")[0]).not.toHaveProperty("caged");
  });
});

describe("the rescue", () => {
  const withOne = (over = {}) => {
    const s = seeking(3, over);
    s.caught(s.m[0]!, START + 1000);
    s.toDoor(s.m[1]!);
    drain(s.e);
    return { ...s, in1: s.m[0]!, friend: s.m[1]!, t: START + 5000 };
  };

  it("a friend who holds on opens it: everybody is free, stands beside it and cannot be caught for a moment", () => {
    const { e, cat, m, in1, friend, t, open, of, caught, put } = withOne();
    caught(m[2]!, t - 2000);
    e.dirty = false;
    open(friend, t);
    e.advance(t + CAGE.openMs - 1);
    expect([in1.role, m[2]!.role]).toEqual(["caged", "caged"]);
    e.advance(t + CAGE.openMs);
    expect([in1.role, m[2]!.role, e.dirty]).toEqual(["hider", "hider", true]);
    expect([in1.caughtAt, in1.caged, friend.rescues, friend.opening]).toEqual([null, null, 1, null]);
    const news = { kind: "opened", at: t + CAGE.openMs, ids: [in1.id, m[2]!.id] };
    expect(of("c1", "cage").at(-1)!.event).toEqual({ ...news, by: friend.id });
    // The cat hears that they are out, not who did it.
    expect(of("c0", "cage").at(-1)!.event).toEqual(news);
    expect(of("c1", "correct").at(-1)!.pos).toEqual(in1.pos);
    expect(in1.pos).not.toEqual(m[2]!.pos);
    expect(of("c1", "mask")).toHaveLength(1);
    // The net goes over it, and a moment later it does not.
    const at = t + CAGE.openMs;
    expect([isSafe(in1, at + CAGE.safeMs - 1), isSafe(in1, at + CAGE.safeMs)]).toEqual([true, false]);
    put(m[2]!, far(2));
    put(friend, far(1));
    caught(in1, at + CAGE.safeMs - 10 - NET.windUpMs);
    expect([in1.role, cat.nextSwingAt]).toEqual(["hider", at + CAGE.safeMs - 10 - NET.windUpMs + NET.missCooldownMs]);
    caught(in1, at + CAGE.safeMs - NET.windUpMs);
    expect(in1.role).toBe("ghost");
  });

  it("the cat hears the door from the start, but not whose paws are on it; mice know", () => {
    const { friend, t, open, of } = withOne();
    open(friend, t);
    expect(of("c0", "cage")).toEqual([{ t: "cage", cage: { opening: { at: t } }, event: { kind: "creak", at: t } }]);
    expect(of("c1", "cage")[0]).toMatchObject({ cage: { opening: { at: t, by: friend.id }, ghostAt: START + 1000 + NET.windUpMs + CAGE.ghostAfterMs }, event: { kind: "creak", by: friend.id } });
  });

  it("a hold that nobody broke off counts, however late the room comes to it", () => {
    const { e, in1, friend, t, open } = withOne();
    open(friend, t);
    e.advance(t + CAGE.openMs + 1500);
    expect([in1.role, in1.safeUntil]).toEqual(["hider", t + CAGE.openMs + CAGE.safeMs]);
  });

  it("nobody but a mouse in play gets an answer to it: it would tell when the cage opens and who does it", () => {
    const { e, cat, friend, in1, t, open, of, watcher } = withOne({ watcher: true });
    open(friend, t);
    drain(e);
    for (const p of [watcher!, cat, in1]) open(p, t + 100);
    for (const conn of ["w", "c0", "c1"]) expect(of(conn, "cage")).toEqual([]);
    const off = seeking(2, { cage: false });
    off.open(off.m[0]!, t);
    expect(off.of("c1", "cage")).toEqual([]);
  });

  it("a net or a trap that held it does not hold it when it is free again", () => {
    const { e, m, friend, t, open, caught } = withOne();
    const p = m[2]!;
    p.netUntil = p.heldUntil = t + 60_000;
    caught(p, t);
    expect([p.role, p.netUntil, p.heldUntil]).toEqual(["caged", null, null]);
    open(friend, t + 1000);
    e.advance(t + 1000 + CAGE.openMs);
    expect([p.role, isHeld(p, t + 1000 + CAGE.openMs)]).toEqual(["hider", false]);
  });

  it("a page that comes back right after is told who is safe, and until when", () => {
    const { e, in1, friend, t, open } = withOne();
    open(friend, t);
    const at = t + CAGE.openMs;
    e.advance(at);
    drain(e);
    join(e, "c1b", "P1", 1, at + 500, { token: in1.token });
    expect(sent(e, "c1b").find((x) => x.t === "cage")).toMatchObject({ cage: { safe: [{ id: in1.id, until: at + CAGE.safeMs }] } });
    drain(e);
    join(e, "c1c", "P1", 1, at + CAGE.safeMs, { token: in1.token });
    expect((sent(e, "c1c").find((x) => x.t === "cage") as Of<"cage">).cage).not.toHaveProperty("safe");
  });

  it("stops when the friend lets go, goes away, is held, turns into an object, is caught or leaves", () => {
    const stops: [string, (s: ReturnType<typeof withOne>, now: number) => void][] = [
      ["lets go", (s, now) => s.e.message(s.friend.id, { t: "letGo" }, now)],
      ["goes away", (s, now) => s.e.message(s.friend.id, { t: "move", pos: [s.friend.pos[0] - 0.3, 0, s.friend.pos[2]], yaw: 0, air: false }, now)],
      ["is held", (s, now) => ((s.friend.heldUntil = now + 3000), s.e.advance(now))],
      ["turns", (s, now) => ((s.friend.mask = { slot: [...propSources(s.e.map).keys()][0]!, seed: 1, tail: 0, turn: 0, since: now }), s.e.advance(now))],
      ["is caught", (s, now) => s.caught(s.friend, now)],
      ["leaves", (s, now) => s.e.disconnect("c2", now)],
    ];
    for (const [name, stop] of stops) {
      const s = withOne();
      s.open(s.friend, s.t);
      expect(s.friend.opening, name).not.toBeNull();
      stop(s, s.t + 1000);
      expect(s.friend.opening, name).toBeNull();
      const last = s.of("c0", "cage").at(-1)!;
      expect([last.cage.opening, last.event?.by], name).toEqual([null, undefined]);
      s.e.advance(s.t + CAGE.openMs + 100);
      expect(s.in1.role, name).toBe("caged");
    }
  });

  it("nobody opens it from afar, in a mask, with cheese, in the air, held, when it is empty, or as the cat", () => {
    const { e, cat, m, friend, in1, t, open, put, toDoor } = withOne();
    const no = (p: Player) => {
      open(p, t);
      expect(p.opening ?? null).toBeNull();
    };
    no(m[2]!);
    toDoor(cat);
    no(cat);
    put(cat, AWAY);
    friend.mask = { slot: [...propSources(e.map).keys()][0]!, seed: 1, tail: 0, turn: 0, since: t };
    no(friend);
    friend.mask = null;
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: friend.id });
    no(friend);
    Object.assign(e.state.cheese[0]!, { state: "home", carrier: null });
    friend.heldUntil = t + 1;
    no(friend);
    friend.heldUntil = null;
    friend.air = true;
    friend.groundAt = t;
    no(friend);
    friend.air = false;
    in1.role = "ghost";
    no(friend);
    in1.role = "caged";
    open(friend, t);
    expect(friend.opening).not.toBeNull();
  });

  it("it keeps its disguises, and the second time it is caught it becomes a ghost", () => {
    const { e, in1, friend, t, open, caught, put } = withOne();
    expect(in1.charges).toBe(DISGUISE.charges);
    open(friend, t);
    e.advance(t + CAGE.openMs);
    put(friend, far(1));
    caught(in1, t + CAGE.openMs + CAGE.safeMs + 1000);
    expect([in1.role, in1.charges]).toEqual(["ghost", 0]);
  });
});

describe("a ghost instead", () => {
  it("only after a while in the cage, and then nobody frees it", () => {
    const { e, m, caught, toDoor, open } = seeking();
    caught(m[0]!, START + 1000);
    const at = m[0]!.caged!.at;
    e.message(m[0]!.id, { t: "toGhost" }, at + CAGE.ghostAfterMs - 1);
    expect(m[0]!.role).toBe("caged");
    toDoor(m[1]!);
    open(m[1]!, at + CAGE.ghostAfterMs - 1);
    e.message(m[0]!.id, { t: "toGhost" }, at + CAGE.ghostAfterMs);
    expect([m[0]!.role, m[0]!.caged, m[1]!.opening]).toEqual(["ghost", null, null]);
    // Its first way out of the cage is not refused.
    e.message(m[0]!.id, { t: "move", pos: [m[0]!.pos[0], m[0]!.pos[1] + 0.4, m[0]!.pos[2]], yaw: 0, air: true }, at + CAGE.ghostAfterMs + 20);
    expect(m[0]!.pos[1]).toBeGreaterThan(0.4);
  });

  it("who leaves the room from the cage is not freed", () => {
    const { e, m, caught } = seeking();
    caught(m[0]!, START + 1000);
    e.disconnect("c1", START + 2000);
    expect(m[0]!.role).toBe("caged");
    e.advance(START + 2000 + ROOM.graceMs);
    expect([m[0]!.role, m[0]!.left]).toEqual(["ghost", true]);
  });
});

describe("the end of the round and the points", () => {
  const line = (e: RoomEngine, p: Player) => e.state.results!.lines.find((l) => l.id === p.id)!;

  it("ends at once when no mouse is free, also with one mouse alone", () => {
    const alone = seeking(1);
    alone.caught(alone.m[0]!, START + 6000);
    expect([alone.e.state.phase, alone.e.state.results!.outcome]).toEqual(["results", "seeker"]);
    const { e, cat, m, caught } = seeking(2);
    caught(m[0]!, START + 1000);
    expect(e.state.phase).toBe("seeking");
    caught(m[1]!, START + 3000);
    expect(e.state.results!.outcome).toBe("seeker");
    expect(line(e, cat).round).toBe(2 * SCORE.perCatch + SCORE.allCaughtBonus);
  });

  it("the cat has won, too, when the only one it caught was freed and then everybody left", () => {
    const { e, cat, m, caught, toDoor, open } = seeking(2);
    caught(m[0]!, START + 1000);
    toDoor(m[1]!);
    open(m[1]!, START + 2000);
    e.advance(START + 2000 + CAGE.openMs);
    expect(m[0]!.role).toBe("hider");
    for (const conn of ["c1", "c2"]) e.disconnect(conn, START + 8000);
    e.advance(START + 8000 + ROOM.graceMs);
    expect(e.state.results!.outcome).toBe("seeker");
    expect(line(e, cat).round).toBeGreaterThanOrEqual(SCORE.perCatch);
  });

  it("at the end of time a free mouse wins for all, and one in the cage counts as caught", () => {
    const { e, cat, m, caught } = seeking(3);
    caught(m[0]!, START + 1000);
    const { seekingMs } = e.state;
    e.advance(START + seekingMs);
    expect(e.state.results!.outcome).toBe("hiders");
    expect(line(e, m[0]!)).toMatchObject({ caughtAt: 1000 + NET.windUpMs, role: "hider", round: 0 });
    expect(line(e, m[1]!).caughtAt).toBeNull();
    expect(line(e, cat).round).toBe(SCORE.perCatch);
    expect(e.players.every((p) => p.role === "none" && !p.caged && !p.wasCaged)).toBe(true);
  });

  it("the cat gets each mouse once, the rescuer two points and two coins for each opening", () => {
    const { e, cat, m, caught, toDoor, open, put } = seeking(3);
    caught(m[0]!, START + 1000);
    caught(m[1]!, START + 3000);
    toDoor(m[2]!);
    open(m[2]!, START + 5000);
    e.advance(START + 5000 + CAGE.openMs);
    put(m[2]!, far(2));
    put(m[1]!, far(1));
    caught(m[0]!, START + 20_000);
    expect(m[0]!.role).toBe("ghost");
    const coins = m[2]!.wallet;
    const { seekingMs } = e.state;
    e.advance(START + seekingMs);
    // Two mice caught, one of them twice.
    expect(line(e, cat).round).toBe(2 * SCORE.perCatch);
    const full = survivalPoints(seekingMs, seekingMs, true);
    expect(line(e, m[2]!)).toMatchObject({ round: full + SCORE.rescue, rescues: 1 });
    expect(m[2]!.wallet - coins).toBe(full + SCORE.rescue + 2);
    expect(line(e, m[1]!)).toMatchObject({ round: full, caughtAt: null });
    expect(line(e, m[0]!).caughtAt).toBe(20_000 + NET.windUpMs);
    expect(line(e, m[1]!)).not.toHaveProperty("rescues");
  });

  it("no bonus for all of them while a freed one is at large", () => {
    const { e, cat, m, caught, toDoor, open, put } = seeking(2);
    caught(m[0]!, START + 1000);
    toDoor(m[1]!);
    open(m[1]!, START + 3000);
    e.advance(START + 3000 + CAGE.openMs);
    put(m[0]!, far(0));
    caught(m[1]!, START + 12_000);
    e.advance(START + e.state.seekingMs);
    expect(line(e, cat).round).toBe(2 * SCORE.perCatch);
  });
});

describe("a restart", () => {
  const conns = ["c0", "c1", "c2", "c3"];
  it("a body saved where the cage stands now goes to the nearest free place, on every map", () => {
    for (const plain of [FLAT, ...HOUSE_VARIANTS.map((v) => houseById(houseId(v))!)]) {
      const opts = { botsEnabled: true, light: () => "day" as Light, economy: true, finale: false };
      const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, plain, null).state, plain, { ...opts, cage: false, netGun: false });
      const [cat, mouse, other] = [0, 1, 2].map((i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
      expect(e.start(T0)).toBe(true);
      e.advance(START);
      const site = mapWithCage(plain, true).cage!;
      for (const [i, p] of [cat, mouse].entries()) Object.assign(p, { pos: [site.pos[0] + i * 0.2, site.pos[1], site.pos[2]], groundY: site.pos[1], air: false });
      const was = [...other.pos];
      e.state.checkpointAt = START + 100;
      const again = RoomEngine.restore(e.serialize(), plain, START + 200, new Set(["c0", "c1", "c2"]), { ...opts, cage: true, netGun: true });
      expect(again.state.phase).toBe("seeking");
      for (const [p, dims] of [[cat, BODY.cat], [mouse, BODY.mouse]] as const) {
        const now = again.player(p.id)!;
        expect(bodyBlocked(again.map.boxes, now.pos, dims), plain.id).toBe(false);
        expect(Math.hypot(...now.pos.map((v, i) => v - site.pos[i]!)), plain.id).toBeLessThan(2);
        expect(sent(again, p.conn!).some((m) => m.t === "correct")).toBe(true);
        // And it can walk from there.
        let body: Body = { pos: now.pos, vy: 0, onGround: true };
        const from = now.pos;
        const ways = [0, 1, 2, 3].map((k) => simulate(body, { vx: Math.sin((k * Math.PI) / 2), vz: Math.cos((k * Math.PI) / 2), jump: false }, 0.4, again.map, dims).pos);
        const way = ways.find((w) => Math.hypot(w[0] - from[0], w[2] - from[2]) > 0.2 && Math.abs(w[1] - from[1]) < 0.01)!;
        expect(way, plain.id).toBeDefined();
        body = { ...body, pos: way };
        again.message(p.id, { t: "move", pos: way, yaw: 0, air: false }, START + 1000);
        expect(again.player(p.id)!.pos, plain.id).toEqual(way);
      }
      expect(again.player(other.id)!.pos).toEqual(was);
    }
  });

  it("keeps who is in the cage and since when; an opening begins again", () => {
    const { e, m, caught, toDoor, open, opts } = seeking();
    caught(m[0]!, START + 1000);
    toDoor(m[1]!);
    open(m[1]!, START + 3000);
    e.state.checkpointAt = START + 3000;
    const back = RoomEngine.restore(e.serialize(), MAP, START + 4000, new Set(conns), opts);
    const [a, b] = [back.player(m[0]!.id)!, back.player(m[1]!.id)!];
    expect([a.role, a.caged, b.opening]).toEqual(["caged", m[0]!.caged, null]);
    expect(sent(back, "c1").filter((x) => x.t === "cage")).toHaveLength(1);
    // Who joins again is told, too.
    drain(back);
    join(back, "c1b", "P1", 1, START + 4100, { token: a.token });
    expect(sent(back, "c1b").find((x) => x.t === "cage")).toMatchObject({ cage: { ghostAt: a.caged!.at + CAGE.ghostAfterMs } });
    expect(sent(back, "c1b").find((x) => x.t === "correct")).toMatchObject({ pos: a.pos });
    // Switched off since: a ghost.
    const off = RoomEngine.restore(e.serialize(), MAP, START + 4000, new Set(conns), { ...opts, cage: false });
    expect(off.player(m[0]!.id)!.role).toBe("ghost");
  });
});
