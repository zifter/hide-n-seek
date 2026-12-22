// How open the air is at each point of a map (improve-rendering D5): a coarse grid of the share of
// directions not blocked nearby by a collision box, for shade in corners and under furniture.
import type { Bounds, Box, Vec3 } from "../../shared/geom";

export interface OcclusionGrid {
  /** Cells along x, y and z; `values` runs x first, then y, then z. */
  size: Vec3;
  min: Vec3;
  cell: number;
  /** 0 = closed in, 255 = as open as the middle of an empty floor, or more. */
  values: Uint8Array;
}

export const OCCLUSION_CELL = 0.125;
/** Boxes further away than this give no shade, m. */
const REACH = 1;

/** The 26 directions to the neighbours of a cube, as x, y, z triples. */
const DIRS: number[] = [];
for (const x of [-1, 0, 1])
  for (const y of [-1, 0, 1])
    for (const z of [-1, 0, 1]) {
      const l = Math.hypot(x, y, z);
      if (l) DIRS.push(x / l, y / l, z / l);
    }

/** Share of light that reaches a point past the boxes near it: 1 in the open, close boxes count most. */
export function openness(px: number, py: number, pz: number, boxes: readonly Box[]): number {
  let sum = 0;
  for (let i = 0; i < DIRS.length; i += 3) {
    const dx = DIRS[i]!;
    const dy = DIRS[i + 1]!;
    const dz = DIRS[i + 2]!;
    let best = REACH;
    // Plain slab tests, written out: this runs millions of times while the game loads.
    for (const { min, max } of boxes) {
      let near = 0;
      let far = best;
      if (dx) {
        const a = (min[0] - px) / dx;
        const b = (max[0] - px) / dx;
        near = Math.max(near, a < b ? a : b);
        far = Math.min(far, a < b ? b : a);
      } else if (px < min[0] || px > max[0]) continue;
      if (dy) {
        const a = (min[1] - py) / dy;
        const b = (max[1] - py) / dy;
        near = Math.max(near, a < b ? a : b);
        far = Math.min(far, a < b ? b : a);
      } else if (py < min[1] || py > max[1]) continue;
      if (dz) {
        const a = (min[2] - pz) / dz;
        const b = (max[2] - pz) / dz;
        near = Math.max(near, a < b ? a : b);
        far = Math.min(far, a < b ? b : a);
      } else if (pz < min[2] || pz > max[2]) continue;
      if (near <= far) best = near;
    }
    sum += best / REACH;
  }
  return sum / (DIRS.length / 3);
}

function distance(x: number, y: number, z: number, { min, max }: Box): number {
  return Math.hypot(Math.max(min[0] - x, 0, x - max[0]), Math.max(min[1] - y, 0, y - max[1]), Math.max(min[2] - z, 0, z - max[2]));
}

export function occlusionGrid(boxes: readonly Box[], bounds: Bounds, cell = OCCLUSION_CELL): OcclusionGrid {
  return atOnce(occlusionSteps(boxes, bounds, cell));
}

/** Runs work that pauses often without a break. */
export function atOnce<T>(steps: Generator<undefined, T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

/** How long such work may hold up a frame, ms. */
const SLICE_MS = 5;

/** The same between frames, for a browser that cannot do it in a worker. */
export function occlusionGridSlowly(boxes: readonly Box[], bounds: Bounds, stop?: () => boolean): Promise<OcclusionGrid | null> {
  return betweenFrames(occlusionSteps(boxes, bounds, OCCLUSION_CELL), stop);
}

/** Runs work that pauses often in short slices; null once `stop` says so. */
export async function betweenFrames<T>(steps: Generator<undefined, T>, stop: () => boolean = () => false): Promise<T | null> {
  while (!stop()) {
    const until = performance.now() + SLICE_MS;
    do {
      const s = steps.next();
      if (s.done) return s.value;
    } while (performance.now() < until);
    await new Promise((resolve) => setTimeout(resolve, SLICE_MS));
  }
  return null;
}

/** Pauses after every row. */
function* occlusionSteps(boxes: readonly Box[], bounds: Bounds, cell: number): Generator<undefined, OcclusionGrid> {
  // The ceiling shades the tops of the walls. The x size is a multiple of 4, as the GPU upload wants.
  const { min, max } = bounds;
  const all: Box[] = [...boxes, { min: [min[0], max[1], min[2]], max: [max[0], max[1] + 0.1, max[2]] }];
  const count = (i: number) => Math.ceil((max[i]! - min[i]!) / cell - 1e-6);
  const size: Vec3 = [Math.ceil(count(0) / 4) * 4, count(1), count(2)];
  const [nx, ny, nz] = size;
  // An open floor counts as fully lit.
  const floor: Box = { min: [-9, -1, -9], max: [9, 0, 9] };
  const open = openness(0, cell / 2, 0, [floor]);
  const raw = new Float32Array(nx * ny * nz);
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const near = new Map<number, Box[]>();
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      yield;
      for (let x = 0; x < nx; x++) {
        // Boxes near a block of 5 cells are found once for the whole block.
        const block = Math.floor(x / 5) + 100 * (Math.floor(y / 5) + 100 * Math.floor(z / 5));
        let list = near.get(block);
        if (!list) {
          const c = [x, y, z].map((v, i) => min[i]! + (Math.floor(v / 5) * 5 + 2.5) * cell) as Vec3;
          near.set(block, (list = all.filter((b) => distance(c[0], c[1], c[2], b) < REACH + 2.5 * cell * Math.sqrt(3))));
        }
        const px = min[0] + (x + 0.5) * cell;
        const py = min[1] + (y + 0.5) * cell;
        const pz = min[2] + (z + 0.5) * cell;
        // Inside something there is no air: filled from the neighbours below.
        raw[at(x, y, z)] = list.some((b) => distance(px, py, pz, b) === 0) ? -1 : Math.min(1, openness(px, py, pz, list) / open);
      }
    }
  const values = new Uint8Array(raw.length);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      yield;
      for (let x = 0; x < nx; x++) {
        let v = raw[at(x, y, z)]!;
        if (v < 0) {
          let sum = 0;
          let n = 0;
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const [a, b, c] = [x + dx, y + dy, z + dz];
                if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
                const o = raw[at(a, b, c)]!;
                if (o >= 0) (sum += o), n++;
              }
          v = n ? sum / n : 1;
        }
        values[at(x, y, z)] = Math.round(v * 255);
      }
    }
  return { size, min: [...min] as Vec3, cell, values };
}
