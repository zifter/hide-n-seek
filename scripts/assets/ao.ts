// World-space ambient occlusion (rich-house-art D5): 32 cosine-weighted rays, 0.6 m max distance,
// the same falloff everywhere, against the level's collider boxes. A pure function of a world
// position and normal, so coincident vertices of different batches get the same value.
import type { Box, Vec3 } from "../../src/shared/map";

export const AO = { rays: 32, maxDistance: 0.6, offset: 0.015, floor: 0.3 } as const;

const DIRS: Vec3[] = (() => {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < AO.rays; i++) {
    const u = (i + 0.5) / AO.rays;
    const r = Math.sqrt(u);
    const phi = i * golden;
    out.push([r * Math.cos(phi), Math.sqrt(1 - u), r * Math.sin(phi)]);
  }
  return out;
})();

function basis(n: Vec3): [Vec3, Vec3] {
  const a: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let t: Vec3 = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const l = Math.hypot(...t) || 1;
  t = [t[0] / l, t[1] / l, t[2] / l];
  const b: Vec3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  return [t, b];
}

function rayBox(o: Vec3, d: Vec3, b: Box, tMax: number): number | null {
  let t0 = 0;
  let t1 = tMax;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]!) < 1e-9) {
      if (o[i]! < b.min[i]! || o[i]! > b.max[i]!) return null;
      continue;
    }
    let a = (b.min[i]! - o[i]!) / d[i]!;
    let c = (b.max[i]! - o[i]!) / d[i]!;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t1 < t0) return null;
  }
  return t0;
}

/** Strictly inside by more than 1 mm: sub-millimetre position noise never changes the result. */
const E = 1e-3;
const inside = (p: Vec3, b: Box) => p[0] > b.min[0] + E && p[0] < b.max[0] - E && p[1] > b.min[1] + E && p[1] < b.max[1] - E && p[2] > b.min[2] + E && p[2] < b.max[2] - E;

/** AO in [AO.floor, 1] for a surface point. */
export function ambientOcclusion(p: Vec3, n: Vec3, boxes: readonly Box[]): number {
  const o: Vec3 = [p[0] + n[0] * AO.offset, p[1] + n[1] * AO.offset, p[2] + n[2] * AO.offset];
  const near = boxes.filter((b) => !inside(o, b) && b.max[0] > o[0] - AO.maxDistance && b.min[0] < o[0] + AO.maxDistance && b.max[1] > o[1] - AO.maxDistance && b.min[1] < o[1] + AO.maxDistance && b.max[2] > o[2] - AO.maxDistance && b.min[2] < o[2] + AO.maxDistance);
  const [t, bt] = basis(n);
  let occ = 0;
  for (const d of DIRS) {
    const w: Vec3 = [t[0] * d[0] + n[0] * d[1] + bt[0] * d[2], t[1] * d[0] + n[1] * d[1] + bt[1] * d[2], t[2] * d[0] + n[2] * d[1] + bt[2] * d[2]];
    let best = Infinity;
    for (const b of near) {
      const hit = rayBox(o, w, b, AO.maxDistance);
      if (hit !== null && hit < best) best = hit;
    }
    if (best <= AO.maxDistance) occ += 1 - best / AO.maxDistance;
  }
  const ao = 1 - occ / AO.rays;
  return AO.floor + (1 - AO.floor) * ao;
}
