// The shared movement (rebuild-on-babylon D3): a body is a vertical cylinder of one height (no
// crouch) moving among axis-aligned boxes, with gravity, jumping, step-up and sliding along walls.
// Pure and deterministic; the client runs it for the local player, the room server for checks and
// for bots. Ghosts fly through everything inside the map bounds.
import { MOVE, type BodyDims } from "./constants";
import type { Box, Collision, Vec3 } from "./geom";

export interface Body {
  /** Feet position. */
  pos: Vec3;
  /** Vertical speed, m/s. */
  vy: number;
  onGround: boolean;
}

export interface WalkInput {
  /** Desired horizontal velocity in m/s (world axes). */
  vx: number;
  vz: number;
  jump: boolean;
}

const EPS = 1e-4;

/** Squared horizontal distance from (x, z) to the box footprint. */
function footprintDist2(b: Box, x: number, z: number): number {
  const cx = Math.max(b.min[0], Math.min(x, b.max[0]));
  const cz = Math.max(b.min[2], Math.min(z, b.max[2]));
  return (x - cx) ** 2 + (z - cz) ** 2;
}

function overlapsFootprint(b: Box, x: number, z: number, r: number): boolean {
  return footprintDist2(b, x, z) < (r - EPS) * (r - EPS);
}

/** True if a body at `pos` overlaps any box. */
export function bodyBlocked(boxes: readonly Box[], pos: Vec3, dims: BodyDims): boolean {
  for (const b of boxes) {
    if (b.max[1] <= pos[1] + EPS || b.min[1] >= pos[1] + dims.height - EPS) continue;
    if (overlapsFootprint(b, pos[0], pos[2], dims.radius)) return true;
  }
  return false;
}

/** Pushes the circle at (x, z) out of the box footprint by the shortest way. */
function pushOut(b: Box, x: number, z: number, r: number): [number, number] {
  if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2]) {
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

/** Highest box top under the footprint at or below `maxTop`, or null. */
export function supportBelow(boxes: readonly Box[], x: number, z: number, r: number, maxTop: number): number | null {
  let best: number | null = null;
  for (const b of boxes) {
    if (b.max[1] > maxTop + EPS || !overlapsFootprint(b, x, z, r)) continue;
    if (best === null || b.max[1] > best) best = b.max[1];
  }
  return best;
}

function clampBounds(map: Collision, p: Vec3, r: number): void {
  const { min, max } = map.bounds;
  p[0] = Math.max(min[0] + r, Math.min(max[0] - r, p[0]));
  p[2] = Math.max(min[2] + r, Math.min(max[2] - r, p[2]));
  p[1] = Math.max(min[1], Math.min(max[1], p[1]));
}

/**
 * Advances a walking body by `dt` seconds (normally MOVE.dt). Returns a new body. Horizontal motion
 * runs in substeps of at most half the radius; a box no higher than the step-up is climbed, anything
 * else pushes the body out along the shortest way, so walls slide.
 */
export function step(body: Body, input: WalkInput, dt: number, map: Collision, dims: BodyDims): Body {
  const r = dims.radius;
  const h = dims.height;
  const boxes = map.boxes;
  const pos: Vec3 = [body.pos[0], body.pos[1], body.pos[2]];
  let vy = body.vy;
  let onGround = body.onGround;

  if (input.jump && onGround) {
    vy = MOVE.jumpSpeed;
    onGround = false;
  }

  const mx = input.vx * dt;
  const mz = input.vz * dt;
  const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / (r * 0.5)));
  for (let i = 0; i < steps; i++) {
    pos[0] += mx / steps;
    pos[2] += mz / steps;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const b of boxes) {
        if (b.max[1] <= pos[1] + EPS || b.min[1] >= pos[1] + h - EPS) continue;
        if (!overlapsFootprint(b, pos[0], pos[2], r)) continue;
        const rise = b.max[1] - pos[1];
        if (rise <= MOVE.stepUp && vy <= 0.01 && !bodyBlocked(boxes, [pos[0], b.max[1], pos[2]], dims)) {
          pos[1] = b.max[1];
          onGround = true;
          vy = 0;
        } else {
          [pos[0], pos[2]] = pushOut(b, pos[0], pos[2], r);
        }
        moved = true;
      }
      if (!moved) break;
    }
    clampBounds(map, pos, r);
  }

  const wasOnGround = onGround;
  vy = Math.max(-MOVE.maxFallSpeed, vy - MOVE.gravity * dt);
  const newY = pos[1] + vy * dt;
  if (vy <= 0) {
    // Landing, or staying glued to the floor when walking down a step no higher than step-up.
    const support = supportBelow(boxes, pos[0], pos[2], r, pos[1]);
    const snap = wasOnGround ? MOVE.stepUp : 0;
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
    } else pos[1] = newY;
    onGround = false;
  }
  clampBounds(map, pos, r);
  if (pos[1] <= map.bounds.min[1]) {
    vy = 0;
    onGround = true;
  }
  return { pos, vy, onGround };
}

/** Runs `step` for `seconds` in fixed MOVE.dt steps with the same input (jump only on the first). */
export function simulate(body: Body, input: WalkInput, seconds: number, map: Collision, dims: BodyDims): Body {
  let b = body;
  const n = Math.round(seconds / MOVE.dt);
  for (let i = 0; i < n; i++) b = step(b, i === 0 ? input : { ...input, jump: false }, MOVE.dt, map, dims);
  return b;
}

/** Ghost free flight: passes through geometry, clamped to the map bounds and the ghost speed. */
export function stepGhost(pos: Vec3, vel: Vec3, dt: number, map: Collision): Vec3 {
  const speed = Math.hypot(vel[0], vel[1], vel[2]);
  const k = speed > MOVE.ghostSpeed ? MOVE.ghostSpeed / speed : 1;
  const p: Vec3 = [pos[0] + vel[0] * k * dt, pos[1] + vel[1] * k * dt, pos[2] + vel[2] * k * dt];
  const { min, max } = map.bounds;
  for (let i = 0; i < 3; i++) p[i] = Math.max(min[i]!, Math.min(max[i]!, p[i]!));
  return p;
}
