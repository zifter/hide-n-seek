// Line of sight and the net sweep (design D6).
import { NET, PROP_SIZE, type BodyDims, type PropKind } from "./constants";
import type { Box, Vec3 } from "./map";
import { Broadphase } from "./level/broadphase";

/** Brute-force box list or a broadphase grid (redesign-house-level D12). */
export type Colliders = readonly Box[] | Broadphase;

function along(a: Vec3, b: Vec3, src: Colliders): readonly Box[] {
  return src instanceof Broadphase ? src.alongSegment(a, b) : src;
}
import { bodyHeight, forward } from "./physics";
import type { Posture } from "./constants";

const EPS = 1e-6;

/** True if the segment a→b passes through the interior of the box. */
export function segmentHitsBox(a: Vec3, b: Vec3, box: Box): boolean {
  let tmin = 0;
  let tmax = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i]! - a[i]!;
    const lo = box.min[i]!;
    const hi = box.max[i]!;
    if (Math.abs(d) < EPS) {
      if (a[i]! <= lo || a[i]! >= hi) return false;
    } else {
      let t1 = (lo - a[i]!) / d;
      let t2 = (hi - a[i]!) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmax - tmin <= EPS) return false;
    }
  }
  return tmax - tmin > EPS;
}

export function segmentBlocked(a: Vec3, b: Vec3, src: Colliders): boolean {
  for (const box of along(a, b, src)) if (segmentHitsBox(a, b, box)) return true;
  return false;
}

/** Distance along a→b to the first box hit, as a fraction in [0, 1], or 1 if clear. */
export function firstHitFraction(a: Vec3, b: Vec3, src: Colliders): number {
  let best = 1;
  for (const box of along(a, b, src)) {
    let tmin = 0;
    let tmax = 1;
    let ok = true;
    for (let i = 0; i < 3 && ok; i++) {
      const d = b[i]! - a[i]!;
      const lo = box.min[i]!;
      const hi = box.max[i]!;
      if (Math.abs(d) < EPS) {
        if (a[i]! <= lo || a[i]! >= hi) ok = false;
      } else {
        let t1 = (lo - a[i]!) / d;
        let t2 = (hi - a[i]!) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmax - tmin <= EPS) ok = false;
      }
    }
    if (ok && tmin < best) best = tmin;
  }
  return best;
}

/** Net origin: on the seeker's capsule axis at chest height, never in front of the body. */
export function netOrigin(pos: Vec3, dims: BodyDims, posture: Posture): Vec3 {
  return [pos[0], pos[1] + bodyHeight(dims, posture) * NET.chestFraction, pos[2]];
}

/**
 * Five body sample points of a hider's capsule: head, center, left, right, feet. Left and right
 * are taken perpendicular to the line from the viewer to the hider.
 */
export function capsuleSamples(pos: Vec3, radius: number, height: number, from: Vec3): Vec3[] {
  let dx = pos[0] - from[0];
  let dz = pos[2] - from[2];
  const d = Math.hypot(dx, dz) || 1;
  dx /= d;
  dz /= d;
  const px = -dz * radius;
  const pz = dx * radius;
  const cy = pos[1] + height / 2;
  return [
    [pos[0], pos[1] + height - 0.02, pos[2]],
    [pos[0], cy, pos[2]],
    [pos[0] + px, cy, pos[2] + pz],
    [pos[0] - px, cy, pos[2] - pz],
    [pos[0], pos[1] + 0.03, pos[2]],
  ];
}

/** Five sample points of a prop box (bottom center at pos): center, top, two corners, bottom. */
export function propSamples(pos: Vec3, kind: PropKind, yaw: number): Vec3[] {
  const [sx, sy, sz] = PROP_SIZE[kind];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const corner = (ox: number, oz: number, y: number): Vec3 => [pos[0] + ox * c + oz * s, y, pos[2] - ox * s + oz * c];
  return [
    [pos[0], pos[1] + sy / 2, pos[2]],
    [pos[0], pos[1] + sy - 0.005, pos[2]],
    corner(sx / 2 - 0.005, sz / 2 - 0.005, pos[1] + sy / 2),
    corner(-(sx / 2 - 0.005), -(sz / 2 - 0.005), pos[1] + sy / 2),
    [pos[0], pos[1] + 0.01, pos[2]],
  ];
}

export interface SweepSeeker {
  pos: Vec3;
  yaw: number;
  dims: BodyDims;
  posture: Posture;
}

export interface SweepTarget {
  id: string;
  samples: Vec3[];
}

/** True if the point is inside the swept volume (with latency tolerance). */
export function inSweptVolume(seeker: SweepSeeker, p: Vec3, tolerance = true): boolean {
  const reach = NET.reach + (tolerance ? NET.reachTolerance : 0);
  const half = ((NET.halfAngleDeg + (tolerance ? NET.angleToleranceDeg : 0)) * Math.PI) / 180;
  const dx = p[0] - seeker.pos[0];
  const dz = p[2] - seeker.pos[2];
  const dist = Math.hypot(dx, dz);
  const dy = p[1] - seeker.pos[1];
  if (dy < NET.heightMin || dy > NET.heightMax) return false;
  if (dist > reach) return false;
  if (dist < 1e-3) return true;
  const [fx, fz] = forward(seeker.yaw);
  const cos = (dx * fx + dz * fz) / dist;
  return cos >= Math.cos(half) - 1e-9;
}

/**
 * Returns ids of every target with at least one sample inside the swept volume and a clear line
 * from the net origin to that same sample.
 */
export function sweep(seeker: SweepSeeker, targets: readonly SweepTarget[], boxes: Colliders): string[] {
  const origin = netOrigin(seeker.pos, seeker.dims, seeker.posture);
  const caught: string[] = [];
  for (const t of targets) {
    for (const p of t.samples) {
      if (inSweptVolume(seeker, p) && !segmentBlocked(origin, p, boxes)) {
        caught.push(t.id);
        break;
      }
    }
  }
  return caught;
}
