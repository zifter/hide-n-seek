// Volatile room data (memory + the 5 s checkpoint, design D4/D16/D17). Never part of RoomState.
import type { Posture } from "./constants";
import type { Vec3 } from "./map";
import type { BeltState } from "./movement";

export interface PosState {
  pos: Vec3;
  yaw: number;
  pitch: number;
  posture: Posture;
  /** Server time this position was accepted. */
  at: number;
  prevPosture: Posture;
  /** Remaining movement tolerance budget in meters (see checkMove). */
  tol?: number;
  /** On a belt, or launched from one (add-halt-s-tier D6). */
  belt?: BeltState;
  /** The server is carrying this walker along a belt (no upload since): advance every tick. */
  idle?: true;
  /** After a "belt" correction: uploads before this time are ignored unless they answer it. */
  syncUntil?: number;
  /**
   * The id of the latest "belt" correction: only a resync upload with this ack answers it, and an
   * upload with any other ack is stale at any time (kept after the wait ends).
   */
  syncAck?: number;
}

export type PieceState = "home" | "carried" | "dropped" | "delivered";

export interface Piece {
  id: string;
  spot: string;
  home: Vec3;
  state: PieceState;
  carrier: string | null;
  pos: Vec3;
  version: number;
  returnAt: number | null;
}

export interface TakeTicket {
  roundId: number;
  playerId: string;
  epoch: number;
  pieceId: string;
  pieceVersion: number;
  startPos: Vec3;
  startedAt: number;
  expiresAt: number;
}

export type PrankAnim = "wobble" | "fall" | "swing" | "flicker" | "snap";

export interface ObjState {
  busyUntil: number;
  fallenUntil: number;
  count: number;
  last: { anim: PrankAnim; startAt: number } | null;
}

export interface Trap {
  id: string;
  pos: Vec3;
  placedAt: number;
}

export interface Popper {
  id: string;
  from: Vec3;
  to: Vec3;
  thrownAt: number;
  landAt: number;
  popAt: number;
  roundId: number;
}

export interface Volatile {
  pos: Record<string, PosState>;
  pieces: Piece[];
  takes: Record<string, TakeTicket>;
  objects: Record<string, ObjState>;
  ghostCooldown: Record<string, number>;
  roomPrankAt: number;
  ghostDisarms: Record<string, number>;
  lastDropAt: Record<string, number>;
  traps: Trap[];
  poppers: Popper[];
  heldUntil: Record<string, number>;
  swing: { pending: { startAt: number; resolveAt: number; roundId: number; yaw: number } | null; nextAllowedAt: number };
  seq: number;
}

export function newVolatile(): Volatile {
  return {
    pos: {},
    pieces: [],
    takes: {},
    objects: {},
    ghostCooldown: {},
    roomPrankAt: -Infinity,
    ghostDisarms: {},
    lastDropAt: {},
    traps: [],
    poppers: [],
    heldUntil: {},
    swing: { pending: null, nextAllowedAt: 0 },
    seq: 0,
  };
}

/** Checkpoint row (design D4): positions plus volatile cheese state. */
export interface Checkpoint {
  at: number;
  roundId: number | null;
  pos: Record<string, [number, number, number, number, Posture]>;
  pieces: Piece[];
  lastDropAt: Record<string, number>;
}
