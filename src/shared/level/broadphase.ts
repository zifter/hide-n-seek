// Uniform grid broadphase over the collider boxes (redesign-house-level D12): 2 m cells in x/z.
// Queries return candidate boxes in their original order, so a narrow phase that iterates the
// candidates gives exactly the result of iterating all boxes (order matters for push-out).
import type { Box, Vec3 } from "../map";

export const GRID_CELL = 2;

export interface BroadphaseStats {
  queries: number;
  tested: number;
}

export class Broadphase {
  readonly cell: number;
  readonly minX: number;
  readonly minZ: number;
  readonly nx: number;
  readonly nz: number;
  private cells: Uint32Array[];
  private stamp: Uint32Array;
  private mark = 0;
  readonly stats: BroadphaseStats = { queries: 0, tested: 0 };

  constructor(
    readonly boxes: readonly Box[],
    cell = GRID_CELL,
  ) {
    this.cell = cell;
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const b of boxes) {
      minX = Math.min(minX, b.min[0]);
      minZ = Math.min(minZ, b.min[2]);
      maxX = Math.max(maxX, b.max[0]);
      maxZ = Math.max(maxZ, b.max[2]);
    }
    if (!boxes.length) minX = minZ = maxX = maxZ = 0;
    this.minX = minX;
    this.minZ = minZ;
    this.nx = Math.max(1, Math.ceil((maxX - minX) / cell));
    this.nz = Math.max(1, Math.ceil((maxZ - minZ) / cell));
    const lists: number[][] = Array.from({ length: this.nx * this.nz }, () => []);
    boxes.forEach((b, i) => {
      const [x0, z0, x1, z1] = this.range(b.min[0], b.min[2], b.max[0], b.max[2]);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) lists[x * this.nz + z]!.push(i);
    });
    this.cells = lists.map((l) => Uint32Array.from(l));
    this.stamp = new Uint32Array(boxes.length);
  }

  private clampX(v: number): number {
    return Math.max(0, Math.min(this.nx - 1, Math.floor((v - this.minX) / this.cell)));
  }

  private clampZ(v: number): number {
    return Math.max(0, Math.min(this.nz - 1, Math.floor((v - this.minZ) / this.cell)));
  }

  private range(x0: number, z0: number, x1: number, z1: number): [number, number, number, number] {
    return [this.clampX(x0), this.clampZ(z0), this.clampX(x1), this.clampZ(z1)];
  }

  private nextMark(): number {
    this.mark = (this.mark + 1) >>> 0;
    if (this.mark === 0) {
      this.stamp.fill(0);
      this.mark = 1;
    }
    return this.mark;
  }

  /** Boxes whose footprint may overlap the x/z rectangle, in original order. */
  near(x0: number, z0: number, x1: number, z1: number): Box[] {
    const m = this.nextMark();
    const [cx0, cz0, cx1, cz1] = this.range(x0, z0, x1, z1);
    const idx: number[] = [];
    for (let x = cx0; x <= cx1; x++) {
      for (let z = cz0; z <= cz1; z++) {
        for (const i of this.cells[x * this.nz + z]!) {
          if (this.stamp[i] === m) continue;
          this.stamp[i] = m;
          idx.push(i);
        }
      }
    }
    idx.sort((a, b) => a - b);
    this.stats.queries++;
    this.stats.tested += idx.length;
    return idx.map((i) => this.boxes[i]!);
  }

  /** Boxes in the cells a segment passes through (2D grid walk), in original order. */
  alongSegment(a: Vec3, b: Vec3): Box[] {
    const m = this.nextMark();
    const idx: number[] = [];
    const visit = (cx: number, cz: number) => {
      if (cx < 0 || cz < 0 || cx >= this.nx || cz >= this.nz) return;
      for (const i of this.cells[cx * this.nz + cz]!) {
        if (this.stamp[i] === m) continue;
        this.stamp[i] = m;
        idx.push(i);
      }
    };
    // Amanatides-Woo traversal, visiting the 4-neighbourhood at corner crossings for robustness.
    const fx = (a[0] - this.minX) / this.cell;
    const fz = (a[2] - this.minZ) / this.cell;
    const tx = (b[0] - this.minX) / this.cell;
    const tz = (b[2] - this.minZ) / this.cell;
    let cx = Math.floor(fx);
    let cz = Math.floor(fz);
    const ex = Math.floor(tx);
    const ez = Math.floor(tz);
    const dx = tx - fx;
    const dz = tz - fz;
    const sx = dx > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const ddx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const ddz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let mx = dx !== 0 ? (dx > 0 ? cx + 1 - fx : fx - cx) * ddx : Infinity;
    let mz = dz !== 0 ? (dz > 0 ? cz + 1 - fz : fz - cz) * ddz : Infinity;
    visit(cx, cz);
    let guard = Math.abs(ex - cx) + Math.abs(ez - cz) + 4;
    while ((cx !== ex || cz !== ez) && guard-- > 0) {
      if (Math.abs(mx - mz) < 1e-9) {
        visit(cx + sx, cz);
        visit(cx, cz + sz);
        cx += sx;
        cz += sz;
        mx += ddx;
        mz += ddz;
      } else if (mx < mz) {
        cx += sx;
        mx += ddx;
      } else {
        cz += sz;
        mz += ddz;
      }
      visit(cx, cz);
    }
    // Segments that start or end outside the grid still see the border cells they touch.
    if (cx !== ex || cz !== ez) visit(Math.max(0, Math.min(this.nx - 1, ex)), Math.max(0, Math.min(this.nz - 1, ez)));
    idx.sort((p, q) => p - q);
    this.stats.queries++;
    this.stats.tested += idx.length;
    return idx.map((i) => this.boxes[i]!);
  }
}
