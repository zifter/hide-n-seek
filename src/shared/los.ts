// Line of sight and rays against the map boxes (rebuild-on-babylon D3): the camera pull-in, the net
// check on the server and bot sight all use these.
import type { Box, Vec3 } from "./geom";

const EPS = 1e-6;

/** Entry fraction in [0, 1] of the segment a→b into the box interior, or null if it misses. */
export function segmentBoxEntry(a: Vec3, b: Vec3, box: Box): number | null {
  let tmin = 0;
  let tmax = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i]! - a[i]!;
    const lo = box.min[i]!;
    const hi = box.max[i]!;
    if (Math.abs(d) < EPS) {
      if (a[i]! <= lo || a[i]! >= hi) return null;
    } else {
      let t1 = (lo - a[i]!) / d;
      let t2 = (hi - a[i]!) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmax - tmin <= EPS) return null;
    }
  }
  return tmin;
}

/** True if some box blocks the segment a→b. Touching a face does not block. */
export function segmentBlocked(a: Vec3, b: Vec3, boxes: readonly Box[]): boolean {
  for (const box of boxes) if (segmentBoxEntry(a, b, box) !== null) return true;
  return false;
}

/** Line of sight between two points: nothing in between. */
export function lineOfSight(a: Vec3, b: Vec3, boxes: readonly Box[]): boolean {
  return !segmentBlocked(a, b, boxes);
}

/** Fraction of a→b travelled before the first box, 1 if clear (camera pull-in). */
export function firstHitFraction(a: Vec3, b: Vec3, boxes: readonly Box[]): number {
  let best = 1;
  for (const box of boxes) {
    const t = segmentBoxEntry(a, b, box);
    if (t !== null && t < best) best = t;
  }
  return best;
}

/** Distance along a ray from `origin` in `dir` (need not be unit) to the first box, up to `maxDist`. */
export function rayDistance(origin: Vec3, dir: Vec3, maxDist: number, boxes: readonly Box[]): number {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const end: Vec3 = [origin[0] + (dir[0] / len) * maxDist, origin[1] + (dir[1] / len) * maxDist, origin[2] + (dir[2] / len) * maxDist];
  return firstHitFraction(origin, end, boxes) * maxDist;
}
