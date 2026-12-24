import { describe, expect, it } from "vitest";
import { CHEESE, DISGUISE, MOVE, NET, ROOM, ROUND, SCORE } from "../../src/shared/constants";
import { piecesAt } from "../../src/shared/cheese";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import type { ServerMsg } from "../../src/shared/protocol";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, newRoom, sent, T0 } from "./helpers";

const SEEK = T0 + ROUND.hidingMs;
/** Next to the piece on the armchair, and on the floor in front of the west hole. */
const BY_ARMCHAIR: Vec3 = [6.3, 0.45, 3.4];
const HOLE = FLAT.mouseHoles[0]!.pos;
const AT_HOLE: Vec3 = [HOLE[0] + 0.3, 0, HOLE[2]];
const FAR: Vec3 = [11, 0, 8];

/** Seeking with one cat and `mice` mice, all human, and pieces on the armchair, the table and the counter. */
function round(mice = 2): { e: RoomEngine; cat: Player; m: Player[]; now: number } {
  const e = newRoom();
  for (let i = 0; i <= mice; i++) join(e, `c${i}`, `P${i}`, i, T0, i === 0 ? { ticket: "ticket" } : {});
  expect(e.startRound(T0)).toBe(true);
  e.advance(SEEK);
  e.state.cheese = piecesAt(["armchair", "kitchen-table", "counter"].map((id) => FLAT.cheeseSpots.find((s) => s.id === id)!));
  const cat = e.seeker()!;
  const m = e.hidersInPlay();
  m.forEach((p) => place(p, FAR, SEEK));
  drain(e);
  return { e, cat, m, now: SEEK };
}

function place(p: Player, pos: Vec3, now: number): void {
  p.pos = [...pos] as Vec3;
  p.groundY = pos[1];
  p.groundAt = p.lastMoveAt = now;
  p.air = false;
  p.budget = 0;
}

const piece = (e: RoomEngine, i = 0) => e.state.cheese[i]!;
const cheeseTo = (e: RoomEngine, conn: string) => sent(e, conn).filter((m): m is ServerMsg & { t: "cheese" } => m.t === "cheese");
const takeOffs = (e: RoomEngine, conn: string) => sent(e, conn).filter((m) => m.t === "takeOff").length;

/** Puts `p` next to the armchair and lets it take the piece there; returns the time after. */
function grab(e: RoomEngine, p: Player, now: number): number {
  place(p, BY_ARMCHAIR, now);
  e.message(p.id, { t: "take", piece: piece(e).id }, now);
  e.advance(now + CHEESE.holdMs);
  expect(piece(e)).toMatchObject({ state: "carried", carrier: p.id });
  return now + CHEESE.holdMs;
}

/** Hands `p` piece `i` and walks it into the hole. */
function deliver(e: RoomEngine, p: Player, i: number, now: number): void {
  Object.assign(piece(e, i), { state: "carried", carrier: p.id });
  place(p, AT_HOLE, now - 100);
  e.message(p.id, { t: "move", pos: [AT_HOLE[0] - 0.05, 0, AT_HOLE[2]], yaw: 0, air: false }, now);
}

/** The cat stands one metre from `p` and swings; returns when it resolved. */
function swingAt(e: RoomEngine, cat: Player, p: Player, now: number): number {
  place(cat, [p.pos[0] - 0.9, 0, p.pos[2]], now);
  e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, now);
  e.advance(now + NET.windUpMs);
  return now + NET.windUpMs;
}

describe("cheese placement (spec cheese-heist)", () => {
  it("three pieces lie at three spots when seeking starts, the same for everyone, and none before", () => {
    const e = newRoom();
    for (let i = 0; i < 3; i++) join(e, `c${i}`, `P${i}`, i, T0, i === 0 ? { ticket: "ticket" } : {});
    e.startRound(T0);
    e.advance(SEEK - 1);
    expect(e.state.cheese).toEqual([]);
    expect(cheeseTo(e, "c0")).toEqual([]);
    e.advance(SEEK);
    const views = ["c0", "c1", "c2"].map((c) => cheeseTo(e, c).at(-1)!.cheese);
    expect(new Set(views.map((v) => JSON.stringify(v))).size).toBe(1);
    expect(views[0]!.delivered).toBe(0);
    expect(new Set(views[0]!.pieces.map((p) => p.pos.join())).size).toBe(CHEESE.pieces);
    for (const p of views[0]!.pieces) expect(FLAT.cheeseSpots.map((s) => s.pos)).toContainEqual(p.pos);
  });
});

describe("taking cheese", () => {
  it("one second of standing still next to a piece takes it", () => {
    const { e, m, now } = round();
    place(m[0]!, BY_ARMCHAIR, now);
    e.message(m[0]!.id, { t: "take", piece: "c1" }, now);
    e.advance(now + CHEESE.holdMs - 1);
    expect(piece(e).state).toBe("home");
    e.advance(now + CHEESE.holdMs);
    expect(piece(e)).toMatchObject({ state: "carried", carrier: m[0]!.id });
    for (const p of e.players) expect(cheeseTo(e, p.conn!).at(-1)!.cheese.pieces.find((x) => x.id === "c1")!.by).toBe(m[0]!.id);
  });

  it("moving away, letting go, a disguise and a reconnect cancel it", () => {
    const cancel: [string, (e: RoomEngine, p: Player, now: number) => void][] = [
      ["move", (e, p, now) => e.message(p.id, { t: "move", pos: [p.pos[0] - 0.25, p.pos[1], p.pos[2]], yaw: 0, air: false }, now)],
      ["letGo", (e, p, now) => e.message(p.id, { t: "letGo" }, now)],
      ["rejoin", (e, p, now) => void join(e, "again", p.name, p.color, now, { token: p.token })],
      ["disconnect", (e, p, now) => e.disconnect(p.conn!, now)],
    ];
    for (const [name, run] of cancel) {
      const { e, m, now } = round();
      place(m[0]!, BY_ARMCHAIR, now);
      e.message(m[0]!.id, { t: "take", piece: "c1" }, now);
      expect(m[0]!.take, name).not.toBeNull();
      run(e, m[0]!, now + 500);
      e.advance(now + 3000);
      expect(piece(e).state, name).toBe("home");
    }
  });

  it("a small shuffle does not cancel it", () => {
    const { e, m, now } = round();
    place(m[0]!, BY_ARMCHAIR, now);
    e.message(m[0]!.id, { t: "take", piece: "c1" }, now);
    e.message(m[0]!.id, { t: "move", pos: [BY_ARMCHAIR[0] - 0.1, BY_ARMCHAIR[1], BY_ARMCHAIR[2]], yaw: 1, air: false }, now + 500);
    e.advance(now + CHEESE.holdMs);
    expect(piece(e).state).toBe("carried");
  });

  it("of two mice on one piece exactly one gets it, and the other hears so", () => {
    const { e, m, now } = round();
    for (const p of m) place(p, BY_ARMCHAIR, now);
    for (const p of m) e.message(p.id, { t: "take", piece: "c1" }, now);
    e.advance(now + CHEESE.holdMs);
    expect(piece(e).carrier).toBe(m[0]!.id);
    expect(m[1]!.take).toBeNull();
    expect(takeOffs(e, m[1]!.conn!)).toBe(1);
    expect(takeOffs(e, m[0]!.conn!)).toBe(0);
  });

  it("a piece that went home during the take is a new state: the take is void", () => {
    const { e, m, now } = round();
    let t = grab(e, m[0]!, now);
    e.message(m[0]!.id, { t: "drop" }, t);
    // The other mouse begins 500 ms before the piece goes back to its spot, close to both.
    t += CHEESE.returnMs - 500;
    place(m[1]!, BY_ARMCHAIR, t);
    e.message(m[1]!.id, { t: "take", piece: "c1" }, t);
    expect(m[1]!.take).not.toBeNull();
    e.advance(t + CHEESE.holdMs);
    expect(piece(e).state).toBe("home");
  });

  it("is refused for a disguised, loaded or distant mouse, for the cat, and through furniture", () => {
    const { e, cat, m, now } = round();
    const refused = (p: Player, id: string) => {
      drain(e);
      e.message(p.id, { t: "take", piece: id }, now);
      return p.take === null && takeOffs(e, p.conn!) === 1;
    };
    expect(refused(m[0]!, "c1")).toBe(true);
    place(m[0]!, BY_ARMCHAIR, now);
    m[0]!.mask = { slot: "novel", seed: 1, tail: 0, since: now, turn: 0 };
    expect(refused(m[0]!, "c1")).toBe(true);
    m[0]!.mask = null;
    Object.assign(piece(e, 1), { state: "carried", carrier: m[0]!.id });
    expect(refused(m[0]!, "c1")).toBe(true);
    Object.assign(piece(e, 1), { state: "home", carrier: null });
    place(cat, BY_ARMCHAIR, now);
    expect(refused(cat, "c1")).toBe(true);
    // Under the kitchen table top, right below a piece on it.
    piece(e, 1).pos = [10.8, 0.5, 2.3];
    place(m[0]!, [10.8, 0, 2.3], now);
    expect(refused(m[0]!, "c2")).toBe(false);
    piece(e, 1).pos = [10.8, 0.77, 2.3];
    m[0]!.pos = [10.8, 0.2, 2.3];
    expect(refused(m[0]!, "c2")).toBe(true);
    m[0]!.pos = [...BY_ARMCHAIR] as Vec3;
    m[0]!.air = true;
    expect(refused(m[0]!, "c1")).toBe(true);
    expect(refused(m[0]!, "nonsense")).toBe(true);
  });

  it("a room that slept past the expiry does not finish the take", () => {
    const { e, m, now } = round();
    place(m[0]!, BY_ARMCHAIR, now);
    e.message(m[0]!.id, { t: "take", piece: "c1" }, now);
    e.advance(now + CHEESE.takeExpiryMs + 1);
    expect(piece(e).state).toBe("home");
  });
});

describe("carrying cheese", () => {
  it("is slower, and a jump is put back", () => {
    const { e, m, now } = round();
    let t = grab(e, m[0]!, now);
    place(m[0]!, [4, 0, 8], t);
    const start = m[0]!.pos[0];
    for (let i = 1; i <= 20; i++) e.message(m[0]!.id, { t: "move", pos: [start + (MOVE.mouseSpeed * i) / 10, 0, 8], yaw: 0, air: false }, t + i * 100);
    expect(m[0]!.pos[0] - start).toBeLessThan(MOVE.carrierSpeed * 2 + MOVE.tolerance + 0.01);
    t += 3000;
    place(m[0]!, [4, 0, 8], t);
    drain(e);
    e.message(m[0]!.id, { t: "move", pos: [4, 0.35, 8], yaw: 0, air: true }, t + 100);
    expect(m[0]!.pos[1]).toBe(0);
    expect(sent(e, m[0]!.conn!).some((x) => x.t === "correct")).toBe(true);
  });

  it("walking off an edge is fine", () => {
    const { e, m, now } = round();
    const t = grab(e, m[0]!, now);
    place(m[0]!, [4, 0.3, 8], t);
    e.message(m[0]!.id, { t: "move", pos: [4, 0.2, 8], yaw: 0, air: true }, t + 100);
    expect(m[0]!.pos[1]).toBe(0.2);
  });

  it("a disguise is refused and costs no charge", () => {
    const { e, m, now } = round();
    const t = grab(e, m[0]!, now);
    place(m[0]!, [3.4, 0, 2.6], t);
    drain(e);
    e.message(m[0]!.id, { t: "mask", on: true }, t);
    expect(m[0]!.mask).toBeNull();
    expect(m[0]!.charges).toBe(1);
    expect(sent(e, m[0]!.conn!).find((x) => x.t === "mask")).toMatchObject({ error: "carrying" });
  });
});

describe("dropping cheese", () => {
  it("lies where the mouse stood and goes back after 20 s, or stays with whoever took it before", () => {
    const { e, m, now } = round();
    let t = grab(e, m[0]!, now);
    place(m[0]!, [4, 0, 8], t);
    e.message(m[0]!.id, { t: "drop" }, t);
    expect(piece(e)).toMatchObject({ state: "dropped", pos: [4, 0, 8], returnAt: t + CHEESE.returnMs });
    e.advance(t + CHEESE.returnMs - 1);
    expect(piece(e).state).toBe("dropped");
    e.advance(t + CHEESE.returnMs);
    expect(piece(e)).toMatchObject({ state: "home", pos: FLAT.cheeseSpots.find((s) => s.id === "armchair")!.pos });

    t = grab(e, m[0]!, t + CHEESE.returnMs);
    e.message(m[0]!.id, { t: "drop" }, t);
    place(m[1]!, BY_ARMCHAIR, t);
    e.message(m[1]!.id, { t: "take", piece: "c1" }, t + 18_000);
    e.advance(t + 19_000);
    expect(piece(e).carrier).toBe(m[1]!.id);
    e.advance(t + 30_000);
    expect(piece(e).carrier).toBe(m[1]!.id);
  });

  it("a caught carrier drops it there, and the cat gets the recovery point", () => {
    const { e, cat, m, now } = round();
    const t = grab(e, m[0]!, now);
    place(m[0]!, [4, 0, 8], t);
    const end = swingAt(e, cat, m[0]!, t);
    expect(m[0]!.role).toBe("caged");
    expect(piece(e)).toMatchObject({ state: "dropped", pos: [4, 0, 8] });
    expect(sent(e, m[1]!.conn!).find((x) => x.t === "catch")).toMatchObject({ cheese: true });
    e.endRound("hiders", end + 1000);
    expect(e.state.results!.lines.find((l) => l.id === cat.id)!.round).toBe(SCORE.perCatch + SCORE.recovery);
  });

  it("dropping it less than a second before the catch still counts; earlier does not", () => {
    for (const [before, points] of [[600, SCORE.perCatch + SCORE.recovery], [1100, SCORE.perCatch]] as const) {
      const { e, cat, m, now } = round();
      const t = grab(e, m[0]!, now);
      place(m[0]!, [4, 0, 8], t);
      e.message(m[0]!.id, { t: "drop" }, t);
      const end = swingAt(e, cat, m[0]!, t + before - NET.windUpMs);
      expect(m[0]!.role).toBe("caged");
      e.endRound("hiders", end + 1000);
      expect(e.state.results!.lines.find((l) => l.id === cat.id)!.round).toBe(points);
    }
  });

  it("a carrier who loses the connection drops it at once", () => {
    const { e, m, now } = round();
    const t = grab(e, m[0]!, now);
    e.disconnect(m[0]!.conn!, t + 10);
    expect(piece(e)).toMatchObject({ state: "dropped", returnAt: t + 10 + CHEESE.returnMs });
  });

  it("after a restart a carrier without a connection drops it, a connected one keeps it", () => {
    const { e, m, now } = round();
    const t = grab(e, m[0]!, now);
    e.state.checkpointAt = t;
    const conns = e.players.map((p) => p.conn!);
    const kept = RoomEngine.restore(e.serialize(), FLAT, t + 5000, new Set(conns));
    expect(piece(kept)).toMatchObject({ state: "carried", carrier: m[0]!.id });
    const lost = RoomEngine.restore(e.serialize(), FLAT, t + 5000, new Set(conns.filter((c) => c !== m[0]!.conn)));
    expect(piece(lost)).toMatchObject({ state: "dropped", returnAt: t + 5000 + CHEESE.returnMs, pos: BY_ARMCHAIR });
  });

  it("a restart voids takes and keeps the pieces", () => {
    const { e, m, now } = round();
    place(m[0]!, BY_ARMCHAIR, now);
    e.message(m[0]!.id, { t: "take", piece: "c1" }, now);
    e.state.checkpointAt = now;
    const back = RoomEngine.restore(e.serialize(), FLAT, now + 900, new Set(e.players.map((p) => p.conn!)));
    back.advance(now + 2000);
    expect(piece(back).state).toBe("home");
  });

  it("a room saved before the cheese restores", () => {
    const { e, now } = round();
    const old = JSON.parse(e.serialize());
    delete old.cheese;
    delete old.recoveries;
    for (const p of old.players) for (const k of ["take", "droppedAt", "delivered", "cheesePts"]) delete p[k];
    old.checkpointAt = now;
    const back = RoomEngine.restore(JSON.stringify(old), FLAT, now + 100, new Set(e.players.map((p) => p.conn!)));
    back.advance(back.state.deadline!);
    expect(back.state.results!.lines.every((l) => Number.isFinite(l.round) && l.cheese === 0)).toBe(true);
  });
});

describe("delivering cheese", () => {
  it("reaching a hole delivers: 3 pending points and a charge for the courier, 1 for each other mouse in play", () => {
    const { e, cat, m, now } = round(4);
    m[3]!.role = "ghost";
    m[3]!.caughtAt = 0;
    m[0]!.charges = 0;
    m[0]!.nextChargeAt = now + 50_000;
    deliver(e, m[0]!, 0, now + 1000);
    expect(piece(e).state).toBe("delivered");
    expect(m.map((p) => p.cheesePts)).toEqual([3, 1, 1, 0]);
    expect([m[0]!.charges, m[0]!.nextChargeAt]).toEqual([DISGUISE.charges, null]);
    expect(m[0]!.score).toBe(0);
    expect(cheeseTo(e, cat.conn!).at(-1)).toMatchObject({ cheese: { delivered: 1 }, event: { kind: "delivered", by: m[0]!.id } });
    e.endRound("hiders", now + 5000);
    const full = SCORE.survivalSixths + SCORE.survivalBonus;
    expect(m.map((p) => e.state.results!.lines.find((l) => l.id === p.id)!.round)).toEqual([full + 3, full + 1, full + 1, 0]);
    expect(e.state.results!.lines.find((l) => l.id === m[0]!.id)!.cheese).toBe(1);
  });

  it("counts once, also after a restart from the state saved with it", () => {
    const { e, m, now } = round();
    deliver(e, m[0]!, 0, now + 1000);
    expect(e.dirty).toBe(true);
    e.state.checkpointAt = now;
    const back = RoomEngine.restore(e.serialize(), FLAT, now + 2000, new Set(e.players.map((p) => p.conn!)));
    const p = back.player(m[0]!.id)!;
    back.message(p.id, { t: "move", pos: AT_HOLE, yaw: 0, air: false }, now + 2500);
    expect(p.cheesePts).toBe(SCORE.courier);
    expect(piece(back).state).toBe("delivered");
  });

  it("points survive the cat leaving; a mouse that forfeits loses its own", () => {
    const { e, cat, m, now } = round();
    deliver(e, m[0]!, 0, now + 1000);
    e.disconnect(cat.conn!, now + 2000);
    e.advance(now + 2000 + ROOM.graceMs);
    expect(e.state.results!.outcome).toBe("aborted");
    const lines = e.state.results!.lines;
    const survived = lines.find((l) => l.id === m[1]!.id)!.round - SCORE.cheeseTeam;
    expect(lines.find((l) => l.id === m[0]!.id)!.round).toBe(survived + SCORE.courier);

    const b = round();
    deliver(b.e, b.m[0]!, 0, now + 1000);
    b.e.disconnect(b.m[0]!.conn!, now + 2000);
    b.e.advance(now + 2000 + ROOM.graceMs);
    b.e.endRound("hiders", now + 40_000);
    const l = b.e.state.results!.lines;
    expect(l.find((x) => x.id === b.m[0]!.id)!.round).toBe(0);
    expect(l.find((x) => x.id === b.m[1]!.id)!.round).toBe(SCORE.survivalSixths + SCORE.survivalBonus + SCORE.cheeseTeam);
  });

  it("the third piece ends the round at once, with full survival points and no all-caught bonus", () => {
    const { e, cat, m, now } = round(3);
    const end = swingAt(e, cat, Object.assign(m[2]!, { pos: [4, 0, 8] as Vec3 }), now + 1000);
    expect(m[2]!.role).toBe("caged");
    for (let i = 0; i < 3; i++) deliver(e, m[0]!, i, end + 60_000 + i * 200);
    expect(e.state.phase).toBe("results");
    expect(e.state.results!.outcome).toBe("cheese");
    const pts = (p: Player) => e.state.results!.lines.find((l) => l.id === p.id)!.round;
    const full = SCORE.survivalSixths + SCORE.survivalBonus;
    expect([pts(m[0]!), pts(m[1]!), pts(m[2]!), pts(cat)]).toEqual([full + 9, full + 3, 0, SCORE.perCatch]);
    expect(e.state.cheese).toEqual([]);
  });

  it("a move into the hole before the swing resolves delivers first: no recovery point", () => {
    const { e, cat, m, now } = round();
    Object.assign(piece(e), { state: "carried", carrier: m[0]!.id });
    place(m[0]!, [HOLE[0] + 0.55, 0, HOLE[2]], now);
    place(cat, [HOLE[0] + 1.4, 0, HOLE[2]], now);
    e.message(cat.id, { t: "swing", yaw: -Math.PI / 2 }, now);
    e.message(m[0]!.id, { t: "move", pos: [HOLE[0] + 0.4, 0, HOLE[2]], yaw: 0, air: false }, now + 100);
    e.advance(now + NET.windUpMs);
    expect(m[0]!.role).toBe("caged");
    expect(piece(e).state).toBe("delivered");
    expect(e.state.recoveries).toBe(0);
  });
});

describe("restricted spectators and the cheese", () => {
  it("learn of pieces at their spots and the count, never of carriers or drops", () => {
    const { e, cat, m, now } = round();
    join(e, "late", "Late", 9, now);
    expect(cheeseTo(e, "late").at(-1)!.cheese.pieces).toHaveLength(3);
    drain(e);
    const t = grab(e, m[0]!, now);
    expect(cheeseTo(e, "late")).toEqual([{ t: "cheese", cheese: { delivered: 0, pieces: [expect.objectContaining({ id: "c2" }), expect.objectContaining({ id: "c3" })] } }]);
    drain(e);
    place(m[0]!, [4, 0, 8], t);
    swingAt(e, cat, m[0]!, t);
    expect(piece(e).state).toBe("dropped");
    expect(cheeseTo(e, "late")).toEqual([]);
    deliver(e, m[1]!, 1, t + 1000);
    expect(cheeseTo(e, "late")).toEqual([{ t: "cheese", cheese: { delivered: 1, pieces: [expect.objectContaining({ id: "c3" })] }, event: { kind: "delivered" } }]);
  });
});
