// Models made in this repository (own work, MIT; rich-house-art D2, D6, D7): the disguise props
// with their variants (mug, slipper), the mouse hole, the pendant lamp and the kitchen pieces no
// CC0 pack fits (bin, radiator, Welsh dresser, mop bucket, spice shelf). Low-poly, vertex colors,
// bottom centre at the origin, front facing +z. Deterministic.
import { instanceBoxes } from "../../src/shared/level/compile";

import { HALT_GENERATED } from "./generate-halt";
import { HOUSE_GENERATED } from "./generate-house";
import { Builder, hex, type GenMesh, type V3 } from "./mesh";

export type { GenMesh };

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
  ...HOUSE_GENERATED,
  ...HALT_GENERATED,
};

export { GENERATOR_FILES } from "./lock";
