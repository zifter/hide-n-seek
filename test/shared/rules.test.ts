import { describe, expect, it } from "vitest";
import { advance } from "../../src/shared/advance";
import { checkEnd, endRound, pickSeeker, roundPoints, stageDelivery, startRound, survivalPoints } from "../../src/shared/rules";
import { drop, mkRoom } from "./fixtures";

const H = 30_000;

describe("seeker rotation", () => {
  it("three rounds with A, B, C pick A, B and C", () => {
    const s = mkRoom(["A", "B", "C"]);
    const seekers: string[] = [];
    for (let i = 0; i < 3; i++) {
      startRound(s, i * 1e6, i);
      seekers.push(s.round!.seekerId);
      endRound(s, "hiders", i * 1e6 + 1);
    }
    expect(seekers).toEqual(["A", "B", "C"]);
  });

  it("skips a disconnected next seeker and picks the next connected player", () => {
    const s = mkRoom(["A", "B", "C"]);
    startRound(s, 0, 1);
    endRound(s, "hiders", 1);
    drop(s, "B", 2);
    startRound(s, 10, 2);
    expect(s.round!.seekerId).toBe("C");
    expect(s.round!.spectators).toEqual(["B"]); // in grace at round start: sits out
    expect(s.round!.hiders.B).toBeUndefined();
  });

  it("every player seeks once before anyone seeks twice", () => {
    const s = mkRoom(["A", "B", "C", "D"]);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 8; i++) {
      startRound(s, i, i);
      counts[s.round!.seekerId] = (counts[s.round!.seekerId] ?? 0) + 1;
      if (i === 3) expect(Object.values(counts)).toEqual([1, 1, 1, 1]);
      endRound(s, "hiders", i);
    }
    expect(Object.values(counts)).toEqual([2, 2, 2, 2]);
    expect(pickSeeker(s.players)!.id).toBe("A");
  });

  it("needs two connected players", () => {
    const s = mkRoom(["A", "B"]);
    drop(s, "B", 0);
    expect(startRound(s, 0, 1)).toBeNull();
  });
});

describe("seeking length and survival points", () => {
  it("chooses the seeking length from the player count at round start", () => {
    const s4 = mkRoom(["A", "B", "C", "D"]);
    startRound(s4, 0, 1);
    expect(s4.round!.seekingMs).toBe(120_000);
    const s6 = mkRoom("ABCDEF".split(""));
    startRound(s6, 0, 1);
    expect(s6.round!.seekingMs).toBe(150_000);
    const s10 = mkRoom("ABCDEFGHIJ".split(""));
    startRound(s10, 0, 1);
    expect(s10.round!.seekingMs).toBe(200_000);
  });

  it("gives 1 point per full sixth", () => {
    expect(survivalPoints(0, 210_000, 95_000)).toBe(2);
    expect(survivalPoints(0, 110_000, 95_000)).toBe(5);
    expect(survivalPoints(0, 110_000, 110_000)).toBe(6);
    expect(survivalPoints(1000, 110_000, 500)).toBe(0);
  });
});

/** Starts a round and moves it into seeking; returns the seeking start time. */
function seeking(ids: string[], economy = false) {
  const s = mkRoom(ids, 0, economy);
  startRound(s, 0, 7);
  const r = advance(s, H);
  return r.state;
}

describe("scoring", () => {
  it("hider caught after 95 s of 200 s earns 2, of 120 s earns 4", () => {
    const s = seeking("ABCDEFGHIJ".split(""));
    const r = s.round!;
    r.hiders.B!.status = "caught";
    r.hiders.B!.at = r.seekingAt + 95_000;
    r.catches.push({ id: "B", at: r.hiders.B!.at, carrier: false });
    expect(roundPoints(s, "hiders", r.seekingAt + r.seekingMs).B).toBe(2);
    const t = seeking(["A", "B", "C", "D"]);
    const q = t.round!;
    q.hiders.B!.status = "caught";
    q.hiders.B!.at = q.seekingAt + 95_000;
    expect(roundPoints(t, "hiders", q.seekingAt + q.seekingMs).B).toBe(4);
  });

  it("full survival gives 6 + 2 at any length", () => {
    const a = seeking(["A", "B", "C", "D"]);
    const b = seeking("ABCDEFGHIJ".split(""));
    expect(roundPoints(a, "hiders", 1e9).B).toBe(8);
    expect(roundPoints(b, "hiders", 1e9).B).toBe(8);
  });

  it("seeker catching all three hiders earns 11", () => {
    const s = seeking(["A", "B", "C", "D"]);
    const r = s.round!;
    for (const id of ["B", "C", "D"]) {
      r.hiders[id]!.status = "caught";
      r.hiders[id]!.at = r.seekingAt + 10_000;
      r.catches.push({ id, at: r.hiders[id]!.at!, carrier: false });
    }
    expect(checkEnd(s, r.seekingAt + 10_000)).toBe("seeker");
    expect(s.players.find((p) => p.id === "A")!.score).toBe(11);
  });

  it("last uncaught hider forfeits: seeker win with catch points for 2, no all-caught bonus, forfeiter gets nothing", () => {
    const s = seeking(["A", "B", "C", "D"]);
    const r = s.round!;
    const t0 = r.seekingAt;
    for (const id of ["B", "C"]) {
      r.hiders[id]!.status = "caught";
      r.hiders[id]!.at = t0 + 5_000;
      r.catches.push({ id, at: t0 + 5_000, carrier: false });
    }
    drop(s, "D", t0 + 10_000);
    const res = advance(s, t0 + 40_000);
    expect(res.state.results!.outcome).toBe("seeker");
    const pts = Object.fromEntries(res.state.results!.entries.map((e) => [e.id, e.points]));
    expect(pts.A).toBe(6);
    expect(pts.D).toBe(0);
  });

  it("all hiders forfeit before any catch: no winner, no points", () => {
    const s = seeking(["A", "B", "C"]);
    drop(s, "B", s.round!.seekingAt);
    drop(s, "C", s.round!.seekingAt);
    const res = advance(s, s.round!.seekingAt + 31_000);
    expect(res.state.results!.outcome).toBe("none");
    expect(res.state.players.map((p) => p.score)).toEqual([0]);
  });

  it("carrier catch gives +1 to the seeker", () => {
    const s = seeking(["A", "B", "C"]);
    const r = s.round!;
    r.hiders.B!.status = "caught";
    r.hiders.B!.at = r.seekingAt + 1000;
    r.catches.push({ id: "B", at: r.seekingAt + 1000, carrier: true });
    expect(roundPoints(s, "hiders", 1e9).A).toBe(4);
  });

  it("seeker left: hiders in play keep survival and cheese points without the bonus, the seeker gets nothing", () => {
    const s = seeking(["A", "B", "C"]);
    const r = s.round!;
    stageDelivery(r, "B"); // B +3, C +1
    drop(s, "A", r.seekingAt + 30_000); // grace ends at 60 s into a 120 s phase
    const res = advance(s, r.seekingAt + 60_000);
    expect(res.state.results!.outcome).toBe("abandoned");
    const pts = Object.fromEntries(res.state.results!.entries.map((e) => [e.id, e.points]));
    // 60 s of 120 s = 3 sixths
    expect(pts).toMatchObject({ A: 0, B: 3 + 3, C: 3 + 1 });
  });

  it("cold abort credits nothing", () => {
    const s = seeking(["A", "B"]);
    endRound(s, "cold", s.round!.seekingAt + 1000);
    expect(s.players.every((p) => p.score === 0 && p.wallet === 0)).toBe(true);
  });
});
