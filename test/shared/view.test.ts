import { describe, expect, it } from "vitest";
import { advance } from "../../src/shared/advance";
import { Posture } from "../../src/shared/constants";
import { initPieces } from "../../src/shared/cheese";
import { HOUSE } from "../../src/shared/map";
import { SNAP_FLAG } from "../../src/shared/protocol";
import { startRound } from "../../src/shared/rules";
import type { RoomState } from "../../src/shared/state";
import { catchPositionsFor, roomView, viewCheese, viewPlayers } from "../../src/shared/view";
import { newVolatile, type Volatile } from "../../src/shared/volatile";
import { mkPlayer, mkRoom } from "./fixtures";

/** A (seeker), B, C, D hiders; D caught (ghost); S late joiner (restricted spectator). */
function setup(phase: "hiding" | "seeking"): { s: RoomState; vol: Volatile } {
  let s = mkRoom(["A", "B", "C", "D"]);
  startRound(s, 0, 1);
  if (phase === "seeking") s = advance(s, 30_000).state;
  s.players.push(mkPlayer("S", 9));
  s.round!.spectators.push("S");
  const d = s.round!.hiders.D!;
  d.status = "caught";
  d.at = 1;
  const vol = newVolatile();
  for (const [i, id] of ["A", "B", "C", "D"].entries()) vol.pos[id] = { pos: [i, 0, 0], yaw: 0, pitch: 0, posture: Posture.standing, at: 0, prevPosture: Posture.standing };
  return { s, vol };
}
const ids = (s: RoomState, vol: Volatile, who: string) => viewPlayers(s, vol, who, 0).map((p) => p[0]).sort();

describe("viewFor() per role and phase", () => {
  it("seeker in hiding gets only themselves", () => {
    const { s, vol } = setup("hiding");
    expect(ids(s, vol, "A")).toEqual(["A"]);
  });

  it("seeker in seeking gets hiders in play but no ghosts", () => {
    const { s, vol } = setup("seeking");
    expect(ids(s, vol, "A")).toEqual(["A", "B", "C"]);
  });

  it("hiders see each other and the seeker, but no ghosts", () => {
    for (const phase of ["hiding", "seeking"] as const) {
      const { s, vol } = setup(phase);
      expect(ids(s, vol, "B")).toEqual(["A", "B", "C"]);
    }
  });

  it("ghosts see everyone, flagged as ghosts", () => {
    const { s, vol } = setup("seeking");
    expect(ids(s, vol, "D")).toEqual(["A", "B", "C", "D"]);
    const d = viewPlayers(s, vol, "D", 0).find((p) => p[0] === "D")!;
    expect(d[10] & SNAP_FLAG.ghost).toBeTruthy();
  });

  it("restricted spectators get only the seeker", () => {
    for (const phase of ["hiding", "seeking"] as const) {
      const { s, vol } = setup(phase);
      expect(ids(s, vol, "S")).toEqual(["A"]);
    }
  });

  it("disguised hiders: plain prop for the seeker, prop with outline for hiders and ghosts", () => {
    const { s, vol } = setup("seeking");
    s.round!.hiders.C!.disguise = { prop: "book", source: "book1", since: 0, yaw: 0.5 };
    const forSeeker = viewPlayers(s, vol, "A", 0).find((p) => p[0] === "C")!;
    expect(forSeeker[7]).toBe("book");
    expect(forSeeker[10] & SNAP_FLAG.outline).toBe(0);
    for (const who of ["B", "D"]) {
      const e = viewPlayers(s, vol, who, 0).find((p) => p[0] === "C")!;
      expect(e[7]).toBe("book");
      expect(e[10] & SNAP_FLAG.outline).toBeTruthy();
    }
  });

  it("charge state goes only to its owner", () => {
    const { s, vol } = setup("seeking");
    expect(roomView(s, vol, "B", 0).self.charges).toMatchObject({ charges: 1, cap: 1 });
    expect(roomView(s, vol, "A", 0).self.charges).toBeUndefined();
    expect(roomView(s, vol, "C", 0).self.charges?.charges).toBe(1);
    expect(JSON.stringify(roomView(s, vol, "A", 0))).not.toContain("nextChargeAt");
  });

  it("restricted spectators get catch messages without positions", () => {
    const { s } = setup("seeking");
    expect(catchPositionsFor(s, "S", [[1, 0, 1]])).toBeNull();
    expect(catchPositionsFor(s, "A", [[1, 0, 1]])).toEqual([[1, 0, 1]]);
    expect(catchPositionsFor(s, "D", [[1, 0, 1]])).toEqual([[1, 0, 1]]);
  });

  it("cheese: carriers and drops only for those who may see hiders", () => {
    const { s, vol } = setup("seeking");
    vol.pieces = initPieces(HOUSE, s.round!.cheeseSpots);
    vol.pieces[0]!.state = "carried";
    vol.pieces[0]!.carrier = "B";
    vol.pieces[1]!.state = "dropped";
    vol.pieces[1]!.pos = [1, 0, 1];
    const spect = viewCheese(s, vol, "S");
    expect(spect.map((c) => c.id)).toEqual([vol.pieces[2]!.id]); // carried and dropped pieces are absent
    expect(spect[0]!.pos).not.toBeNull(); // home pieces are public
    expect(viewCheese(s, vol, "A")[0]!.carrier).toBe("B");
    expect(viewCheese(s, vol, "A")[1]!.pos).toEqual([1, 0, 1]);
    const carrierEntry = viewPlayers(s, vol, "A", 0).find((p) => p[0] === "B")!;
    expect(carrierEntry[9]).toBe(vol.pieces[0]!.id);
  });
});

describe("view tier for the lobby and results backdrop (default-grandma-house D5)", async () => {
  const { viewTier } = await import("../../src/shared/view");
  const { newRoomState } = await import("../../src/shared/state");
  const room = (n: number, largeRounds = 0) => {
    const s = newRoomState("ABCD", 0, null);
    s.level = "grandma-house";
    s.roundCounter = 7; // the round number no longer decides L or LG (add-map-choice 1.2)
    s.largeRounds = { "grandma-house": largeRounds, "kitchen-pilot": 1 };
    for (let i = 0; i < n; i++) s.players.push({ id: `p${i}`, connected: true } as never);
    return s;
  };
  it("previews the next round's tier on the room's map from the connected players and that map's large rounds", () => {
    expect(viewTier(room(1))).toBe("S");
    expect(viewTier(room(5))).toBe("S");
    expect(viewTier(room(6))).toBe("M");
    expect(viewTier(room(9, 0))).toBe("L");
    expect(viewTier(room(9, 1))).toBe("LG");
  });
  it("keeps the finished round's tier on the results screen; nothing without a level", () => {
    const s = room(6);
    s.phase = "results";
    s.results = { tier: "M" } as never;
    expect(viewTier(s)).toBe("M");
    const plain = newRoomState("ABCD", 0, null);
    expect(viewTier(plain)).toBeUndefined();
  });
});
