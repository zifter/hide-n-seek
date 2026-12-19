// Grid path planner over the shared map (dev tooling for scripted browser checks and bots).
// Plans on one floor level: cells of `step` meters where a body of `dims` fits standing.
import type { BodyDims } from "../src/shared/constants";
import type { GameMap, Vec3 } from "../src/shared/map";
import { bodyBlocked } from "../src/shared/physics";

export function planPath(map: GameMap, dims: BodyDims, from: Vec3, to: Vec3, step = 0.25): [number, number][] | null {
  const { min, max } = map.bounds;
  const y = Math.max(from[1], to[1] - 0.05) + 0.01; // clear of floor-level boxes (house floor vs garden ground)
  const nx = Math.floor((max[0] - min[0]) / step);
  const nz = Math.floor((max[2] - min[2]) / step);
  const idx = (i: number, k: number) => k * nx + i;
  const cell = (x: number, z: number) => [Math.round((x - min[0]) / step), Math.round((z - min[2]) / step)] as const;
  const center = (i: number, k: number): Vec3 => [min[0] + i * step, y, min[2] + k * step];
  const free = new Map<number, boolean>();
  const isFree = (i: number, k: number) => {
    if (i < 1 || k < 1 || i >= nx - 1 || k >= nz - 1) return false;
    const key = idx(i, k);
    let f = free.get(key);
    if (f === undefined) {
      f = !bodyBlocked(map.boxes, center(i, k), dims.radius + 0.05, dims.height);
      free.set(key, f);
    }
    return f;
  };
  const [si, sk] = cell(from[0], from[2]);
  const [ti, tk] = cell(to[0], to[2]);
  const prev = new Map<number, number>();
  const queue: [number, number][] = [[si, sk]];
  prev.set(idx(si, sk), -1);
  while (queue.length) {
    const [i, k] = queue.shift()!;
    if (Math.abs(i - ti) <= 2 && Math.abs(k - tk) <= 2) {
      const path: [number, number][] = [];
      let cur = idx(i, k);
      while (cur !== -1) {
        const ci = cur % nx;
        const ck = Math.floor(cur / nx);
        const c = center(ci, ck);
        path.unshift([c[0], c[2]]);
        cur = prev.get(cur)!;
      }
      return path.filter((_, n) => n % 3 === 0 || n === path.length - 1);
    }
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di;
      const b = k + dk;
      const key = idx(a, b);
      if (prev.has(key) || !isFree(a, b)) continue;
      prev.set(key, idx(i, k));
      queue.push([a, b]);
    }
  }
  return null;
}
