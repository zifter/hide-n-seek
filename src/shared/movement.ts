// Server sanity check for client-reported movement (design D5): speed with elapsed-time credit
// capped at 0.5 s, plus bounds. Walls are not checked on the server.
import { DISGUISE, CHEESE, MOVE, Posture } from "./constants";
import { inBounds, type GameMap, type Vec3 } from "./map";

export interface MoveLimits {
  /** Maximum horizontal speed in m/s for this player right now. */
  maxSpeed: number;
  /** Ghosts fly: vertical movement is limited by the ghost speed too. */
  flying?: boolean;
}

export type MoveVerdict = { ok: true; budget: number } | { ok: false; reason: "speed" | "bounds" | "vertical" | "frozen" };

/**
 * Checks a reported move against the speed allowed for the elapsed time (credit capped at
 * 0.5 s) and the bounds. Latency slack comes from ONE tolerance budget per player (a distance
 * token bucket, at most MOVE.tolerance): a move beyond the allowance spends it, a move short of
 * the allowance refills it. Spending it on every message therefore cannot add speed.
 * Returns the new budget on success.
 */
export function checkMove(
  map: Pick<GameMap, "bounds">,
  prev: Vec3,
  prevAt: number,
  next: Vec3,
  now: number,
  limits: MoveLimits,
  budget: number = MOVE.tolerance,
): MoveVerdict {
  if (!inBounds(map as GameMap, next)) return { ok: false, reason: "bounds" };
  const credit = Math.min(Math.max(0, now - prevAt), MOVE.maxCreditMs) / 1000;
  if (limits.maxSpeed <= 0) {
    const d = Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
    return d <= 0.05 ? { ok: true, budget } : { ok: false, reason: "frozen" };
  }
  const horizontal = Math.hypot(next[0] - prev[0], next[2] - prev[2]);
  let allowed: number;
  let moved: number;
  let excessV = 0;
  if (limits.flying) {
    allowed = limits.maxSpeed * credit;
    moved = Math.hypot(horizontal, next[1] - prev[1]);
  } else {
    allowed = limits.maxSpeed * credit;
    moved = horizontal;
    excessV = Math.max(0, Math.abs(next[1] - prev[1]) - MOVE.maxVerticalSpeed * credit);
    if (excessV > budget) return { ok: false, reason: "vertical" };
  }
  const excess = Math.max(0, moved - allowed) + excessV;
  if (excess > budget) return { ok: false, reason: "speed" };
  const slack = Math.max(0, allowed - moved);
  return { ok: true, budget: Math.min(MOVE.tolerance, budget - excess + slack) };
}

export interface SpeedContext {
  posture: Posture;
  prevPosture: Posture;
  disguised: boolean;
  carrying: boolean;
  held: boolean;
}

/** Maximum horizontal speed for a walking player in the given state. */
export function walkerMaxSpeed(c: SpeedContext): number {
  if (c.held) return 0;
  if (c.disguised) return MOVE.walkSpeed * DISGUISE.speedFactor;
  const crouchOnly = c.posture === Posture.crouching && c.prevPosture === Posture.crouching;
  const base = crouchOnly ? MOVE.crouchSpeed : MOVE.walkSpeed;
  return c.carrying ? base * CHEESE.carrySpeedFactor : base;
}
