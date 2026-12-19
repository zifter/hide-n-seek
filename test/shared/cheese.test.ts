import { describe, expect, it } from "vitest";
import { advance, chooseCheeseSpots } from "../../src/shared/advance";
import { applyReturns, commitTake, deliverPiece, dropPiece, holeAt, initPieces, startTake, takeStillValid } from "../../src/shared/cheese";
import { CHEESE } from "../../src/shared/constants";
import { HOUSE, type GameMap, type Vec3 } from "../../src/shared/map";
import { checkEnd, isCarrierCatch, recordDelivery, startRound } from "../../src/shared/rules";
import type { Piece } from "../../src/shared/volatile";
import { mkRoom } from "./fixtures";

const flat: GameMap = { ...HOUSE, boxes: [{ tag: "ground", min: [-10, -0.2, -10], max: [10, 0, 10] }], cheeseSpots: [{ id: "s1", area: "kitchen", pos: [0, 0, 0] }] };
const ctx = (playerId: string, pos: Vec3, now: number, extra: Partial<{ epoch: number; roundId: number; disguised: boolean }> = {}) => ({
  roundId: 1,
  playerId,
  epoch: 1,
  pos,
  now,
  disguised: false,
  ...extra,
});

function pieces(): Piece[] {
  return initPieces(flat, ["s1"]);
}

describe("cheese placement", () => {
  it("chooses 3 different spots from the seed, replayable", () => {
    const a = chooseCheeseSpots(123);
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    expect(chooseCheeseSpots(123)).toEqual(a);
    const all = new Set<string>();
    for (let seed = 0; seed < 200; seed++) for (const s of chooseCheeseSpots(seed)) all.add(s);
    expect(all.size).toBe(8);
  });

  it("no cheese during hiding; spots appear when seeking starts", () => {
    const s = mkRoom(["A", "B"]);
    startRound(s, 0, 5);
    expect(s.round!.cheeseSpots).toEqual([]);
    expect(advance(s, 30_000).state.round!.cheeseSpots).toEqual(chooseCheeseSpots(5));
  });
});

describe("picking up cheese", () => {
  it("successful pickup after holding still for 1 s", () => {
    const ps = pieces();
    const t = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(commitTake(flat, ps, t.ticket, ctx("B", [0.5, 0, 0], 1000))).toMatchObject({ ok: true });
    expect(ps[0]).toMatchObject({ state: "carried", carrier: "B" });
  });

  it("too far, out of sight, disguised", () => {
    const ps = pieces();
    expect(startTake(flat, ps, "cheese1", ctx("B", [0.8, 0, 0], 0))).toEqual({ ok: false, error: "too_far" });
    expect(startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0, { disguised: true }))).toEqual({ ok: false, error: "disguised" });
    const walled: GameMap = { ...flat, boxes: [...flat.boxes, { tag: "wall", min: [0.2, 0, -1], max: [0.25, 2, 1] }] };
    expect(startTake(walled, ps, "cheese1", ctx("B", [0.5, 0, 0], 0))).toEqual({ ok: false, error: "no_sight" });
  });

  it("interrupted: moving more than 0.2 m voids the take", () => {
    const ps = pieces();
    const t = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    if (!t.ok) throw new Error();
    expect(takeStillValid(t.ticket, [0.6, 0, 0])).toBe(true);
    expect(takeStillValid(t.ticket, [0.5, 0, 0.25])).toBe(false);
    expect(commitTake(flat, ps, t.ticket, ctx("B", [0.5, 0, 0.25], 1000))).toEqual({ ok: false, error: "moved" });
  });

  it("commit too early or after the 1.5 s expiry is rejected", () => {
    const ps = pieces();
    const t = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    if (!t.ok) throw new Error();
    expect(commitTake(flat, ps, t.ticket, ctx("B", [0.5, 0, 0], 500))).toEqual({ ok: false, error: "too_early" });
    expect(commitTake(flat, ps, t.ticket, ctx("B", [0.5, 0, 0], 1600))).toEqual({ ok: false, error: "stale" });
  });

  it("two hiders commit at the same moment: exactly one gets it", () => {
    const ps = pieces();
    const a = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    const b = startTake(flat, ps, "cheese1", ctx("C", [-0.5, 0, 0], 0));
    if (!a.ok || !b.ok) throw new Error();
    const ra = commitTake(flat, ps, a.ticket, ctx("B", [0.5, 0, 0], 1000));
    const rb = commitTake(flat, ps, b.ticket, ctx("C", [-0.5, 0, 0], 1000));
    expect([ra.ok, rb.ok]).toEqual([true, false]);
    expect(ps[0]!.carrier).toBe("B");
  });

  it("a take is voided by a version change (the piece returned meanwhile), a new epoch or round", () => {
    const ps = pieces();
    const t = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    if (!t.ok) throw new Error();
    ps[0]!.version++;
    expect(commitTake(flat, ps, t.ticket, ctx("B", [0.5, 0, 0], 1000))).toEqual({ ok: false, error: "stale" });
    const t2 = startTake(flat, ps, "cheese1", ctx("B", [0.5, 0, 0], 0));
    if (!t2.ok) throw new Error();
    expect(commitTake(flat, ps, t2.ticket, ctx("B", [0.5, 0, 0], 1000, { epoch: 2 }))).toEqual({ ok: false, error: "stale" });
    expect(commitTake(flat, ps, t2.ticket, ctx("B", [0.5, 0, 0], 1000, { roundId: 2 }))).toEqual({ ok: false, error: "stale" });
  });
});

describe("dropping and returning", () => {
  it("a dropped piece returns after 20 s; a pickup at 19 s cancels the return; stale returns never move a carried piece", () => {
    const ps = pieces();
    const p = ps[0]!;
    p.state = "carried";
    p.carrier = "B";
    dropPiece(p, [2, 0, 0], 1000);
    expect(applyReturns(ps, 20_999)).toEqual([]);
    const t = startTake(flat, ps, "cheese1", ctx("C", [2.3, 0, 0], 19_000));
    if (!t.ok) throw new Error();
    expect(commitTake(flat, ps, t.ticket, ctx("C", [2.3, 0, 0], 20_000)).ok).toBe(true);
    expect(applyReturns(ps, 21_000)).toEqual([]);
    expect(p).toMatchObject({ state: "carried", carrier: "C", returnAt: null });
    dropPiece(p, [3, 0, 0], 30_000);
    expect(applyReturns(ps, 50_000)).toHaveLength(1);
    expect(p).toMatchObject({ state: "home", pos: [0, 0, 0] });
  });

  it("a drop 0.6 s before a catch still counts as a cheese recovery", () => {
    expect(isCarrierCatch(false, 10_000, 10_600)).toBe(true);
    expect(isCarrierCatch(false, 10_000, 11_000)).toBe(false);
    expect(isCarrierCatch(true, undefined, 0)).toBe(true);
  });
});

describe("delivery", () => {
  it("detects the mouse hole zone", () => {
    const hole = HOUSE.mouseHoles[0]!.pos;
    expect(holeAt(HOUSE, [hole[0] - 0.3, hole[1], hole[2]])).not.toBeNull();
    expect(holeAt(HOUSE, [hole[0] - CHEESE.holeZone - 0.1, hole[1], hole[2]])).toBeNull();
  });

  it("stages 3 for the courier, 1 for other hiders in play, nothing for ghosts, and a charge; repeats are ignored", () => {
    const s = mkRoom(["A", "B", "C", "D", "E"]);
    startRound(s, 0, 1);
    const r = s.round!;
    r.hiders.E!.status = "caught";
    r.hiders.B!.charges = 0;
    r.hiders.B!.nextChargeAt = 50_000;
    expect(recordDelivery(r, "cheese1", "B", 40_000)).toBe(true);
    expect(recordDelivery(r, "cheese1", "B", 40_500)).toBe(false);
    expect([r.hiders.B!.cheesePts, r.hiders.C!.cheesePts, r.hiders.D!.cheesePts, r.hiders.E!.cheesePts]).toEqual([3, 1, 1, 0]);
    expect(r.hiders.B!.charges).toBe(1);
    const p = pieces()[0]!;
    deliverPiece(p);
    expect(p.state).toBe("delivered");
  });

  it("cheese victory at 60 s credits the full 6 + 2 exactly once", () => {
    let s = mkRoom(["A", "B", "C"], 0, false);
    startRound(s, 0, 1);
    s = advance(s, 30_000).state;
    const r = s.round!;
    const t = r.seekingAt + 60_000;
    recordDelivery(r, "cheese1", "B", t - 2);
    recordDelivery(r, "cheese2", "C", t - 1);
    expect(checkEnd(s, t - 1)).toBeNull();
    recordDelivery(r, "cheese3", "B", t);
    expect(checkEnd(s, t)).toBe("cheese");
    // B: 6 + 2 + 3 + 3 + 1 (team point for C's piece) ; C: 6 + 2 + 3 + 1 + 1
    expect(s.players.map((p) => p.score)).toEqual([0, 15, 13]);
    expect(checkEnd(s, t)).toBeNull();
    expect(s.players.map((p) => p.score)).toEqual([0, 15, 13]);
  });
});
