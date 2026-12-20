// Server sanity check for client-reported movement (design D5): speed with elapsed-time credit
// capped at 0.5 s, plus bounds. Walls are not checked on the server.
import { DISGUISE, CHEESE, MOVE } from "./constants";
import { inBounds, type Box, type GameMap, type Vec3 } from "./map";

export interface MoveLimits {
  /** Maximum horizontal speed in m/s for this player right now. */
  maxSpeed: number;
  /** Ghosts fly: vertical movement is limited by the ghost speed too. */
  flying?: boolean;
  /**
   * The new position stands on a surface at most one step-up above the old one: the physics lifts
   * a walker onto it in a single frame, so the vertical allowance covers the step whatever the
   * interval (a boarding upload can come 8 ms after the previous one; review of PR #24).
   */
  stepUp?: boolean;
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
    excessV = Math.max(0, Math.abs(next[1] - prev[1]) - Math.max(MOVE.maxVerticalSpeed * credit, limits.stepUp ? MOVE.stepUp + 0.01 : 0));
    if (excessV > budget) return { ok: false, reason: "vertical" };
  }
  const excess = Math.max(0, moved - allowed) + excessV;
  if (excess > budget) return { ok: false, reason: "speed" };
  const slack = Math.max(0, allowed - moved);
  return { ok: true, budget: Math.min(MOVE.tolerance, budget - excess + slack) };
}

export interface SpeedContext {
  disguised: boolean;
  carrying: boolean;
  held: boolean;
}

/** Maximum horizontal speed for a walking player in the given state. */
export function walkerMaxSpeed(c: SpeedContext): number {
  if (c.held) return 0;
  if (c.disguised) return MOVE.walkSpeed * DISGUISE.speedFactor;
  return c.carrying ? MOVE.walkSpeed * CHEESE.carrySpeedFactor : MOVE.walkSpeed;
}

// ---- Belts (add-halt-s-tier D6) ----------------------------------------------------------------
// The server keeps, per walker, a belt state taken only from accepted positions: "on" (the feet are
// on a belt's top face), "launched" (airborne after leaving a belt, for up to BELT_LAUNCH_MS: the
// walker keeps the belt's velocity until it lands, as the shared physics does), or none. An upload
// interval that starts "on" or "launched" is credited the belt's motion; one that starts with no
// belt state gets nothing, so boarding loses at most one interval (8 cm at 0.8 m/s and 100 ms).

/** A rider whose uploads stop this long is carried along the belt by the server. */
export const BELT_IDLE_MS = 250;
/** After a "belt" correction the server waits this long at most for the client's resync upload. */
export const BELT_SYNC_MS = 1000;
/** Step of the server's idle-rider walk (the client's 30 Hz). */
export const IDLE_STEP_MS = 1000 / 30;
/** How long a launch from a belt may last: longer than any jump or fall from a belt. */
export const BELT_LAUNCH_MS = 1200;
/** Feet within this height above a top face count as standing on it. */
const FEET = 0.05;

export interface BeltState {
  state: "on" | "launched";
  vel: [number, number];
  /** "on": the time of the position; "launched": the last accepted time on the belt. */
  since: number;
}

type BoxSource = Pick<GameMap, "boxes"> & { grid?: { near(x0: number, z0: number, x1: number, z1: number): Box[] } };
const nearBoxes = (map: BoxSource, x: number, z: number, r: number): readonly Box[] => (map.grid ? map.grid.near(x - r, z - r, x + r, z + r) : map.boxes);

/**
 * The belt box whose top face carries a body at pos: the feet within 5 cm above the top and the
 * footprint (radius r; 0 for a point such as a trap or a piece of cheese) overlapping it, the same
 * rule as the shared physics. Null when there is none.
 */
export function beltBoxAt(map: BoxSource, pos: Vec3, r = 0): Box | null {
  for (const b of nearBoxes(map, pos[0], pos[2], r + 0.05)) {
    if (!b.vel) continue;
    if (pos[1] < b.max[1] - 1e-3 || pos[1] > b.max[1] + FEET) continue;
    const cx = Math.max(b.min[0], Math.min(pos[0], b.max[0]));
    const cz = Math.max(b.min[2], Math.min(pos[2], b.max[2]));
    const d2 = (pos[0] - cx) ** 2 + (pos[2] - cz) ** 2;
    if (r > 0 ? d2 < r * r : d2 === 0) return b;
  }
  return null;
}

/** True when something within 5 cm below the feet overlaps the footprint (the walker stands). */
export function standsOnSomething(map: BoxSource, pos: Vec3, r: number): boolean {
  for (const b of nearBoxes(map, pos[0], pos[2], r)) {
    if (b.max[1] > pos[1] + 1e-3 || b.max[1] < pos[1] - FEET) continue;
    const cx = Math.max(b.min[0], Math.min(pos[0], b.max[0]));
    const cz = Math.max(b.min[2], Math.min(pos[2], b.max[2]));
    if ((pos[0] - cx) ** 2 + (pos[2] - cz) ** 2 < r * r) return true;
  }
  return pos[1] <= 1e-3;
}

/** The belt motion credited to the interval from prevAt to now (zero without a belt state). */
export function beltShift(belt: BeltState | undefined, prevAt: number, now: number): [number, number] {
  if (!belt) return [0, 0];
  const credit = Math.min(Math.max(0, now - prevAt), MOVE.maxCreditMs) / 1000;
  return [belt.vel[0] * credit, belt.vel[1] * credit];
}

/** The belt state after an accepted position at `now` (prev: the state at the previous one). */
export function nextBeltState(map: BoxSource, prev: BeltState | undefined, prevAt: number, pos: Vec3, now: number, r: number): BeltState | undefined {
  const b = beltBoxAt(map, pos, r);
  if (b) return { state: "on", vel: [b.vel![0], b.vel![1]], since: now };
  if (prev && !standsOnSomething(map, pos, r)) {
    const since = prev.state === "on" ? prevAt : prev.since;
    if (now - since <= BELT_LAUNCH_MS) return { state: "launched", vel: prev.vel, since };
  }
  return undefined;
}

/**
 * Where something carried by a belt comes to rest: 0.3 m past the belt's downstream end, on the
 * floor the belt stands on. Null when pos is not on a belt.
 */
export function beltRestPoint(map: BoxSource, pos: Vec3, r = 0): Vec3 | null {
  const b = beltBoxAt(map, pos, r);
  if (!b) return null;
  const [vx, vz] = b.vel!;
  const out: Vec3 = [pos[0], b.min[1], pos[2]];
  const gap = 0.3 + r;
  if (Math.abs(vx) >= Math.abs(vz)) out[0] = vx < 0 ? b.min[0] - gap : b.max[0] + gap;
  else out[2] = vz < 0 ? b.min[2] - gap : b.max[2] + gap;
  return out;
}

/** The server's accepted state of a walker, as far as the movement check needs it. */
export interface WalkerTrack {
  pos: Vec3;
  at: number;
  tol?: number;
  belt?: BeltState;
}

export type WalkerVerdict = { ok: true; budget: number; belt: BeltState | undefined } | Extract<MoveVerdict, { ok: false }>;

/**
 * The movement check for a walking player (the room and the tests run this one function):
 * - credit starts at the later of the previous accepted time and the end of a trap hold, so held
 *   time earns nothing even when no upload came during the hold;
 * - a belt's motion is credited from the belt state of the previous accepted position;
 * - a step up onto a surface within one step-up is allowed whatever the interval;
 * - the result carries the belt state of the new position.
 */
export function checkWalkerMove(map: Pick<GameMap, "bounds"> & BoxSource, prev: WalkerTrack, next: Vec3, now: number, opts: { maxSpeed: number; r: number; heldUntil?: number }): WalkerVerdict {
  const since = opts.heldUntil !== undefined && opts.heldUntil > prev.at ? Math.min(opts.heldUntil, now) : prev.at;
  const [bx, bz] = beltShift(prev.belt, since, now);
  const from: Vec3 = bx || bz ? [prev.pos[0] + bx, prev.pos[1], prev.pos[2] + bz] : prev.pos;
  const rise = next[1] - prev.pos[1];
  const stepUp = rise > 0 && rise <= MOVE.stepUp + 0.01 && standsOnSomething(map, next, opts.r);
  const v = checkMove(map, from, since, next, now, { maxSpeed: opts.maxSpeed, stepUp }, prev.tol ?? MOVE.tolerance);
  if (!v.ok) return v;
  return { ok: true, budget: v.budget, belt: nextBeltState(map, prev.belt, since, next, now, opts.r) };
}
