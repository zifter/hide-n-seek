// Exact free space per body (redesign-house-level D3). For every standable surface height, the
// colliders that overlap the body's vertical extent are inflated by the body radius and the plane
// is split at every inflated edge into cells. Every legal lane, however thin, is a cell, and its
// centre and inset corners are sampled; nothing depends on a sampling grid.
import type { BodyDims } from "../constants";
import type { Box, GameMap, Vec3 } from "../map";

const EPS = 1e-4;
const INSET = 0.001;
/** Cells are also split at the raw edges of boxes up to this height above the surface (they can
 * block the net or the view), and no cell is wider than MAX_CELL, so samples stay dense. */
const OCCLUDER_ABOVE = 2.5;
export const MAX_CELL = 0.5;

function subdivide(v: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < v.length; i++) {
    out.push(v[i]!);
    if (i + 1 < v.length) {
      const span = v[i + 1]! - v[i]!;
      const n = Math.ceil(span / MAX_CELL - 1e-9);
      for (let k = 1; k < n; k++) out.push(v[i]! + (span * k) / n);
    }
  }
  return out;
}

export interface Cell {
  id: number;
  y: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Centre and inset corners where the body stands free and supported. */
  samples: Vec3[];
}

export interface FreeSpace {
  dims: BodyDims;
  cells: Cell[];
}

function footDist2(b: Box, x: number, z: number): number {
  const cx = Math.max(b.min[0], Math.min(x, b.max[0]));
  const cz = Math.max(b.min[2], Math.min(z, b.max[2]));
  return (x - cx) ** 2 + (z - cz) ** 2;
}

/** The body stands free (no overlap) and supported at exactly height y at (x, z). */
export function standsAt(boxes: readonly Box[], dims: BodyDims, h: number, x: number, z: number, y: number): boolean {
  const r = dims.radius;
  const r2 = (r - EPS) * (r - EPS);
  let supported = false;
  for (const b of boxes) {
    if (b.max[1] > y + EPS && b.min[1] < y + h - EPS) {
      if (footDist2(b, x, z) < r2) return false;
    } else if (Math.abs(b.max[1] - y) <= EPS && footDist2(b, x, z) < r2) supported = true;
  }
  return supported;
}

function uniqSorted(v: number[]): number[] {
  const s = [...v].sort((a, b) => a - b);
  const out: number[] = [];
  for (const x of s) if (!out.length || x - out[out.length - 1]! > 1e-6) out.push(x);
  return out;
}

/** Every distinct box top (and the lowest floor) inside the bounds. */
export function surfaceHeights(map: Pick<GameMap, "boxes">): number[] {
  return uniqSorted(map.boxes.map((b) => Math.round(b.max[1] * 10_000) / 10_000));
}

/**
 * Free space of a body with height `h` over the whole map. Only cells
 * whose centre is free and supported are kept.
 */
export function freeSpace(map: Pick<GameMap, "boxes" | "bounds">, dims: BodyDims, h: number): FreeSpace {
  const r = dims.radius;
  const cells: Cell[] = [];
  const { min, max } = map.bounds;
  for (const y of surfaceHeights(map)) {
    const supports = map.boxes.filter((b) => Math.abs(b.max[1] - y) <= EPS);
    const blockers = map.boxes.filter((b) => b.max[1] > y + EPS && b.min[1] < y + h - EPS);
    if (!supports.length) continue;
    const rel = [...supports, ...blockers];
    const occluders = map.boxes.filter((b) => b.max[1] > y + EPS && b.min[1] < y + OCCLUDER_ABOVE);
    let sx0 = Infinity;
    let sz0 = Infinity;
    let sx1 = -Infinity;
    let sz1 = -Infinity;
    for (const b of supports) {
      sx0 = Math.min(sx0, b.min[0] - r);
      sz0 = Math.min(sz0, b.min[2] - r);
      sx1 = Math.max(sx1, b.max[0] + r);
      sz1 = Math.max(sz1, b.max[2] + r);
    }
    sx0 = Math.max(sx0, min[0] + r);
    sz0 = Math.max(sz0, min[2] + r);
    sx1 = Math.min(sx1, max[0] - r);
    sz1 = Math.min(sz1, max[2] - r);
    if (sx1 <= sx0 || sz1 <= sz0) continue;
    const xs = subdivide(uniqSorted([sx0, sx1, ...rel.flatMap((b) => [b.min[0] - r, b.max[0] + r]), ...occluders.flatMap((b) => [b.min[0], b.max[0]])].filter((x) => x >= sx0 && x <= sx1)));
    const zs = subdivide(uniqSorted([sz0, sz1, ...rel.flatMap((b) => [b.min[2] - r, b.max[2] + r]), ...occluders.flatMap((b) => [b.min[2], b.max[2]])].filter((z) => z >= sz0 && z <= sz1)));
    for (let i = 0; i + 1 < xs.length; i++) {
      const x0 = xs[i]!;
      const x1 = xs[i + 1]!;
      // Boxes relevant to this column only (cheap prefilter).
      const colRel = rel.filter((b) => b.min[0] - r < x1 && b.max[0] + r > x0);
      for (let j = 0; j + 1 < zs.length; j++) {
        const z0 = zs[j]!;
        const z1 = zs[j + 1]!;
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        if (!standsAt(colRel, dims, h, cx, cz, y)) continue;
        const ix = Math.min(INSET, (x1 - x0) / 2);
        const iz = Math.min(INSET, (z1 - z0) / 2);
        const samples: Vec3[] = [[cx, y, cz]];
        for (const [px, pz] of [
          [x0 + ix, z0 + iz],
          [x1 - ix, z0 + iz],
          [x0 + ix, z1 - iz],
          [x1 - ix, z1 - iz],
        ] as const) {
          if (standsAt(colRel, dims, h, px, pz, y)) samples.push([px, y, pz]);
        }
        cells.push({ id: cells.length, y, x0, z0, x1, z1, samples });
      }
    }
  }
  return { dims, cells };
}

/** Spatial hash of cells by 0.5 m buckets (cell rectangles). */
export class CellIndex {
  private buckets = new Map<string, Cell[]>();
  constructor(
    readonly cells: readonly Cell[],
    private size = 0.5,
  ) {
    for (const c of cells) {
      for (let bx = Math.floor(c.x0 / size); bx <= Math.floor(c.x1 / size); bx++) {
        for (let bz = Math.floor(c.z0 / size); bz <= Math.floor(c.z1 / size); bz++) {
          const k = `${bx},${bz}`;
          (this.buckets.get(k) ?? this.buckets.set(k, []).get(k)!).push(c);
        }
      }
    }
  }

  /** Cells whose rectangle is within `pad` of the rectangle (deduplicated). */
  near(x0: number, z0: number, x1: number, z1: number, pad: number): Cell[] {
    const seen = new Set<number>();
    const out: Cell[] = [];
    for (let bx = Math.floor((x0 - pad) / this.size); bx <= Math.floor((x1 + pad) / this.size); bx++) {
      for (let bz = Math.floor((z0 - pad) / this.size); bz <= Math.floor((z1 + pad) / this.size); bz++) {
        for (const c of this.buckets.get(`${bx},${bz}`) ?? []) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          if (c.x0 <= x1 + pad && c.x1 >= x0 - pad && c.z0 <= z1 + pad && c.z1 >= z0 - pad) out.push(c);
        }
      }
    }
    return out;
  }

  /** The cell that contains the point on the surface y (within 1 cm), or null. */
  at(p: Vec3): Cell | null {
    for (const c of this.near(p[0], p[2], p[0], p[2], 0)) {
      if (Math.abs(c.y - p[1]) <= 0.01 && p[0] >= c.x0 - 1e-6 && p[0] <= c.x1 + 1e-6 && p[2] >= c.z0 - 1e-6 && p[2] <= c.z1 + 1e-6) return c;
    }
    return null;
  }
}

export interface Adjacency {
  /** Neighbour cell ids with the rise (target y - source y). */
  out: { to: number; rise: number; d: number }[][];
}

const centre = (c: Cell): [number, number] => [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2];

/**
 * Moves between cells: same-height cells that share an edge, and cells of different heights that
 * touch or overlap in plan (walking off an edge, stepping or jumping up). `gap` lets jumps cross
 * small horizontal gaps between surfaces of different heights.
 */
/** Larger height differences between cells are only crossed by dropping off a shared edge. */
export const MAX_STACKED_RISE = 1.05;

/**
 * Optional line test for moves between cells at different heights (`true` = blocked), so the
 * generous reach does not pass through a floor slab, a shelf board or a wall.
 */
export type SegmentTest = (a: Vec3, b: Vec3) => boolean;

const OFFSETS: [number, number][] = [
  [0, 0],
  [0.013, 0.007],
  [-0.011, -0.009],
];

/** A move from cell a to cell b at another height has a clear path (see `adjacency`). */
function clearBetween(a: Cell, b: Cell, blocked: SegmentTest): boolean {
  // Nearest points of the two footprints (a point in the overlap when they overlap).
  const px = (lo0: number, hi0: number, lo1: number, hi1: number): [number, number] => {
    const lo = Math.max(lo0, lo1);
    const hi = Math.min(hi0, hi1);
    if (lo <= hi) return [(lo + hi) / 2, (lo + hi) / 2];
    return hi0 < lo1 ? [hi0, lo1] : [lo0, hi1];
  };
  const [ax, bx] = px(a.x0, a.x1, b.x0, b.x1);
  const [az, bz] = px(a.z0, a.z1, b.z0, b.z1);
  const hi = Math.max(a.y, b.y);
  // Each path is tested as three slightly offset parallel lines that must all be clear, so a line
  // running exactly along the seam where two boxes meet (a door panel and the wall beside it) does
  // not slip through.
  const clear = (p: Vec3, q: Vec3) => OFFSETS.every(([ox, oz]) => !blocked([p[0] + ox, p[1], p[2] + oz], [q[0] + ox, q[1], q[2] + oz]));
  // Straight (a step, a drop or a short hop): from just above each surface.
  if (clear([ax, a.y + 0.05, az], [bx, b.y + 0.05, bz])) return true;
  // Over the top: up from a, across above the higher surface, down to b.
  const apex = hi + 0.3;
  return clear([ax, a.y + 0.05, az], [ax, apex, az]) && clear([ax, apex, az], [bx, apex, bz]) && clear([bx, apex, bz], [bx, b.y + 0.05, bz]);
}

export function adjacency(fs: FreeSpace, gap = 0, blocked?: SegmentTest): Adjacency {
  const idx = new CellIndex(fs.cells);
  const out: Adjacency["out"] = fs.cells.map(() => []);
  for (const a of fs.cells) {
    for (const b of idx.near(a.x0, a.z0, a.x1, a.z1, Math.max(gap, 1e-6))) {
      if (b.id === a.id) continue;
      const same = Math.abs(a.y - b.y) <= 1e-6;
      if (same) {
        // Share an edge (not only a corner).
        const touchX = Math.abs(a.x1 - b.x0) < 1e-6 || Math.abs(b.x1 - a.x0) < 1e-6;
        const touchZ = Math.abs(a.z1 - b.z0) < 1e-6 || Math.abs(b.z1 - a.z0) < 1e-6;
        const overlapZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;
        const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6;
        if (!((touchX && overlapZ) || (touchZ && overlapX))) continue;
      } else {
        const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
        const dz = Math.max(0, Math.max(a.z0, b.z0) - Math.min(a.z1, b.z1));
        if (Math.hypot(dx, dz) > gap + 1e-6) continue;
        // A drop of more than a jump happens off an edge: between cells that share an edge, never
        // between stacked cells (a floor above a cellar) or across a gap through a slab.
        if (Math.abs(a.y - b.y) > MAX_STACKED_RISE) {
          const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6;
          const overlapZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;
          if ((overlapX && overlapZ) || dx > 1e-6 || dz > 1e-6) continue;
        }
        if (blocked && !clearBetween(a, b, blocked)) continue;
      }
      const [ax, az] = centre(a);
      const [bx, bz] = centre(b);
      out[a.id]!.push({ to: b.id, rise: b.y - a.y, d: Math.hypot(ax - bx, az - bz) });
    }
  }
  return { out };
}

/** Cells reachable from the start cells, following moves whose rise is at most `maxRise`. */
export function reachable(fs: FreeSpace, adj: Adjacency, start: number[], maxRise: number): Set<number> {
  const seen = new Set<number>(start);
  const q = [...start];
  while (q.length) {
    const c = q.pop()!;
    for (const e of adj.out[c]!) {
      if (seen.has(e.to) || e.rise > maxRise + 1e-6) continue;
      seen.add(e.to);
      q.push(e.to);
    }
  }
  return seen;
}

/** Dijkstra over cell centres; `allow` filters moves. Returns distances from the sources. */
export function shortest(fs: FreeSpace, adj: Adjacency, sources: Map<number, number>, allow: (rise: number) => boolean): Float64Array {
  const dist = new Float64Array(fs.cells.length).fill(Infinity);
  const heap: [number, number][] = [];
  const push = (d: number, c: number) => {
    heap.push([d, c]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  for (const [c, d] of sources) if (d < dist[c]!) {
    dist[c] = d;
    push(d, c);
  }
  while (heap.length) {
    const [d, c] = pop();
    if (d > dist[c]!) continue;
    for (const e of adj.out[c]!) {
      if (!allow(e.rise)) continue;
      const nd = d + e.d;
      if (nd < dist[e.to]!) {
        dist[e.to] = nd;
        push(nd, e.to);
      }
    }
  }
  return dist;
}

/**
 * Carrier moves between cells, verified with the shared physics (no jumps, carrier
 * speed): same-height cells that share an edge, plus every step up (at most 0.3 m) or drop to a
 * touching cell that a simulated carrier actually completes. A drop edge leads to the cell the body
 * really lands in, so nothing is bridged that the physics does not do.
 */
/** Shortest scripted walk between neighbouring cells of the carrier graph, metres. */
export const MIN_CARRIER_WALK = 0.3;

export function carrierAdjacency(map: Pick<GameMap, "boxes" | "bounds">, fs: FreeSpace, walk: (from: Vec3, to: Vec3) => { end: Vec3; length: number }): Adjacency {
  const touching = adjacency(fs, 0);
  const idx = new CellIndex(fs.cells);
  const out: Adjacency["out"] = fs.cells.map(() => []);
  for (const a of fs.cells) {
    const seen = new Set<number>();
    for (const e of touching.out[a.id]!) {
      if (Math.abs(e.rise) <= 1e-6) {
        out[a.id]!.push(e);
        continue;
      }
      if (e.rise > 0.3 + 1e-6) continue;
      const b = fs.cells[e.to]!;
      // Walk at least 0.3 m: between close cells (a 0.1 m hearth edge) the scripted walk would
      // count as arrived before it moved (0.2 m / 0.15 m arrival), and the step would be lost.
      const from = a.samples[0]!;
      const to = b.samples[0]!;
      const dx = to[0] - from[0];
      const dz = to[2] - from[2];
      const len = Math.hypot(dx, dz);
      const ext = len > 1e-9 ? Math.max(0, MIN_CARRIER_WALK - len) / len : 0;
      const r = walk(from, [to[0] + dx * ext, to[1], to[2] + dz * ext]);
      const end = idx.at(r.end);
      if (!end || end.id === a.id || seen.has(end.id)) continue;
      seen.add(end.id);
      out[a.id]!.push({ to: end.id, rise: end.y - a.y, d: r.length });
    }
  }
  void map;
  return { out };
}

/** Reversed adjacency (to search backwards from targets). */
export function reverseAdjacency(adj: Adjacency): Adjacency {
  const out: Adjacency["out"] = adj.out.map(() => []);
  adj.out.forEach((list, from) => {
    for (const e of list) out[e.to]!.push({ to: from, rise: -e.rise, d: e.d });
  });
  return { out };
}
