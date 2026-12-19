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

export type MoveVerdict = { ok: true } | { ok: false; reason: "speed" | "bounds" | "vertical" | "frozen" };

export function checkMove(
  map: Pick<GameMap, "bounds">,
  prev: Vec3,
  prevAt: number,
  next: Vec3,
  now: number,
  limits: MoveLimits,
): MoveVerdict {
  if (!inBounds(map as GameMap, next)) return { ok: false, reason: "bounds" };
  const credit = Math.min(Math.max(0, now - prevAt), MOVE.maxCreditMs) / 1000;
  if (limits.maxSpeed <= 0) {
    const d = Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
    return d <= 0.05 ? { ok: true } : { ok: false, reason: "frozen" };
  }
  const horizontal = Math.hypot(next[0] - prev[0], next[2] - prev[2]);
  if (limits.flying) {
    const d = Math.hypot(horizontal, next[1] - prev[1]);
    return d <= limits.maxSpeed * credit + MOVE.tolerance ? { ok: true } : { ok: false, reason: "speed" };
  }
  if (horizontal > limits.maxSpeed * credit + MOVE.tolerance) return { ok: false, reason: "speed" };
  if (Math.abs(next[1] - prev[1]) > MOVE.maxVerticalSpeed * credit + MOVE.verticalTolerance) return { ok: false, reason: "vertical" };
  return { ok: true };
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
