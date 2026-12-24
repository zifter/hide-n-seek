// The shared movement (rebuild-on-babylon D3): a body is an upright cylinder of one height (no
// crouch; the design's "capsule" with flat ends, so bodies stand on box edges) moving among axis-aligned boxes, with gravity, jumping, step-up and sliding along walls.
// Pure and deterministic; the client runs it for the local player, the room server for checks and
// for bots. Ghosts fly through everything inside the map bounds.
import { BODY, MOVE, type BodyDims } from "./constants";
import type { Box, Collision, Vec3 } from "./geom";
import { nearestIn } from "./ghost-space";
import { segmentBlocked } from "./los";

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

/** Keeps a body inside the map bounds; the top of the bounds is a ceiling for the head. */
function clampBounds(map: Collision, p: Vec3, dims: BodyDims): void {
  const { min, max } = map.bounds;
  const r = dims.radius;
  p[0] = Math.max(min[0] + r, Math.min(max[0] - r, p[0]));
  p[2] = Math.max(min[2] + r, Math.min(max[2] - r, p[2]));
  p[1] = Math.max(min[1], Math.min(max[1] - dims.height, p[1]));
}

/** Whether a body fits at `pos`: no box overlap and the head under the top of the bounds. */
function fits(map: Collision, pos: Vec3, dims: BodyDims): boolean {
  return pos[1] + dims.height <= map.bounds.max[1] + EPS && !bodyBlocked(map.boxes, pos, dims);
}

/** So far a body is moved at most, and in steps of this, m. */
const FIT_REACH = 4;
const FIT_STEP = 0.1;

/** The nearest place to stand for a body that is inside something at `pos`, on this side of the walls; null if there is none near. `allowed` can rule places out. */
export function nearestFit(map: Collision, pos: Vec3, dims: BodyDims, allowed: (p: Vec3) => boolean = () => true): Vec3 | null {
  const around = map.boxes.filter((b) => !bodyBlocked([b], pos, dims));
  const eye = (p: Vec3): Vec3 => [p[0], p[1] + dims.height / 2, p[2]];
  const { min, max } = map.bounds;
  let best: Vec3 | null = null;
  let far = Infinity;
  for (let r = FIT_STEP; r <= Math.min(FIT_REACH, far); r += FIT_STEP)
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      const [x, z] = [pos[0] + r * Math.sin(a), pos[2] + r * Math.cos(a)];
      if (x < min[0] + dims.radius || x > max[0] - dims.radius || z < min[2] + dims.radius || z > max[2] - dims.radius) continue;
      const p: Vec3 = [x, supportBelow(map.boxes, x, z, dims.radius, pos[1] + MOVE.stepUp) ?? min[1], z];
      const d = Math.hypot(r, p[1] - pos[1]);
      if (d >= far || !fits(map, p, dims) || segmentBlocked(eye(pos), eye(p), around) || !allowed(p)) continue;
      [best, far] = [p, d];
    }
  return best;
}

/**
 * Moves the body horizontally by (dx, dz) from `pos` and resolves contacts: a grounded body climbs
 * a box no higher than the step-up, anything else pushes it out along the shortest way, so walls
 * slide. Returns the new position, or null if the body would still overlap something (a gap
 * narrower than the body, or pushes that undo each other).
 */
function moveAndResolve(map: Collision, dims: BodyDims, from: Vec3, dx: number, dz: number, grounded: boolean): { pos: Vec3; stepped: boolean } | null {
  const r = dims.radius;
  const h = dims.height;
  const pos: Vec3 = [from[0] + dx, from[1], from[2] + dz];
  let stepped = false;
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const b of map.boxes) {
      if (b.max[1] <= pos[1] + EPS || b.min[1] >= pos[1] + h - EPS) continue;
      if (!overlapsFootprint(b, pos[0], pos[2], r)) continue;
      const rise = b.max[1] - pos[1];
      if (grounded && rise <= MOVE.stepUp + EPS && fits(map, [pos[0], b.max[1], pos[2]], dims)) {
        pos[1] = b.max[1];
        stepped = true;
      } else {
        [pos[0], pos[2]] = pushOut(b, pos[0], pos[2], r);
      }
      moved = true;
    }
    if (!moved) break;
  }
  clampBounds(map, pos, dims);
  return fits(map, pos, dims) ? { pos, stepped } : null;
}

/**
 * Advances a walking body by `dt` seconds (normally MOVE.dt). Returns a new body. The body is an
 * upright cylinder (design D3). Horizontal motion runs in substeps of at most half the radius; a
 * substep that cannot be resolved is retried along each axis alone and otherwise dropped, so a body
 * never ends inside a box or squeezes through a gap narrower than itself. Only a grounded body steps
 * up; an airborne one lands only by coming down onto a top.
 */
export function step(body: Body, input: WalkInput, dt: number, map: Collision, dims: BodyDims): Body {
  const h = dims.height;
  const boxes = map.boxes;
  let pos: Vec3 = [body.pos[0], body.pos[1], body.pos[2]];
  let vy = body.vy;
  let onGround = body.onGround;

  if (input.jump && onGround) {
    vy = MOVE.jumpSpeed;
    onGround = false;
  }

  const mx = input.vx * dt;
  const mz = input.vz * dt;
  const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / (dims.radius * 0.5)));
  for (let i = 0; i < steps; i++) {
    const dx = mx / steps;
    const dz = mz / steps;
    const next = moveAndResolve(map, dims, pos, dx, dz, onGround) ?? moveAndResolve(map, dims, pos, dx, 0, onGround) ?? moveAndResolve(map, dims, pos, 0, dz, onGround);
    if (!next) break;
    pos = next.pos;
    if (next.stepped) vy = 0;
  }

  const wasOnGround = onGround;
  vy = Math.max(-MOVE.maxFallSpeed, vy - MOVE.gravity * dt);
  const newY = pos[1] + vy * dt;
  if (vy <= 0) {
    // Landing, or staying on the floor when walking down a step no higher than the step-up.
    const support = supportBelow(boxes, pos[0], pos[2], dims.radius, pos[1]);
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
    let ceiling = map.bounds.max[1];
    for (const b of boxes) {
      if (b.min[1] < pos[1] + h - EPS || b.min[1] > newY + h) continue;
      if (!overlapsFootprint(b, pos[0], pos[2], dims.radius)) continue;
      ceiling = Math.min(ceiling, b.min[1]);
    }
    if (newY + h >= ceiling) {
      pos[1] = ceiling - h;
      vy = 0;
    } else pos[1] = newY;
    onGround = false;
  }
  clampBounds(map, pos, dims);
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

/**
 * The nearest place for a ghost: a little inside the outer shell, where an eye would look out of the house, and
 * never where the rooms of the house are closed.
 */
export function insideForGhost(pos: Vec3, { bounds: { min, max }, ghostSpace }: Pick<Collision, "bounds" | "ghostSpace">): Vec3 {
  if (ghostSpace) return nearestIn(ghostSpace, pos);
  const r = BODY.ghostRadius;
  return pos.map((v, i) => Math.max(min[i]! + r, Math.min(max[i]! - r, v))) as Vec3;
}

/** Where the ghost of a mouse begins that was caught at `pos`: a little above it, inside the flight space. */
export function ghostStart(pos: Vec3, map: Pick<Collision, "bounds" | "ghostSpace">): Vec3 {
  return insideForGhost([pos[0], pos[1] + BODY.ghostRise, pos[2]], map);
}

/** Ghost free flight: passes through geometry, clamped to the ghost speed and the inside of the map. */
export function stepGhost(pos: Vec3, vel: Vec3, dt: number, map: Collision): Vec3 {
  const speed = Math.hypot(vel[0], vel[1], vel[2]);
  const k = speed > MOVE.ghostSpeed ? MOVE.ghostSpeed / speed : 1;
  const p: Vec3 = [pos[0] + vel[0] * k * dt, pos[1] + vel[1] * k * dt, pos[2] + vel[2] * k * dt];
  return insideForGhost(p, map);
}
