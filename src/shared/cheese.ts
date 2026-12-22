// The cheese rules (spec cheese-heist), shared by the room server, the client and the bots. Pure
// functions over the pieces; the room server decides.
import { BODY, CHEESE } from "./constants";
import type { Box, Vec3 } from "./geom";
import { segmentBlocked } from "./los";
import type { MapDef, Spot } from "./maps/types";

/** home: at its spot; carried: above a mouse's head; dropped: where a mouse let go of it; delivered: gone. */
export type PieceState = "home" | "carried" | "dropped" | "delivered";

/** One piece of cheese as the room keeps it. */
export interface Piece {
  id: string;
  /** The cheese spot it belongs to. */
  spot: string;
  state: PieceState;
  /** Who carries it. */
  carrier: string | null;
  pos: Vec3;
  /** Counts its changes: a take is bound to one of them. */
  version: number;
  /** When a dropped piece goes back to its spot, server ms. */
  returnAt: number | null;
}

/** A piece as a client sees it: lying somewhere, or carried by a player. Delivered ones are only counted. */
export interface PieceView {
  id: string;
  pos: Vec3;
  /** Lying at its own spot. */
  home: boolean;
  /** The player who carries it. */
  by?: string;
}

/** What a client knows about the cheese. */
export interface CheeseView {
  delivered: number;
  pieces: PieceView[];
}

/** A mouse taking a piece: it has to stay where it began until `at`. */
export interface Take {
  piece: string;
  version: number;
  conn: string | null;
  from: Vec3;
  startedAt: number;
}

/** The pieces of a round at these spots. */
export function piecesAt(spots: readonly Spot[]): Piece[] {
  return spots.map((s, i) => ({ id: `c${i + 1}`, spot: s.id, state: "home", carrier: null, pos: [...s.pos] as Vec3, version: 0, returnAt: null }));
}

export function isFree(p: Piece): boolean {
  return p.state === "home" || p.state === "dropped";
}

/** Whether a mouse standing at `at` can take a piece lying at `pos`: near enough, and nothing in between. */
export function reachable(boxes: readonly Box[], at: Vec3, pos: Vec3): boolean {
  if (Math.hypot(pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]) > CHEESE.range) return false;
  return !segmentBlocked([at[0], at[1] + BODY.mouse.height * 0.5, at[2]], [pos[0], pos[1] + 0.05, pos[2]], boxes);
}

/** The nearest piece lying in reach of a mouse at `at`, or null. */
export function nearestPiece<T extends { pos: Vec3; by?: string }>(boxes: readonly Box[], at: Vec3, pieces: readonly T[]): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const p of pieces) {
    if (p.by !== undefined || !reachable(boxes, at, p.pos)) continue;
    const d = Math.hypot(p.pos[0] - at[0], p.pos[1] - at[1], p.pos[2] - at[2]);
    if (d < bestD) (bestD = d), (best = p);
  }
  return best;
}

/** Whether a mouse that began a take at `from` still counts as standing still. */
export function stillAt(from: Vec3, at: Vec3): boolean {
  return Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]) <= CHEESE.stillness;
}

/** The mouse hole whose delivery zone a mouse at `at` is in, or null. */
export function holeAt(map: Pick<MapDef, "mouseHoles">, at: Vec3): Spot | null {
  return map.mouseHoles.find((h) => Math.hypot(at[0] - h.pos[0], at[2] - h.pos[2]) <= CHEESE.holeZone && Math.abs(at[1] - h.pos[1]) <= CHEESE.holeZone) ?? null;
}
