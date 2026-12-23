// Line of sight and rays against the map boxes (rebuild-on-babylon D3): the camera pull-in, the net
// check on the server and bot sight all use these.
import type { Box, Vec3 } from "./geom";

const EPS = 1e-6;

/**
 * How the segment a→b meets a box, as fractions along it: `interior` when it passes through the
 * inside, `face` when it only slides along one face (its plane is that face: axis and side), or
 * null when it misses or only touches an edge.
 */
type Contact = { t0: number; t1: number; face: null } | { t0: number; t1: number; face: { axis: number; value: number; side: -1 | 1 } };

function contact(a: Vec3, b: Vec3, box: Box): Contact | null {
  let t0 = 0;
  let t1 = 1;
  let face: { axis: number; value: number; side: -1 | 1 } | null = null;
  for (let i = 0; i < 3; i++) {
    const d = b[i]! - a[i]!;
    const lo = box.min[i]!;
    const hi = box.max[i]!;
    if (Math.abs(d) < EPS) {
      const on = Math.abs(a[i]! - lo) < EPS ? -1 : Math.abs(a[i]! - hi) < EPS ? 1 : 0;
      if (on !== 0) {
        if (face) return null; // along an edge
        face = { axis: i, value: on < 0 ? lo : hi, side: on };
      } else if (a[i]! < lo || a[i]! > hi) return null;
    } else {
      let ta = (lo - a[i]!) / d;
      let tb = (hi - a[i]!) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t1 - t0 <= EPS) return null;
    }
  }
  return { t0, t1, face };
}

/**
 * Fraction in [0, 1] where a→b first enters solid map, or null if it stays clear. Sliding along an
 * exposed face is clear; sliding along a seam where two boxes touch face to face is solid.
 */
export function firstHit(a: Vec3, b: Vec3, boxes: readonly Box[]): number | null {
  let best: number | null = null;
  const faces: Contact[] = [];
  for (const box of boxes) {
    if (box.bars) continue;
    const c = contact(a, b, box);
    if (!c) continue;
    if (!c.face) {
      if (best === null || c.t0 < best) best = c.t0;
      continue;
    }
    for (const o of faces) {
      const f = o.face!;
      if (f.axis !== c.face.axis || Math.abs(f.value - c.face.value) > EPS || f.side === c.face.side) continue;
      const t0 = Math.max(o.t0, c.t0);
      if (Math.min(o.t1, c.t1) - t0 > EPS && (best === null || t0 < best)) best = t0;
    }
    faces.push(c);
  }
  return best;
}

/** True if solid map blocks the segment a→b. */
export function segmentBlocked(a: Vec3, b: Vec3, boxes: readonly Box[]): boolean {
  return firstHit(a, b, boxes) !== null;
}

/** Line of sight between two points: nothing solid in between. */
export function lineOfSight(a: Vec3, b: Vec3, boxes: readonly Box[]): boolean {
  return firstHit(a, b, boxes) === null;
}

/** Fraction of a→b travelled before the first box, 1 if clear (camera pull-in). */
export function firstHitFraction(a: Vec3, b: Vec3, boxes: readonly Box[]): number {
  return firstHit(a, b, boxes) ?? 1;
}

/** Distance along a ray from `origin` in `dir` (need not be unit) to the first box, up to `maxDist`. */
export function rayDistance(origin: Vec3, dir: Vec3, maxDist: number, boxes: readonly Box[]): number {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const end: Vec3 = [origin[0] + (dir[0] / len) * maxDist, origin[1] + (dir[1] / len) * maxDist, origin[2] + (dir[2] / len) * maxDist];
  return firstHitFraction(origin, end, boxes) * maxDist;
}
