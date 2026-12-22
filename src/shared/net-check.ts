// The net's swept volume and the line-of-sight rule (spec seeker-tagging), shared by the room server
// and the bots.
import { BODY, NET } from "./constants";
import type { Box, Vec3 } from "./geom";
import { lineOfSight } from "./los";

/** Net origin: on the cat's body axis at chest height, never in front of the body. */
export function netOrigin(feet: Vec3): Vec3 {
  return [feet[0], feet[1] + BODY.cat.height * NET.chestFraction, feet[2]];
}

/** Five sample points of a mouse's body: head, centre, left, right (seen from `from`) and feet. */
export function mouseSamples(feet: Vec3, from: Vec3): Vec3[] {
  const r = BODY.mouse.radius * 0.9;
  const h = BODY.mouse.height;
  let dx = feet[0] - from[0];
  let dz = feet[2] - from[2];
  const d = Math.hypot(dx, dz) || 1;
  dx /= d;
  dz /= d;
  // Perpendicular in the ground plane.
  const px = -dz * r;
  const pz = dx * r;
  const mid = feet[1] + h / 2;
  return [
    [feet[0], feet[1] + h * 0.9, feet[2]],
    [feet[0], mid, feet[2]],
    [feet[0] + px, mid, feet[2] + pz],
    [feet[0] - px, mid, feet[2] - pz],
    [feet[0], feet[1] + 0.03, feet[2]],
  ];
}

/** Sample points of a disguised mouse's body, the object's box: centre, top, foot and the corners. */
export function boxSamples(b: Box): Vec3[] {
  const at = (i: number, k: number) => (b.min[i]! + b.max[i]!) / 2 + ((b.max[i]! - b.min[i]!) / 2) * k;
  const out: Vec3[] = [[at(0, 0), at(1, 0), at(2, 0)], [at(0, 0), at(1, 0.9), at(2, 0)], [at(0, 0), at(1, -0.8), at(2, 0)]];
  for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) out.push([at(0, x), at(1, 0.5), at(2, z)]);
  return out;
}

/**
 * Whether a point is inside the swept volume of a swing from `cat` facing `yaw`, with tolerances.
 * `slack` widens it by the size of the body around the sample points.
 */
export function inSweep(cat: Vec3, yaw: number, p: Vec3, tolerant: boolean, slack: number = BODY.mouse.radius): boolean {
  const reach = NET.reach + (tolerant ? NET.reachTolerance : 0) + slack;
  const half = ((NET.halfAngleDeg + (tolerant ? NET.angleToleranceDeg : 0)) * Math.PI) / 180;
  const dx = p[0] - cat[0];
  const dz = p[2] - cat[2];
  const dy = p[1] - cat[1];
  if (dy < NET.heightMin || dy > NET.heightMax) return false;
  const dist = Math.hypot(dx, dz);
  if (dist > reach) return false;
  if (dist < BODY.cat.radius + slack) return true;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cos = (dx * fx + dz * fz) / dist;
  // A body point this close to the cone's edge still counts.
  const widen = Math.asin(Math.min(1, slack / dist));
  return Math.acos(Math.max(-1, Math.min(1, cos))) <= half + widen;
}

/**
 * Whether a swing catches a mouse standing at `mouse`: some sample point of its body is in the
 * swept volume and seen from the net origin past the map boxes.
 */
export function swingCatches(cat: Vec3, yaw: number, mouse: Vec3, boxes: readonly Box[], tolerant = true): boolean {
  const origin = netOrigin(cat);
  for (const s of mouseSamples(mouse, cat)) if (inSweep(cat, yaw, s, tolerant) && lineOfSight(origin, s, boxes)) return true;
  return false;
}

/** Whether a swing catches a disguised mouse: the same test on the object's box. */
export function swingCatchesBox(cat: Vec3, yaw: number, object: Box, boxes: readonly Box[], tolerant = true): boolean {
  const origin = netOrigin(cat);
  return boxSamples(object).some((s) => inSweep(cat, yaw, s, tolerant, 0) && lineOfSight(origin, s, boxes));
}

/** Points for a hider: one per full sixth of seeking survived, plus the bonus for surviving it all. */
export function survivalPoints(survivedMs: number, seekingMs: number, survivedToEnd: boolean): number {
  const sixths = Math.min(6, Math.floor((survivedMs * 6) / seekingMs + 1e-9));
  return sixths + (survivedToEnd ? 2 : 0);
}
