import { describe, expect, it } from "vitest";
import { advance, deadlines, nextAlarmAt } from "../../src/shared/advance";
import { startRound } from "../../src/shared/rules";
import { newRoomState, type RoomState } from "../../src/shared/state";
import { drop, mkRoom } from "./fixtures";

const H = 30_000;
/** Seeking length with 3 players (house size S). */
const S = 120_000;

/** Round with players in join order; `seeker` is made next in rotation. 3 players → 100 s seeking. */
function seekingRoom(ids: string[], seeker: string): RoomState {
  const s = mkRoom(ids, 0, false);
  for (const p of s.players) if (p.id !== seeker) p.seekerTurns = 1;
  startRound(s, 0, 3);
  expect(s.round!.seekerId).toBe(seeker);
  return advance(s, H).state;
}

const points = (s: RoomState) => Object.fromEntries((s.results?.entries ?? []).map((e) => [e.id, e.points]));

describe("advance(): deadlines fire in order and only once", () => {
  it("the hiding phase ends at its deadline and seeking starts with cheese spots", () => {
    const s = mkRoom(["A", "B", "C"]);
    startRound(s, 0, 1);
    expect(nextAlarmAt(s)).toBe(H);
    expect(advance(s, H - 1).changed).toBe(false);
    const r = advance(s, H);
    expect(r.state.phase).toBe("seeking");
    expect(r.state.phaseEndsAt).toBe(H + S);
    expect(r.state.round!.cheeseSpots).toHaveLength(3);
    expect(new Set(r.state.round!.cheeseSpots).size).toBe(3);
    expect(s.phase).toBe("hiding"); // input not mutated
  });

  it("nobody sends anything when seeking time runs out: the round ends at the deadline", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    const r = advance(s, H + S);
    expect(r.state.phase).toBe("results");
    expect(r.state.results!.outcome).toBe("hiders");
  });

  it("a duplicate or late alarm is a no-op; replaying gives the same result", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    const once = advance(s, H + S);
    const twice = advance(once.state, H + S);
    expect(twice.changed).toBe(false);
    expect(twice.state).toBe(once.state);
    const late = advance(once.state, H + 500_000);
    expect(late.changed).toBe(false);
    expect(advance(s, H + S).state).toEqual(once.state);
    // Scores counted once
    expect(once.state.players.map((p) => p.score)).toEqual([0, 8, 8]);
  });

  it("an overdue check applies deadlines by their own timestamps", () => {
    const s = mkRoom(["A", "B", "C"]);
    startRound(s, 0, 1);
    const r = advance(s, H + S + 5_000);
    expect(r.state.results!.outcome).toBe("hiders");
    expect(r.events.map((e) => e.type)).toEqual(["seeking", "roundEnd"]);
  });
});

describe("simultaneous outcomes (round-lifecycle)", () => {
  it("seeker grace and seeking deadline at the same moment: grace first, round aborted", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    drop(s, "A", H + S - 30_000); // grace ends at H + S = seeking deadline
    expect(deadlines(s)[0]!.kind).toBe("grace");
    const r = advance(s, H + S);
    expect(r.state.results!.outcome).toBe("abandoned");
    expect(points(r.state).A).toBe(0);
  });

  it("deadlines checked late: the seeker's grace 1 s before the deadline applies first", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    drop(s, "A", H + S - 31_000);
    const r = advance(s, H + S + 1_000);
    expect(r.state.results!.outcome).toBe("abandoned");
  });

  it("last hider's grace and the deadline at the same moment: forfeit first, seeker win without the bonus", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    const rd = s.round!;
    rd.hiders.B!.status = "caught";
    rd.hiders.B!.at = H + 10_000;
    rd.catches.push({ id: "B", at: H + 10_000, carrier: false });
    drop(s, "C", H + S - 30_000);
    const r = advance(s, H + S);
    expect(r.state.results!.outcome).toBe("seeker");
    expect(points(r.state).A).toBe(3);
  });

  it("everyone offline when time runs out: hider win with survival points", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    for (const id of ["A", "B", "C"]) drop(s, id, H + S - 10_000);
    const r = advance(s, H + S);
    expect(r.state.results!.outcome).toBe("hiders");
    expect(points(r.state)).toMatchObject({ B: 8, C: 8 });
  });

  it("everyone offline and graces expire together: A forfeits, B aborts, C is only removed; replay is identical", () => {
    const s = seekingRoom(["A", "B", "C"], "B");
    for (const id of ["A", "B", "C"]) drop(s, id, H + 60_000);
    const r = advance(s, H + 90_000);
    expect(r.events.filter((e) => e.type !== "left" && e.type !== "host").map((e) => e.type)).toEqual(["forfeit", "roundEnd"]);
    expect(r.events.find((e) => e.type === "roundEnd")).toMatchObject({ outcome: "abandoned" });
    expect(r.state.players).toHaveLength(0);
    expect(r.state.phase).toBe("lobby");
    expect(r.state.emptyExpiresAt).toBe(H + 60_000 + 600_000);
    expect(advance(s, H + 90_000)).toEqual(r);
  });

  it("everyone goes offline at 20 s: the round ends at 50 s with no winner and the room expiry runs", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    for (const id of ["A", "B", "C"]) drop(s, id, H + 20_000);
    const r = advance(s, H + 50_000);
    expect(r.events.find((e) => e.type === "roundEnd")).toMatchObject({ outcome: "abandoned", at: H + 50_000 });
    expect(r.state.phase).toBe("lobby");
    expect(r.state.players).toHaveLength(0);
    expect(nextAlarmAt(r.state)).toBe(H + 20_000 + 600_000);
    const del = advance(r.state, H + 20_000 + 600_000);
    expect(del.state.deleted).toBe(true);
  });

  it("hiders time out before the seeker: last hider forfeits at 50 s (seeker win), seeker expiry at 55 s only removes", () => {
    const s = seekingRoom(["A", "B", "C"], "A");
    const rd = s.round!;
    rd.hiders.B!.status = "caught";
    rd.hiders.B!.at = H + 10_000;
    rd.catches.push({ id: "B", at: H + 10_000, carrier: false });
    drop(s, "B", H + 20_000);
    drop(s, "C", H + 20_000);
    drop(s, "A", H + 25_000);
    const at50 = advance(s, H + 50_000);
    expect(at50.state.results!.outcome).toBe("seeker");
    const at55 = advance(at50.state, H + 55_000);
    expect(at55.events.map((e) => e.type)).toContain("left");
    expect(at55.events.map((e) => e.type)).not.toContain("roundEnd");
  });
});

describe("host succession and room lifetime (game-rooms)", () => {
  it("host leaves: the earliest-joined connected player becomes host", () => {
    const s = mkRoom(["A", "B", "C"]);
    drop(s, "A", 0);
    const r = advance(s, 30_000);
    expect(r.state.hostId).toBe("B");
    expect(r.events).toContainEqual({ type: "host", id: "B" });
  });

  it("host reconnects within grace: still host (no deadline applied)", () => {
    const s = mkRoom(["A", "B"]);
    drop(s, "A", 0);
    const p = s.players[0]!;
    p.connected = true;
    p.graceUntil = null;
    expect(advance(s, 60_000).changed).toBe(false);
    expect(s.hostId).toBe("A");
  });

  it("everyone offline: the host's grace expires with nobody to succeed", () => {
    const s = mkRoom(["A", "B"]);
    drop(s, "A", 0);
    drop(s, "B", 5_000);
    const r = advance(s, 30_000);
    expect(r.state.hostId).toBeNull();
    expect(r.state.players.map((p) => p.id)).toEqual(["B"]);
  });

  it("a room never joined is deleted when the ticket expires", () => {
    const s = newRoomState("ABCD", 0, "hash");
    const r = advance(s, 120_000);
    expect(r.state.deleted).toBe(true);
  });

  it("an unused ticket expiring gives the host to the earliest-joined player", () => {
    const s = newRoomState("ABCD", 0, "hash");
    s.players.push(...mkRoom(["F", "G"]).players);
    s.hostId = null;
    const r = advance(s, 120_000);
    expect(r.state.ticket).toBeNull();
    expect(r.state.hostId).toBe("F");
  });

  it("the empty-room expiry deletes the room", () => {
    const s = mkRoom(["A"]);
    drop(s, "A", 0);
    const r = advance(s, 600_000);
    expect(r.state.deleted).toBe(true);
    expect(nextAlarmAt(r.state)).toBeNull();
  });
});
