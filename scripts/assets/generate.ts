// Models made in this repository (own work, MIT; rich-house-art D2, D6, D7): the disguise props
// with their variants (mug, slipper), the mouse hole, the pendant lamp and the kitchen pieces no
// CC0 pack fits (bin, radiator, Welsh dresser, mop bucket, spice shelf). Low-poly, vertex colors,
// bottom centre at the origin, front facing +z. Deterministic.
import { instanceBoxes } from "../../src/shared/level/compile";

type V3 = [number, number, number];

export interface GenMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
  /** Emissive parts (lamp bulb) are a separate mesh. */
  emissive?: boolean;
}

const hex = (c: number): V3 => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; // sRGB -> linear (glTF vertex colors are linear)
  };
  return [f((c >> 16) & 255), f((c >> 8) & 255), f(c & 255)];
};

class Builder {
  m: GenMesh = { positions: [], normals: [], colors: [], indices: [] };
  private v(p: V3, n: V3, c: V3): number {
    const i = this.m.positions.length / 3;
    this.m.positions.push(...p);
    this.m.normals.push(...n);
    this.m.colors.push(c[0], c[1], c[2], 1);
    return i;
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: V3): void {
    const i = this.v(a, n, col), j = this.v(b, n, col), k = this.v(c, n, col), l = this.v(d, n, col);
    this.m.indices.push(i, j, k, i, k, l);
  }
  box(min: V3, max: V3, col: number | ((face: string) => number)): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const c = (f: string) => hex(typeof col === "number" ? col : col(f));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c("front"));
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c("back"));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c("left"));
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c("right"));
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c("top"));
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c("bottom"));
  }
  /** Cylinder (or frustum) around y; colour per ring band via `col(t)` with t in [0,1] of height. */
  cylinder(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, seg: number, col: number | ((t: number, a: number) => number), bands = 1, caps = true): void {
    const c = (t: number, a: number) => hex(typeof col === "number" ? col : col(t, a));
    for (let b = 0; b < bands; b++) {
      const ta = b / bands;
      const tb = (b + 1) / bands;
      const ya = y0 + (y1 - y0) * ta;
      const yb = y0 + (y1 - y0) * tb;
      const ra = r0 + (r1 - r0) * ta;
      const rb = r0 + (r1 - r0) * tb;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2;
        const a1 = ((i + 1) / seg) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const n: V3 = [Math.sin(am), (r0 - r1) / Math.max(1e-6, y1 - y0) * 0.5, Math.cos(am)];
        const l = Math.hypot(...n);
        const col0 = c((ta + tb) / 2, am);
        this.quad([cx + Math.sin(a0) * ra, ya, cz + Math.cos(a0) * ra], [cx + Math.sin(a1) * ra, ya, cz + Math.cos(a1) * ra], [cx + Math.sin(a1) * rb, yb, cz + Math.cos(a1) * rb], [cx + Math.sin(a0) * rb, yb, cz + Math.cos(a0) * rb], [n[0] / l, n[1] / l, n[2] / l], col0);
      }
    }
    if (caps) {
      for (const [y, r, up] of [
        [y1, r1, 1],
        [y0, r0, -1],
      ] as const) {
        const col0 = c(up > 0 ? 1 : 0, 0);
        const centre = this.vPublic([cx, y, cz], [0, up, 0], col0);
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2;
          const a1 = ((i + 1) / seg) * Math.PI * 2;
          const p0 = this.vPublic([cx + Math.sin(a0) * r, y, cz + Math.cos(a0) * r], [0, up, 0], col0);
          const p1 = this.vPublic([cx + Math.sin(a1) * r, y, cz + Math.cos(a1) * r], [0, up, 0], col0);
          if (up > 0) this.m.indices.push(centre, p0, p1);
          else this.m.indices.push(centre, p1, p0);
        }
      }
    }
  }
  vPublic(p: V3, n: V3, c: V3): number {
    return this.v(p, n, c);
  }
}

const CREAM = 0xf3e6c8;
const WOOD = 0xb07a45;
const DARK_WOOD = 0x7a5232;

function mug(body: number, pattern: "plain" | "stripe" | "dots"): GenMesh {
  const b = new Builder();
  // 0.1 x 0.12 x 0.1 box incl. handle: body radius 0.04, handle to +x.
  b.cylinder(-0.008, 0, 0, 0.12, 0.04, 0.042, 12, (t, a) => {
    if (pattern === "stripe") return t > 0.55 && t < 0.75 ? 0x3d6fb6 : body;
    if (pattern === "dots") return Math.sin(a * 6) > 0.6 && t > 0.3 && t < 0.85 ? 0xc8473d : body;
    return body;
  }, 6);
  b.box([0.032, 0.03, -0.007], [0.05, 0.095, 0.007], body);
  b.box([0.032, 0.085, -0.007], [0.042, 0.095, 0.007], body);
  b.box([0.032, 0.03, -0.007], [0.042, 0.04, 0.007], body);
  // Dark coffee surface.
  b.cylinder(-0.008, 0, 0.108, 0.11, 0.036, 0.036, 12, 0x4a2e1c, 1, true);
  return b.m;
}

function slipper(col: number, trim: number): GenMesh {
  const b = new Builder();
  // 0.28 x 0.08 x 0.11, toe to +x.
  b.box([-0.14, 0, -0.055], [0.14, 0.025, 0.055], 0xe9dcc6); // sole
  b.box([0.0, 0.025, -0.05], [0.13, 0.07, 0.05], col); // toe cap
  b.box([-0.13, 0.025, -0.052], [0.0, 0.045, 0.052], col); // heel band
  b.box([0.0, 0.07, -0.05], [0.13, 0.08, 0.05], trim); // fluffy trim
  return b.m;
}

function bin(): GenMesh {
  const b = new Builder();
  b.cylinder(0, 0, 0, 0.44, 0.22, 0.245, 14, (t) => (t > 0.45 && t < 0.5 ? 0x8d969a : 0xaab3b6), 4);
  b.cylinder(0, 0, 0.44, 0.48, 0.25, 0.25, 14, 0x8d969a);
  b.box([-0.05, 0.48, -0.015], [0.05, 0.5, 0.015], 0x4e5558);
  return b.m;
}

function radiator(): GenMesh {
  const b = new Builder();
  // 0.15 deep (x in the level, fins along z): built in local x = along, z = depth, front +z.
  for (let i = 0; i < 9; i++) {
    const x = -0.48 + i * 0.12;
    b.box([x, 0.03, -0.06], [x + 0.08, 0.52, 0.07], 0xf1ede4);
  }
  b.box([-0.5, 0, -0.04], [0.5, 0.04, 0.05], 0xdcd6ca);
  b.box([-0.5, 0.51, -0.04], [0.5, 0.55, 0.05], 0xdcd6ca);
  return b.m;
}

function plank(): GenMesh {
  const b = new Builder();
  // 1.0 x 0.03 x 0.3 shelf board with two brackets under it (inside the 0.3 m depth).
  b.box([-0.5, 0, -0.15], [0.5, 0.03, 0.15], WOOD);
  return b.m;
}

function dresser(): GenMesh {
  const b = new Builder();
  // Local: x along (2.0), y up (2.4), z depth (0.5), back at z = -0.25, front +z.
  const W = 1.0;
  const D = 0.25;
  b.box([-W, 0, -D], [W, 2.4, -D + 0.03], DARK_WOOD); // back
  b.box([-W, 0, -D], [-W + 0.03, 2.4, D], WOOD); // side
  b.box([W - 0.03, 0, -D], [W, 2.4, D], WOOD); // side
  b.box([-W, 0.87, -D], [W, 0.9, D], WOOD); // plate rack board
  b.box([-W, 2.37, -D], [W, 2.4, D], WOOD); // top
  b.box([-W, 2.3, -D], [W, 2.37, D], DARK_WOOD); // cornice under the top board (inside the collider box)
  // Blue-and-white plates leaning on the back panel (within 3 cm of it).
  for (let i = 0; i < 6; i++) {
    const x = -0.8 + i * 0.32;
    for (const [y, r] of [
      [1.25, 0.13],
      [1.75, 0.12],
    ] as const) {
      const bb = new Builder();
      void bb;
      // A plate as a flat cylinder facing +z (approximated by a thin box ring of quads).
      for (let k = 0; k < 10; k++) {
        const a0 = (k / 10) * Math.PI * 2;
        const a1 = ((k + 1) / 10) * Math.PI * 2;
        const z = -D + 0.035;
        const col = hex(k % 2 ? 0x3d6fb6 : 0xf6f2ea);
        const c = b.vPublic([x, y, z + 0.005], [0, 0, 1], hex(0x3d6fb6));
        const p0 = b.vPublic([x + Math.sin(a0) * r, y + Math.cos(a0) * r, z], [0, 0, 1], col);
        const p1 = b.vPublic([x + Math.sin(a1) * r, y + Math.cos(a1) * r, z], [0, 0, 1], col);
        b.m.indices.push(c, p1, p0);
      }
    }
  }
  return b.m;
}

function mopBucket(): GenMesh {
  const b = new Builder();
  b.cylinder(0, 0, 0, 0.36, 0.16, 0.19, 12, 0x5f8fb0, 2);
  b.cylinder(0, 0, 0.36, 0.4, 0.2, 0.2, 12, 0x4b7593);
  b.cylinder(0, 0, 0.3, 0.33, 0.14, 0.14, 10, 0xd8d0b8); // mop head in the bucket
  return b.m;
}

function lampShade(): GenMesh {
  const b = new Builder();
  // Pendant: cord from 0.55 to 0.75 (to the ceiling), enamel shade, the bulb is separate.
  b.cylinder(0, 0, 0.3, 0.75, 0.006, 0.006, 6, 0x2b2b2b, 1, false);
  b.cylinder(0, 0, 0.1, 0.3, 0.24, 0.05, 16, (t) => (t < 0.15 ? 0x2f4f3f : 0x3e6b55), 3);
  return b.m;
}

function lampBulb(): GenMesh {
  const b = new Builder();
  b.cylinder(0, 0, 0.04, 0.12, 0.05, 0.035, 10, 0xfff1c4);
  return { ...b.m, emissive: true };
}

function mouseHole(): GenMesh {
  const b = new Builder();
  // An arch in the baseboard, opening facing +z: dark interior and a wooden frame, plus a doormat.
  const r = 0.2;
  for (let k = 0; k < 12; k++) {
    const a0 = Math.PI - (k / 12) * Math.PI;
    const a1 = Math.PI - ((k + 1) / 12) * Math.PI;
    const p = (a: number, rr: number, z: number): [number, number, number] => [Math.cos(a) * rr, Math.sin(a) * rr, z];
    const dark = hex(0x120c08);
    const c0 = b.vPublic([0, 0, 0.001], [0, 0, 1], dark);
    const q0 = b.vPublic(p(a0, r, 0.001), [0, 0, 1], dark);
    const q1 = b.vPublic(p(a1, r, 0.001), [0, 0, 1], dark);
    b.m.indices.push(c0, q0, q1);
    b.quad(p(a0, r, 0.012), p(a1, r, 0.012), p(a1, r + 0.04, 0.012), p(a0, r + 0.04, 0.012), [0, 0, 1], hex(0x8b5a2b));
  }
  b.box([-0.22, 0, 0.012], [0.22, 0.008, 0.26], 0xa8453a); // doormat
  return b.m;
}

/**
 * Furniture built at its exact instance size from the same collider boxes the compiler makes
 * (instanceBoxes), so art and collision cannot disagree: tables, chairs, stools.
 */
function fromColliders(shape: "table", size: [number, number, number], top: number, legs: number, rail = 0): GenMesh {
  const b = new Builder();
  const [w, h, d] = size;
  const boxes = instanceBoxes({ id: "g", zone: "z", artId: "g", variant: "a", transform: { pos: [0, 0, 0], yaw: 0, size }, solid: true, colliders: "auto", shape, rect: [-w / 2, -d / 2, w / 2, d / 2], y: [0, h] }, 0);
  boxes.forEach((bx, i) => b.box(bx.min as V3, bx.max as V3, i === 0 ? top : legs));
  if (rail) {
    // A thin apron under the top, inside the top's footprint and above the clearance (decor only).
    const t = boxes[0]!;
    b.box([t.min[0] + 0.03, t.min[1] - 0.05, t.min[2] + 0.03], [t.max[0] - 0.03, t.min[1], t.min[2] + 0.05], rail);
    b.box([t.min[0] + 0.03, t.min[1] - 0.05, t.max[2] - 0.05], [t.max[0] - 0.03, t.min[1], t.max[2] - 0.03], rail);
  }
  return b.m;
}

function icebox(): GenMesh {
  // An old oak icebox: 0.7 x 1.8 x 0.8 block, two doors with brass latches on the front (+z).
  const b = new Builder();
  b.box([-0.35, 0, -0.4], [0.35, 1.8, 0.4], 0xa9753f);
  b.box([-0.31, 1.0, 0.4], [0.31, 1.72, 0.41], 0xb98552);
  b.box([-0.31, 0.08, 0.4], [0.31, 0.92, 0.41], 0xb98552);
  for (const y of [1.36, 0.5]) b.box([0.22, y - 0.05, 0.41], [0.27, y + 0.05, 0.42], 0xd9b45a);
  b.box([-0.36, 0, -0.41], [0.36, 0.06, 0.41], 0x6e4a2a);
  return b.m;
}

function woodStove(): GenMesh {
  // A cold cast-iron range: 1.0 x 0.9 x 0.7 block, oven door, fire door, rings on the top plate.
  const b = new Builder();
  b.box([-0.5, 0, -0.35], [0.5, 0.86, 0.35], 0x2f2c2b);
  b.box([-0.52, 0.86, -0.36], [0.52, 0.9, 0.36], 0x3b3735);
  b.box([-0.42, 0.12, 0.35], [0.05, 0.62, 0.36], 0x3d3a38);
  b.box([0.12, 0.36, 0.35], [0.42, 0.62, 0.36], 0x3d3a38);
  b.box([-0.3, 0.55, 0.36], [-0.07, 0.58, 0.37], 0xc9a25a);
  b.box([0.2, 0.47, 0.36], [0.34, 0.5, 0.37], 0xc9a25a);
  for (const x of [-0.25, 0.22]) b.cylinder(x, 0, 0.9, 0.905, 0.12, 0.12, 12, 0x1e1c1b, 1, true);
  return b.m;
}

export const GENERATED: Record<string, () => GenMesh[]> = {
  "gen:kitchen_table": () => [fromColliders("table", [2.2, 0.75, 1.4], 0xb7804a, 0x8f5f35, 0x9c6a3c)],
  "gen:kitchen_chair": () => [fromColliders("table", [0.45, 0.45, 0.45], 0xc08b54, 0x8f5f35)],
  "gen:kitchen_stool": () => [fromColliders("table", [0.4, 0.6, 0.4], 0x9d6b3e, 0x7a5232)],
  "gen:icebox": () => [icebox()],
  "gen:wood_stove": () => [woodStove()],
  "gen:mug_a": () => [mug(CREAM, "plain")],
  "gen:mug_b": () => [mug(0xf7f3ea, "stripe")],
  "gen:mug_c": () => [mug(0xf7f3ea, "dots")],
  "gen:slipper_a": () => [slipper(0xd98aa0, 0xf6d6df)],
  "gen:slipper_b": () => [slipper(0x5d7fb8, 0xd6e1f2)],
  "gen:bin": () => [bin()],
  "gen:radiator": () => [radiator()],
  "gen:plank": () => [plank()],
  "gen:dresser": () => [dresser()],
  "gen:mop_bucket": () => [mopBucket()],
  "gen:lamp_pendant": () => [lampShade(), lampBulb()],
  "gen:mouse_hole": () => [mouseHole()],
};
