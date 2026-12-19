// Cheese heist rules (cheese-heist, design D17). Pieces and take tickets are volatile.
import { BODY, CHEESE } from "./constants";
import type { GameMap, Spot, Vec3 } from "./map";
import { segmentBlocked } from "./los";
import type { Piece, TakeTicket } from "./volatile";

export function initPieces(map: GameMap, spotIds: readonly string[]): Piece[] {
  return spotIds.map((spot, i) => {
    const s = map.cheeseSpots.find((x) => x.id === spot)!;
    return { id: `cheese${i + 1}`, spot, home: [...s.pos] as Vec3, state: "home", carrier: null, pos: [...s.pos] as Vec3, version: 0, returnAt: null };
  });
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Line of sight from the hider's chest to the piece. */
export function cheeseVisible(map: Pick<GameMap, "boxes" | "grid">, hiderPos: Vec3, piecePos: Vec3): boolean {
  const chest: Vec3 = [hiderPos[0], hiderPos[1] + BODY.hider.height * 0.5, hiderPos[2]];
  const target: Vec3 = [piecePos[0], piecePos[1] + 0.05, piecePos[2]];
  return !segmentBlocked(chest, target, map.grid ?? map.boxes);
}

export function isFree(p: Piece): boolean {
  return p.state === "home" || p.state === "dropped";
}

export function carriedBy(pieces: readonly Piece[], playerId: string): Piece | undefined {
  return pieces.find((p) => p.state === "carried" && p.carrier === playerId);
}

export type TakeError = "not_free" | "too_far" | "no_sight" | "carrying" | "disguised" | "not_allowed" | "stale" | "too_early" | "moved";

export interface TakeContext {
  roundId: number;
  playerId: string;
  epoch: number;
  pos: Vec3;
  now: number;
  disguised: boolean;
}

export function startTake(map: GameMap, pieces: readonly Piece[], pieceId: string, c: TakeContext): { ok: true; ticket: TakeTicket } | { ok: false; error: TakeError } {
  if (c.disguised) return { ok: false, error: "disguised" };
  if (carriedBy(pieces, c.playerId)) return { ok: false, error: "carrying" };
  const p = pieces.find((x) => x.id === pieceId);
  if (!p || !isFree(p)) return { ok: false, error: "not_free" };
  if (dist(p.pos, c.pos) > CHEESE.pickupRange) return { ok: false, error: "too_far" };
  if (!cheeseVisible(map, c.pos, p.pos)) return { ok: false, error: "no_sight" };
  return {
    ok: true,
    ticket: {
      roundId: c.roundId,
      playerId: c.playerId,
      epoch: c.epoch,
      pieceId,
      pieceVersion: p.version,
      startPos: [...c.pos] as Vec3,
      startedAt: c.now,
      expiresAt: c.now + CHEESE.takeExpiryMs,
    },
  };
}

/** Continuous stillness: an accepted move farther than 0.2 m from the start voids the take. */
export function takeStillValid(t: TakeTicket, pos: Vec3): boolean {
  return Math.hypot(pos[0] - t.startPos[0], pos[2] - t.startPos[2]) <= CHEESE.stillness && Math.abs(pos[1] - t.startPos[1]) <= CHEESE.stillness;
}

/** Commits a take. On success the piece is carried and its version bumped (voiding other takes). */
export function commitTake(map: GameMap, pieces: Piece[], t: TakeTicket, c: TakeContext): { ok: true; piece: Piece } | { ok: false; error: TakeError } {
  if (t.roundId !== c.roundId || t.epoch !== c.epoch || t.playerId !== c.playerId) return { ok: false, error: "stale" };
  if (c.now > t.expiresAt) return { ok: false, error: "stale" };
  if (c.now - t.startedAt < CHEESE.minHoldMs) return { ok: false, error: "too_early" };
  if (c.disguised) return { ok: false, error: "disguised" };
  if (carriedBy(pieces, c.playerId)) return { ok: false, error: "carrying" };
  const p = pieces.find((x) => x.id === t.pieceId);
  if (!p || !isFree(p) || p.version !== t.pieceVersion) return { ok: false, error: "stale" };
  if (!takeStillValid(t, c.pos)) return { ok: false, error: "moved" };
  if (!cheeseVisible(map, c.pos, p.pos)) return { ok: false, error: "no_sight" };
  p.state = "carried";
  p.carrier = c.playerId;
  p.version++;
  p.returnAt = null;
  return { ok: true, piece: p };
}

/** Drops a carried piece at pos; it returns home 20 s later unless picked up. */
export function dropPiece(p: Piece, pos: Vec3, now: number): void {
  p.state = "dropped";
  p.carrier = null;
  p.pos = [pos[0], pos[1], pos[2]];
  p.version++;
  p.returnAt = now + CHEESE.returnMs;
}

/** Applies due returns. Returns the pieces that went home. */
export function applyReturns(pieces: Piece[], now: number): Piece[] {
  const out: Piece[] = [];
  for (const p of pieces) {
    if (p.state === "dropped" && p.returnAt !== null && now >= p.returnAt) {
      p.state = "home";
      p.pos = [...p.home] as Vec3;
      p.version++;
      p.returnAt = null;
      out.push(p);
    }
  }
  return out;
}

/** The mouse hole whose delivery zone contains pos, if any. */
export function holeAt(map: Pick<GameMap, "mouseHoles">, pos: Vec3): Spot | null {
  for (const h of map.mouseHoles) {
    if (Math.hypot(pos[0] - h.pos[0], pos[2] - h.pos[2]) <= CHEESE.holeZone && Math.abs(pos[1] - h.pos[1]) <= 0.5) return h;
  }
  return null;
}

export function deliverPiece(p: Piece): void {
  p.state = "delivered";
  p.carrier = null;
  p.version++;
  p.returnAt = null;
}
