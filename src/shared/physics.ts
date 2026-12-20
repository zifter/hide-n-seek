// Capsule-vs-AABB movement for walking players and free flight for ghosts (design D7).
// The player body is a vertical capsule approximated as a cylinder of `radius` from the feet
// (`pos`) up to the current height. Boxes are axis-aligned. Pure and deterministic.
import { MOVE, Posture, type BodyDims } from "./constants";
import type { Box, GameMap, Vec3 } from "./map";
import type { Broadphase } from "./level/broadphase";

export interface WalkerState {
  pos: Vec3;
  vy: number;
  posture: Posture;
  onGround: boolean;
  /**
   * Horizontal velocity carried from a belt (add-halt-s-tier D6): the belt's surface velocity while
   * standing on it, kept after a jump or a fall from it until the walker lands. Absent otherwise.
   */
  carry?: [number, number];
}

/**
 * Surface velocity of a belt the walker stands on: a box with a velocity whose top face is at the
 * walker's feet and overlaps its footprint (the same support rule as standing), or null. A walker
 * whose footprint still rests on a belt's lip is carried until it leaves it (review of PR #24).
 */
export function supportVelocity(boxes: readonly Box[], x: number, z: number, y: number, r: number): [number, number] | null {
  for (const b of boxes) {
    if (!b.vel || Math.abs(b.max[1] - y) > 1e-3) continue;
    if (overlapsFootprint(b, x, z, r)) return b.vel;
  }
  return null;
}

export interface WalkInput {
  /** Desired horizontal velocity in m/s (world axes). */
  vx: number;
  vz: number;
  jump: boolean;
}

export interface WalkOptions {
  /** Extra obstacles, e.g. other disguises and real props for a disguised hider. */
  extra?: readonly Box[];
  /** Disallow jumping (disguised, carrying, held). */
  noJump?: boolean;
}

const EPS = 1e-4;

export function forward(yaw: number): [number, number] {
  return [-Math.sin(yaw), -Math.cos(yaw)];
}

/** Body height: one height per body (crouching was removed, remove-crouch). */
export function bodyHeight(dims: BodyDims): number {
  return dims.height;
}

/** Squared horizontal distance from (x, z) to the box footprint. */
function footprintDist2(b: Box, x: number, z: number): number {
  const cx = Math.max(b.min[0], Math.min(x, b.max[0]));
  const cz = Math.max(b.min[2], Math.min(z, b.max[2]));
  return (x - cx) ** 2 + (z - cz) ** 2;
}

function overlapsFootprint(b: Box, x: number, z: number, r: number): boolean {
  return footprintDist2(b, x, z) < (r - EPS) * (r - EPS);
}

/** True if a cylinder at `pos` with radius r and height h overlaps any box. */
export function bodyBlocked(boxes: readonly Box[], pos: Vec3, r: number, h: number): boolean {
  for (const b of boxes) {
    if (b.max[1] <= pos[1] + EPS || b.min[1] >= pos[1] + h - EPS) continue;
    if (overlapsFootprint(b, pos[0], pos[2], r)) return true;
  }
  return false;
}

/** Pushes the circle at (x, z) out of the box footprint; returns the corrected position. */
function pushOut(b: Box, x: number, z: number, r: number): [number, number] {
  const inside = x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2];
  if (inside) {
    const dl = x - b.min[0];
    const dr = b.max[0] - x;
    const db = z - b.min[2];
    const df = b.max[2] - z;
    const m = Math.min(dl, dr, db, df);
    if (m === dl) return [b.min[0] - r, z];
    if (m === dr) return [b.max[0] + r, z];
    if (m === db) return [x, b.min[2] - r];
    return [x, b.max[2] + r];
  }
  const cx = Math.max(b.min[0], Math.min(x, b.max[0]));
  const cz = Math.max(b.min[2], Math.min(z, b.max[2]));
  const dx = x - cx;
  const dz = z - cz;
  const d = Math.hypot(dx, dz) || 1;
  return [cx + (dx / d) * r, cz + (dz / d) * r];
}

/** Highest box top under the footprint that is at or below `maxTop`. */
function supportBelow(boxes: readonly Box[], x: number, z: number, r: number, maxTop: number): number | null {
  let best: number | null = null;
  for (const b of boxes) {
    if (b.max[1] > maxTop + EPS) continue;
    if (!overlapsFootprint(b, x, z, r)) continue;
    if (best === null || b.max[1] > best) best = b.max[1];
  }
  return best;
}

function clampBounds(map: Pick<GameMap, "bounds">, p: Vec3, r: number): void {
  const { min, max } = map.bounds;
  p[0] = Math.max(min[0] + r, Math.min(max[0] - r, p[0]));
  p[2] = Math.max(min[2] + r, Math.min(max[2] - r, p[2]));
  p[1] = Math.max(min[1], Math.min(max[1], p[1]));
}

/** Advances a walking player by dt seconds. Returns a new state. */
/**
 * Boxes that can touch a body moving by up to `reach` from `pos`: every box with the brute-force
 * list, or the broadphase candidates (same order) when the map has a grid.
 */
function walkerBoxes(map: Pick<GameMap, "boxes"> & { grid?: Broadphase }, pos: Vec3, reach: number, extra?: readonly Box[]): readonly Box[] {
  const base = map.grid ? map.grid.near(pos[0] - reach, pos[2] - reach, pos[0] + reach, pos[2] + reach) : map.boxes;
  return extra && extra.length ? [...base, ...extra] : base;
}

export function stepWalker(
  map: Pick<GameMap, "boxes" | "bounds"> & { grid?: Broadphase },
  dims: BodyDims,
  s: WalkerState,
  input: WalkInput,
  dt: number,
  opts: WalkOptions = {},
): WalkerState {
  const r = dims.radius;
  const near = walkerBoxes(map, s.pos, r * 2 + 0.05, opts.extra);
  // A belt under the walker, or the velocity carried from one through a jump or a fall.
  const surface = s.onGround ? supportVelocity(near, s.pos[0], s.pos[2], s.pos[1], r) : (s.carry ?? null);
  const vx = input.vx + (surface ? surface[0] : 0);
  const vz = input.vz + (surface ? surface[1] : 0);
  const boxes = walkerBoxes(map, s.pos, Math.hypot(vx, vz) * dt + r * 2 + 0.05, opts.extra);
  const pos: Vec3 = [s.pos[0], s.pos[1], s.pos[2]];
  let vy = s.vy;
  let onGround = s.onGround;

  const h = dims.height;

  // Jump: only from the ground.
  if (input.jump && onGround && !opts.noJump) {
    vy = MOVE.jumpSpeed;
    onGround = false;
  }

  // Horizontal movement in substeps no longer than half the radius.
  const mx = vx * dt;
  const mz = vz * dt;
  const dist = Math.hypot(mx, mz);
  const steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
  for (let i = 0; i < steps; i++) {
    pos[0] += mx / steps;
    pos[2] += mz / steps;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of boxes) {
        if (b.max[1] <= pos[1] + EPS || b.min[1] >= pos[1] + h - EPS) continue;
        if (!overlapsFootprint(b, pos[0], pos[2], r)) continue;
        const rise = b.max[1] - pos[1];
        if (rise <= MOVE.stepUp && vy <= 0.01 && !bodyBlocked(boxes, [pos[0], b.max[1], pos[2]], r, h)) {
          pos[1] = b.max[1];
          onGround = true;
          vy = 0;
          moved = true;
          continue;
        }
        [pos[0], pos[2]] = pushOut(b, pos[0], pos[2], r);
        moved = true;
      }
      if (!moved) break;
    }
    clampBounds(map, pos, r);
  }

  // Vertical movement.
  const wasOnGround = onGround;
  vy -= MOVE.gravity * dt;
  const newY = pos[1] + vy * dt;
  if (vy <= 0) {
    const support = supportBelow(boxes, pos[0], pos[2], r, pos[1]);
    const snap = wasOnGround && vy * dt > -MOVE.stepUp ? MOVE.stepUp : 0;
    if (support !== null && support >= newY - snap) {
      pos[1] = support;
      vy = 0;
      onGround = true;
    } else {
      pos[1] = newY;
      onGround = false;
    }
  } else {
    let ceiling: number | null = null;
    for (const b of boxes) {
      if (b.min[1] < pos[1] + h - EPS || b.min[1] > newY + h) continue;
      if (!overlapsFootprint(b, pos[0], pos[2], r)) continue;
      if (ceiling === null || b.min[1] < ceiling) ceiling = b.min[1];
    }
    if (ceiling !== null) {
      pos[1] = ceiling - h;
      vy = 0;
    } else {
      pos[1] = newY;
    }
    onGround = false;
  }
  clampBounds(map, pos, r);
  if (pos[1] <= map.bounds.min[1]) {
    vy = 0;
    onGround = true;
  }

  const posture = onGround ? Posture.standing : Posture.airborne;
  // Standing: the belt under the walker (if any). Airborne: what it had when it left the ground.
  const carry = onGround ? supportVelocity(boxes, pos[0], pos[2], pos[1], r) : surface;
  return carry ? { pos, vy, posture, onGround, carry: [carry[0], carry[1]] } : { pos, vy, posture, onGround };
}

/** Ghost free flight: passes through geometry, clamped to the map bounds. */
export function stepGhost(map: Pick<GameMap, "bounds">, pos: Vec3, vel: Vec3, dt: number): Vec3 {
  const speed = Math.hypot(vel[0], vel[1], vel[2]);
  const k = speed > MOVE.ghostSpeed ? MOVE.ghostSpeed / speed : 1;
  const p: Vec3 = [pos[0] + vel[0] * k * dt, pos[1] + vel[1] * k * dt, pos[2] + vel[2] * k * dt];
  const { min, max } = map.bounds;
  for (let i = 0; i < 3; i++) p[i] = Math.max(min[i]!, Math.min(max[i]!, p[i]!));
  return p;
}
