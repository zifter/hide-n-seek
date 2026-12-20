// Living room and hall set (living-hall-art; rich-house-art D1, D4, D7): furniture, decor and
// the extra disguise variants, made in this repository (own work, MIT). Toy-diorama style: chunky
// soft boxes, bevelled tops, flat vertex colours from one cozy palette shared with the kitchen.
//
// Rules that keep the art on the collision (living-hall-art D3):
// - every model is authored at its layout size (x along the wall, y up, z depth, front +z, bottom
//   centre at the origin) and stays inside its instance box (the build fits it to the box);
// - "block" items look solid to the floor on every side (no open legs where the collider is
//   solid: the false-gap probe at 0.15 m must hit art);
// - "table" items put legs exactly where the compiler puts the leg colliders (instanceBoxes);
// - "shelves" put boards and panels exactly where the compiler puts them;
// - soft decor (no collider) stays below the step height or hangs on a wall.
import { instanceBoxes } from "../../src/shared/level/compile";
import type { InstanceShape } from "../../src/shared/level/types";
import { Builder, seeded, type GenMesh, type V3 } from "./mesh";

/** The shared cozy palette (D1): cream, honey wood, terracotta, sage, dusty blue, mustard. */
export const PAL = {
  cream: 0xf3e6c8,
  paper: 0xf7f1e3,
  honey: 0xc8914f,
  wood: 0xb07a45,
  darkWood: 0x7a5232,
  walnut: 0x5e3d26,
  terracotta: 0xc8674a,
  rose: 0xd98aa0,
  blush: 0xe8b4a6,
  sage: 0x8fa77a,
  moss: 0x6d8a5a,
  dustyBlue: 0x6f8fb3,
  navy: 0x3d5a80,
  mustard: 0xd9a441,
  brick: 0xa8553f,
  brickDark: 0x8a4434,
  stone: 0xbdb5a6,
  stoneDark: 0x9c9486,
  brass: 0xd9b45a,
  iron: 0x34302e,
  soot: 0x1e1a18,
  white: 0xf6f2ea,
  ink: 0x2b2724,
  wicker: 0xc9a46a,
  wickerDark: 0xa9844e,
  leaf: 0x5f9a4e,
  leafDark: 0x4a7d3c,
  pot: 0xc47a52,
} as const;

const box = (b: Builder, min: V3, max: V3, col: number) => b.box(min, max, col);

/** Legs and top boxes the compiler makes for a "table" instance of this size (local, centred). */
export function tableBoxes(size: [number, number, number]): { min: V3; max: V3 }[] {
  const [w, h, d] = size;
  return instanceBoxes({ id: "g", zone: "z", artId: "g", variant: "a", transform: { pos: [0, 0, 0], yaw: 0, size }, solid: true, colliders: "auto", shape: "table" as InstanceShape, rect: [-w / 2, -d / 2, w / 2, d / 2], y: [0, h] }, 0).map((bx) => ({ min: bx.min as V3, max: bx.max as V3 }));
}

/** A table-shaped piece: soft top on the top collider, turned legs inside the leg colliders. */
export function tableLike(size: [number, number, number], top: number, leg: number, o: { turned?: boolean; apron?: number; topCol?: number } = {}): Builder {
  const b = new Builder();
  const boxes = tableBoxes(size);
  const t = boxes[0]!;
  b.softBox(0, 0, t.max[0] - t.min[0], t.max[2] - t.min[2], t.min[1], t.max[1], top, { corner: 0.02, bevel: 0.012, top: o.topCol ?? top });
  for (const l of boxes.slice(1)) {
    const cx = (l.min[0] + l.max[0]) / 2;
    const cz = (l.min[2] + l.max[2]) / 2;
    const r = (l.max[0] - l.min[0]) / 2;
    const y0 = l.min[1];
    const y1 = l.max[1];
    if (o.turned) {
      const hgt = y1 - y0;
      b.lathe(cx, cz, [[r * 0.7, y0], [r * 0.85, y0 + 0.03], [r * 0.55, y0 + hgt * 0.35], [r * 0.95, y0 + hgt * 0.55], [r * 0.6, y0 + hgt * 0.75], [r, y0 + hgt * 0.88], [r, y1]], 6, leg);
    } else b.softBox(cx, cz, r * 2, r * 2, y0, y1, leg, { corner: r * 0.15, bevel: 0 });
  }
  if (o.apron) {
    // A thin apron under the top, inside the footprint and above mouse height (decor only).
    const y1 = t.min[1];
    const y0 = Math.max(y1 - 0.045, 0.42);
    const ins = 0.05;
    if (y1 - y0 > 0.01) {
      box(b, [t.min[0] + ins, y0, t.min[2] + ins], [t.max[0] - ins, y1, t.min[2] + ins + 0.02], o.apron);
      box(b, [t.min[0] + ins, y0, t.max[2] - ins - 0.02], [t.max[0] - ins, y1, t.max[2] - ins], o.apron);
    }
  }
  return b;
}

// ---- Living room ------------------------------------------------------------------------------

/** Brick fireplace with a honey-wood mantel, a shallow sooty firebox, a grate and logs. 1.6 x 1.2 x 0.5. */
function fireplace(): GenMesh[] {
  const b = new Builder();
  const W = 0.8;
  const D = 0.25;
  // Surround in brick with a darker plinth.
  b.softBox(0, 0, 1.6, 0.5, 0, 0.12, PAL.stoneDark, { corner: 0.01, bevel: 0.01 });
  b.softBox(0, -0.01, 1.56, 0.46, 0.12, 1.1, PAL.brick, { corner: 0.015, bevel: 0 });
  // Brick courses: thin darker strips 4 mm proud on the front, staggered joints.
  for (let row = 0; row < 12; row++) {
    const y = 0.16 + row * 0.08;
    if (y > 1.06) break;
    box(b, [-0.76, y, D - 0.02], [0.76, y + 0.008, D - 0.012], PAL.brickDark);
    const off = row % 2 ? 0.09 : 0;
    for (let x = -0.72 + off; x < 0.74; x += 0.18) {
      if (Math.abs(x) < 0.36 && y < 0.72) continue;
      box(b, [x, y + 0.008, D - 0.02], [x + 0.008, y + 0.08, D - 0.012], PAL.brickDark);
    }
  }
  // Firebox: dark inset 3 cm deep with an arch head, so the collider face still reads solid.
  box(b, [-0.36, 0.12, D - 0.05], [0.36, 0.66, D - 0.019], PAL.soot);
  for (let k = 0; k < 7; k++) {
    const a0 = Math.PI - (k / 7) * Math.PI;
    const a1 = Math.PI - ((k + 1) / 7) * Math.PI;
    b.triIn([Math.cos(a0) * 0.36, 0.66 + Math.sin(a0) * 0.1, D - 0.019], [Math.cos(a1) * 0.36, 0.66 + Math.sin(a1) * 0.1, D - 0.019], [0, 0.66, D - 0.019], PAL.soot, [0, 0.7, 0]);
  }
  // Grate and two logs with a faint ember glow colour.
  box(b, [-0.24, 0.12, D - 0.04], [0.24, 0.15, D - 0.01], PAL.iron);
  b.rod([-0.2, 0.19, D - 0.03], [0.2, 0.2, D - 0.03], 0.035, 0.035, 6, PAL.darkWood);
  b.rod([-0.14, 0.25, D - 0.035], [0.18, 0.24, D - 0.035], 0.03, 0.03, 6, PAL.walnut);
  b.ball([0, 0.17, D - 0.025], [0.12, 0.02, 0.012], 0xe0763a, 6, 3);
  // Mantel shelf (the perch at 1.2) with a moulding under it.
  b.softBox(0, 0, 1.6, 0.5, 1.12, 1.2, PAL.honey, { corner: 0.02, bevel: 0.015 });
  box(b, [-0.78, 1.08, -D + 0.02], [0.78, 1.12, D - 0.01], PAL.wood);
  // Brass fender in front of the firebox, inside the box.
  b.rod([-0.42, 0.06, D - 0.008], [0.42, 0.06, D - 0.008], 0.008, 0.008, 5, PAL.brass);
  void W;
  return [b.m];
}

/** Stone hearth slab with a two-tone tile pattern. 2.0 x 0.1 x 0.6. */
function hearth(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 2.0, 0.6, 0, 0.08, PAL.stoneDark, { corner: 0.02, bevel: 0.01 });
  const nx = 8;
  const nz = 2;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x0 = -0.97 + (i * 1.94) / nx;
      const z0 = -0.27 + (j * 0.54) / nz;
      b.softBox(x0 + 1.94 / nx / 2, z0 + 0.135, 1.94 / nx - 0.012, 0.27 - 0.012, 0.08, 0.1, (i + j) % 2 ? PAL.stone : 0xd8d0c0, { corner: 0.005, bevel: 0.004 });
    }
  return [b.m];
}

/** Wicker log basket with split logs up to 0.75. 0.45 x 0.75 x 0.5 (local x 0.5 along, z 0.45). */
function logBasket(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.5, 0.45, 0, 0.42, PAL.wicker, { corner: 0.06, bevel: 0.02, seg: 2 });
  for (let k = 0; k < 4; k++) box(b, [-0.252, 0.06 + k * 0.1, -0.228], [0.252, 0.08 + k * 0.1, 0.228], PAL.wickerDark);
  // Logs: three layers of rods along x, inside the footprint.
  const rnd = seeded(7);
  const layers = [0.47, 0.55, 0.63, 0.7];
  layers.forEach((y, li) => {
    const n = li === 3 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const z = -0.14 + (i * 0.28) / Math.max(1, n - 1) + (li % 2) * 0.02;
      const r = 0.045 + rnd() * 0.01;
      b.rod([-0.22, y, z], [0.22, y + (rnd() - 0.5) * 0.02, z], r, r, 6, i % 2 ? PAL.darkWood : PAL.wood);
    }
  });
  return [b.m];
}

/** Tufted velvet footstool, skirted to the floor. 0.5 x 0.4 x 0.5. */
function footstool(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.5, 0.5, 0, 0.06, PAL.walnut, { corner: 0.04, bevel: 0.01 });
  b.softBox(0, 0, 0.49, 0.49, 0.06, 0.32, PAL.sage, { corner: 0.06, bevel: 0 });
  b.softBox(0, 0, 0.5, 0.5, 0.32, 0.4, PAL.sage, { corner: 0.08, bevel: 0.05, top: 0x9cb487 });
  for (const [x, z] of [
    [-0.12, -0.12],
    [0.12, -0.12],
    [-0.12, 0.12],
    [0.12, 0.12],
    [0, 0],
  ] as const)
    b.ball([x, 0.4, z], [0.014, 0.008, 0.014], PAL.moss, 5, 3);
  // Piping round the top seam.
  b.softBox(0, 0, 0.505, 0.505, 0.315, 0.33, PAL.moss, { corner: 0.065, bevel: 0 });
  return [b.m];
}

/** Sofa seat: three plump cushions on a frame band, bolster arms. 3.0 x 0.25 x 0.6 at 0.45..0.7. */
function sofaSeat(): GenMesh[] {
  const b = new Builder();
  const y0 = 0.45;
  b.softBox(0, 0, 3.0, 0.6, y0, y0 + 0.1, PAL.terracotta, { corner: 0.04, bevel: 0.01 });
  for (let i = 0; i < 3; i++) {
    const x = -0.9 + i * 0.9;
    b.softBox(x, 0.0, 0.84, 0.58, y0 + 0.1, 0.68, 0xd27a5d, { corner: 0.05, bevel: 0.04, top: 0xdc8a6c });
  }
  for (const s of [-1, 1]) b.rod([s * 1.43, 0.63, -0.28], [s * 1.43, 0.63, 0.28], 0.07, 0.07, 8, PAL.terracotta);
  return [b.m];
}

/**
 * Sofa legs: four turned legs from the floor to the seat (0.45). Ships ready for when the level
 * gives the sofa leg colliders (living-hall-art open question 1); until then the seat has none.
 */
function sofaLegs(): GenMesh[] {
  const b = new Builder();
  for (const [x, z] of [
    [-1.46, -0.26],
    [1.46, -0.26],
    [-1.46, 0.26],
    [1.46, 0.26],
  ] as const)
    b.lathe(x, z, [[0.02, 0], [0.028, 0.05], [0.02, 0.2], [0.032, 0.35], [0.04, 0.45]], 6, PAL.walnut);
  return [b.m];
}

/** Sofa back: buttoned back cushions under a rolled top rail. 3.0 x 0.55 x 0.2 at 0.45..1.0. */
function sofaBack(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 3.0, 0.2, 0.45, 0.95, PAL.terracotta, { corner: 0.03, bevel: 0.02 });
  b.rod([-1.48, 0.93, 0], [1.48, 0.93, 0], 0.07, 0.07, 8, 0xd27a5d);
  for (let i = 0; i < 3; i++) {
    const x = -0.95 + i * 0.95;
    for (const [dx, y] of [
      [-0.2, 0.68],
      [0.2, 0.68],
      [0, 0.8],
    ] as const)
      b.ball([x + dx, y, 0.1], [0.012, 0.012, 0.006], PAL.brickDark, 5, 3);
  }
  return [b.m];
}

/** A big floor cushion with a centre button. 0.5 x 0.3 x 0.4. */
function floorCushion(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.5, 0.4, 0, 0.3, PAL.mustard, { corner: 0.1, bevel: 0.08, seg: 3, top: 0xe3b45a, bottomBevel: 0.04 });
  b.ball([0, 0.3, 0], [0.02, 0.01, 0.02], 0xb88330, 5, 3);
  return [b.m];
}

/** Round-cornered side table with a lace doily. 0.5 x 0.6 x 0.5 (table shape). */
function sideTable(): GenMesh[] {
  const b = tableLike([0.5, 0.6, 0.5], PAL.honey, PAL.wood, { turned: true });
  b.cylinder(0, 0, 0.6, 0.604, 0.16, 0.16, 12, PAL.white, 1, true);
  return [b.m];
}

/** Long low coffee table. 2.0 x 0.45 x 0.8 (table shape). */
function coffeeTable(): GenMesh[] {
  const b = tableLike([2.0, 0.45, 0.8], PAL.honey, PAL.darkWood, { turned: false });
  // Inlaid border on the top.
  b.softBox(0, 0, 1.8, 0.6, 0.45, 0.453, PAL.wood, { corner: 0.03, bevel: 0 });
  return [b.m];
}

/**
 * A low rocking chair, solid to the floor at the sides (curved rocker panels) and the front and
 * back (skirt panels), seat cushion and a low back roll within 0.5. 0.8 x 0.45 x 0.8.
 */
function rocker(): GenMesh[] {
  const b = new Builder();
  // Side rocker panels: a curved sled shape (polygon strip) 4 cm thick, full depth.
  for (const s of [-1, 1]) {
    const x0 = s * 0.4 - (s > 0 ? 0.045 : 0);
    const x1 = x0 + 0.045;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const z = -0.4 + (k / 8) * 0.8;
      pts.push([z, 0.03 * (1 - Math.cos(((z + 0.4) / 0.8) * Math.PI * 2)) * 0.5]);
    }
    for (let k = 0; k < 8; k++) {
      const [za, ya] = pts[k]!;
      const [zb, yb] = pts[k + 1]!;
      const ins: V3 = [s * 0.2, 0.2, (za + zb) / 2];
      b.face([x1, ya, za], [x1, yb, zb], [x1, 0.45, zb], [x1, 0.45, za], PAL.darkWood, [x0 - s * 0.1, 0.2, 0]);
      b.face([x0, ya, za], [x0, 0.45, za], [x0, 0.45, zb], [x0, yb, zb], PAL.darkWood, [x1 + s * 0.1, 0.2, 0]);
      b.face([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], PAL.walnut, [(x0 + x1) / 2, 0.3, (za + zb) / 2]);
      void ins;
    }
    b.face([x0, 0.45, -0.4], [x1, 0.45, -0.4], [x1, 0.45, 0.4], [x0, 0.45, 0.4], PAL.wood, [(x0 + x1) / 2, 0, 0]);
    b.face([x0, pts[0]![1], -0.4], [x1, pts[0]![1], -0.4], [x1, 0.45, -0.4], [x0, 0.45, -0.4], PAL.darkWood, [(x0 + x1) / 2, 0.2, 0]);
    b.face([x0, pts[8]![1], 0.4], [x1, pts[8]![1], 0.4], [x1, 0.45, 0.4], [x0, 0.45, 0.4], PAL.darkWood, [(x0 + x1) / 2, 0.2, 0]);
  }
  // Front and back skirt, seat and cushion, low back roll.
  box(b, [-0.355, 0.03, 0.36], [0.355, 0.3, 0.39], PAL.wood);
  box(b, [-0.355, 0.03, -0.39], [0.355, 0.3, -0.36], PAL.wood);
  b.softBox(0, 0, 0.71, 0.76, 0.28, 0.33, PAL.wood, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0.03, 0.66, 0.6, 0.33, 0.42, PAL.dustyBlue, { corner: 0.06, bevel: 0.035, top: 0x86a3c2 });
  b.rod([-0.34, 0.46, -0.32], [0.34, 0.46, -0.32], 0.04, 0.04, 8, PAL.dustyBlue);
  return [b.m];
}

/** A chunky low club armchair, skirted, arms and back roll within 0.5. 0.8 x 0.45 x 0.8. */
function armchair(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.8, 0.8, 0, 0.05, PAL.walnut, { corner: 0.05, bevel: 0.01 });
  b.softBox(0, 0, 0.79, 0.79, 0.05, 0.3, PAL.navy, { corner: 0.08, bevel: 0 });
  // Skirt pleats.
  for (const x of [-0.2, 0.2]) box(b, [x - 0.004, 0.05, 0.394], [x + 0.004, 0.3, 0.398], 0x324b6b);
  b.softBox(0, 0.05, 0.62, 0.66, 0.3, 0.4, PAL.dustyBlue, { corner: 0.07, bevel: 0.04, top: 0x86a3c2 });
  for (const s of [-1, 1]) b.softBox(s * 0.34, 0, 0.12, 0.8, 0.3, 0.48, PAL.navy, { corner: 0.05, bevel: 0.05 });
  b.softBox(0, -0.33, 0.8, 0.14, 0.3, 0.5, PAL.navy, { corner: 0.05, bevel: 0.06 });
  // A crocheted antimacassar on the back roll.
  b.softBox(0, -0.33, 0.3, 0.15, 0.5, 0.503, PAL.white, { corner: 0.02, bevel: 0 });
  return [b.m];
}

/** Upright piano in walnut, top lid, carved front panel, pedals. 1.7 x 1.2 x 0.6 (local x along). */
function piano(): GenMesh[] {
  const b = new Builder();
  const D = 0.3;
  b.softBox(0, 0, 1.7, 0.6, 0, 1.16, PAL.walnut, { corner: 0.02, bevel: 0 });
  b.softBox(0, 0, 1.7, 0.6, 1.16, 1.2, 0x6b4630, { corner: 0.03, bevel: 0.015 });
  // Front panels (proud 6 mm) and a music desk, inside the box.
  box(b, [-0.7, 0.75, D - 0.012], [0.7, 1.1, D - 0.004], 0x6b4630);
  box(b, [-0.66, 0.12, D - 0.012], [0.66, 0.55, D - 0.004], 0x6b4630);
  box(b, [-0.3, 0.88, D - 0.004], [0.3, 1.0, D], PAL.brass);
  for (const s of [-1, 1]) b.ball([s * 0.42, 1.05, D - 0.01], [0.03, 0.03, 0.01], PAL.brass, 6, 3);
  // Pedals.
  for (const x of [-0.08, 0, 0.08]) box(b, [x - 0.015, 0.04, D - 0.004], [x + 0.015, 0.055, D], PAL.brass);
  // Photo frames on the lid stay inside the 5 cm tolerance.
  return [b.m];
}

/** Piano keyboard shelf: white keys, black keys, a wooden key slip. 1.3 x 0.15 x 0.25 at 0.6..0.75. */
function pianoKeys(): GenMesh[] {
  const b = new Builder();
  // Key bed, white keys up to 0.745 so the front reads solid to the collider top, black keys to 0.75.
  b.softBox(0, 0, 1.3, 0.25, 0.6, 0.7, PAL.walnut, { corner: 0.01, bevel: 0.008 });
  const n = 36;
  const kw = 1.22 / n;
  for (let i = 0; i < n; i++) {
    const x = -0.61 + i * kw;
    box(b, [x + 0.002, 0.7, -0.05], [x + kw - 0.002, 0.745, 0.124], PAL.white);
  }
  const blackPattern = [1, 1, 0, 1, 1, 1, 0];
  for (let i = 0; i < n - 1; i++) if (blackPattern[i % 7]) {
    const x = -0.61 + (i + 1) * kw;
    box(b, [x - kw * 0.3, 0.745, -0.05], [x + kw * 0.3, 0.75, 0.06], PAL.ink);
  }
  box(b, [-0.65, 0.7, -0.125], [0.65, 0.75, -0.05], PAL.walnut);
  for (const s of [-1, 1]) box(b, [s * 0.635 - 0.015, 0.7, -0.125], [s * 0.635 + 0.015, 0.75, 0.125], PAL.walnut);
  return [b.m];
}

/** Upholstered piano bench. 1.3 x 0.55 x 0.5 (table shape). */
function pianoBench(): GenMesh[] {
  const b = tableLike([1.3, 0.55, 0.5], PAL.walnut, PAL.walnut, { turned: true });
  b.softBox(0, 0, 1.24, 0.44, 0.55, 0.58, PAL.rose, { corner: 0.03, bevel: 0.02 });
  return [b.m];
}

/** A tied stack of sheet music and songbooks. 0.35 x 0.3 x 0.35. */
function musicStack(): GenMesh[] {
  const b = new Builder();
  const cols = [PAL.paper, PAL.dustyBlue, PAL.cream, PAL.terracotta, PAL.paper, PAL.sage, PAL.mustard];
  const rnd = seeded(11);
  let y = 0;
  for (let i = 0; y < 0.29; i++) {
    const h = 0.03 + rnd() * 0.025;
    const t = Math.min(h, 0.3 - y);
    const sx = 0.33 - rnd() * 0.03;
    const sz = 0.33 - rnd() * 0.04;
    b.softBox((rnd() - 0.5) * 0.01, (rnd() - 0.5) * 0.01, sx, sz, y, y + t, cols[i % cols.length]!, { corner: 0.005, bevel: 0.003 });
    y += t;
  }
  box(b, [-0.008, 0, -0.172], [0.008, 0.302, 0.172], PAL.wickerDark);
  return [b.m];
}

/**
 * The tall bookcase: back panel, two sides, boards at 0.4, 0.8, 1.2 and the top at 2.3, exactly
 * where the compiler puts them; books stand spine-out against the back panel, at most 4.5 cm deep,
 * so every vertex stays within 5 cm of a collider and the shelves stay open for mice and the book
 * disguise. 1.8 x 2.3 x 0.5 (local x along, back at -z).
 */
function bookcase(): GenMesh[] {
  const b = new Builder();
  const W = 0.9;
  const D = 0.25;
  const t = 0.03;
  box(b, [-W, 0, -D], [W, 2.3, -D + t], PAL.darkWood);
  box(b, [-W, 0, -D], [-W + t, 2.3, D], PAL.wood);
  box(b, [W - t, 0, -D], [W, 2.3, D], PAL.wood);
  for (const lv of [0.4, 0.8, 1.2, 2.3]) b.softBox(0, 0, 2 * W, 2 * D, lv - t, lv, PAL.honey, { corner: 0.005, bevel: 0.006 });
  // Plinth (inside the bottom compartment, front only, below the mouse step).
  box(b, [-W + t, 0, D - 0.03], [W - t, 0.08, D], PAL.darkWood);
  const cols = [PAL.terracotta, PAL.navy, PAL.sage, PAL.mustard, PAL.rose, PAL.dustyBlue, 0x8a5a44, PAL.moss];
  const rnd = seeded(23);
  // Books: a row on the left of each shelf, leaning on the side panel, against the back panel.
  for (const [lv, n] of [
    [0.08, 6],
    [0.4, 8],
    [0.8, 7],
    [1.2, 10],
  ] as const) {
    let x = -W + t + 0.005;
    for (let i = 0; i < n; i++) {
      const th = 0.025 + rnd() * 0.02;
      const h = Math.min(0.24 + rnd() * 0.08, (lv === 1.2 ? 0.45 : 0.36) - 0.01);
      const dd = 0.035 + rnd() * 0.01;
      box(b, [x, lv, -D + t], [x + th, lv + h, -D + t + dd], cols[(i + Math.round(lv * 10)) % cols.length]!);
      x += th + 0.002;
    }
    // A short stack lying on its side at the right end.
    for (let k = 0; k < 3; k++) box(b, [W - t - 0.24, lv + k * 0.035, -D + t], [W - t - 0.02, lv + (k + 1) * 0.035 - 0.002, -D + t + 0.045], cols[(k + 3) % cols.length]!);
  }
  return [b.m];
}

/** A two-step library stool. 0.4 x 0.6 x 0.4 (table shape). */
function stepStool(): GenMesh[] {
  const b = tableLike([0.4, 0.6, 0.4], PAL.honey, PAL.wood);
  b.softBox(0, 0, 0.3, 0.3, 0.6, 0.605, PAL.darkWood, { corner: 0.02, bevel: 0 });
  return [b.m];
}

/** Walnut radiogram cabinet: speaker cloth, dial, knobs, plinth. 1.0 x 0.9 x 0.5. */
function radiogram(): GenMesh[] {
  const b = new Builder();
  const D = 0.25;
  b.softBox(0, 0, 1.0, 0.5, 0, 0.08, PAL.ink, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0, 0.98, 0.48, 0.08, 0.86, PAL.walnut, { corner: 0.03, bevel: 0 });
  b.softBox(0, 0, 1.0, 0.5, 0.86, 0.9, 0x6b4630, { corner: 0.04, bevel: 0.02 });
  box(b, [-0.42, 0.18, D - 0.016], [0.08, 0.7, D - 0.006], 0xd8c39a); // speaker cloth
  for (let k = 0; k < 6; k++) box(b, [-0.42, 0.24 + k * 0.08, D - 0.006], [0.08, 0.25 + k * 0.08, D - 0.002], 0x6b4630);
  box(b, [0.14, 0.52, D - 0.016], [0.42, 0.7, D - 0.006], 0xf1d98f); // dial
  box(b, [0.27, 0.54, D - 0.006], [0.28, 0.68, D - 0.002], 0xc8473d);
  for (const x of [0.18, 0.28, 0.38]) b.rod([x, 0.36, D - 0.01], [x, 0.36, D + 0.0], 0.025, 0.022, 8, PAL.brass);
  return [b.m];
}

/** A TV stand with a small rounded CRT set and a lace runner (variant of the radio cabinet). */
function tvStand(): GenMesh[] {
  const b = new Builder();
  const D = 0.25;
  b.softBox(0, 0, 1.0, 0.5, 0, 0.5, PAL.honey, { corner: 0.03, bevel: 0.015 });
  for (const s of [-1, 1]) box(b, [s * 0.24 - 0.22, 0.06, D - 0.012], [s * 0.24 + 0.22, 0.44, D - 0.004], PAL.wood);
  for (const s of [-1, 1]) b.ball([s * 0.05, 0.25, D - 0.004], [0.015, 0.015, 0.008], PAL.brass, 5, 3);
  b.softBox(0, 0, 0.6, 0.3, 0.5, 0.503, PAL.white, { corner: 0.02, bevel: 0 });
  // CRT set: rounded case, curved screen, two knobs and rabbit-ear antenna inside 0.9.
  b.softBox(0, -0.02, 0.6, 0.42, 0.503, 0.86, 0x8a6a4a, { corner: 0.06, bevel: 0.04 });
  b.softBox(-0.07, 0.19, 0.36, 0.02, 0.56, 0.8, 0x4a5a58, { corner: 0.05, bevel: 0.01 });
  b.ball([-0.07, 0.68, 0.205], [0.15, 0.1, 0.01], 0x6c8a86, 8, 3);
  for (const y of [0.74, 0.64]) b.rod([0.21, y, 0.19], [0.21, y, 0.21], 0.025, 0.02, 8, PAL.cream);
  b.rod([0, 0.86, -0.05], [-0.12, 0.9, -0.08], 0.004, 0.004, 4, PAL.iron);
  b.rod([0, 0.86, -0.05], [0.12, 0.9, -0.08], 0.004, 0.004, 4, PAL.iron);
  return [b.m];
}

/** Standing lamp body: weighted drum base, brass pole, pleated shade. 0.3 x 1.6 x 0.3 (bulb is lamp/living). */
function floorLamp(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.15, 0], [0.152, 0.02], [0.15, 0.22], [0.1, 0.28], [0.03, 0.3]], 12, PAL.walnut);
  b.cylinder(0, 0, 0.3, 1.24, 0.015, 0.015, 6, PAL.brass, 1, false);
  b.lathe(0, 0, [[0.15, 1.22], [0.13, 1.4], [0.09, 1.58], [0.09, 1.6]], 14, (_i, a) => (Math.round((a / (Math.PI * 2)) * 14) % 2 ? PAL.rose : 0xe2a0b2), { capTop: false, capBottom: false });
  b.lathe(0, 0, [[0.152, 1.215], [0.152, 1.23]], 14, PAL.brass, { capTop: false, capBottom: false });
  return [b.m];
}

/** The glowing bulb that tops the floor lamp (emissive, at the lamp's pos). */
function bulbGlow(r: number): GenMesh[] {
  const b = new Builder();
  b.ball([0, r, 0], [r, r * 1.2, r], 0xfff1c4, 8, 5);
  return [{ ...b.m, emissive: true }];
}

/** Yarn basket with balls of wool and knitting needles. 0.5 x 0.3 x 0.5. */
function yarnBasket(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.2, 0], [0.24, 0.04], [0.25, 0.22], [0.25, 0.24]], 12, (i) => (i % 2 ? PAL.wickerDark : PAL.wicker), { capTop: false });
  b.lathe(0, 0, [[0.25, 0.22], [0.25, 0.24], [0.23, 0.24], [0.23, 0.22]], 12, PAL.wickerDark, { capTop: false, capBottom: false });
  b.cylinder(0, 0, 0.18, 0.19, 0.23, 0.23, 12, PAL.wickerDark, 1, true);
  for (const [x, z, r, c] of [
    [-0.09, -0.06, 0.085, PAL.rose],
    [0.1, -0.04, 0.08, PAL.dustyBlue],
    [0.0, 0.1, 0.075, PAL.mustard],
    [-0.11, 0.1, 0.06, PAL.sage],
  ] as const)
    b.ball([x, 0.19 + r * 0.6, z], [r, r * 0.9, r], (lat, lon) => (Math.floor((lat + lon * 0.3) * 4) % 2 ? c : c - 0x101010), 8, 5);
  b.rod([-0.2, 0.22, 0.15], [0.1, 0.3, -0.12], 0.005, 0.005, 4, PAL.brass);
  b.rod([-0.18, 0.21, 0.18], [0.14, 0.3, -0.06], 0.005, 0.005, 4, PAL.brass);
  return [b.m];
}

/** Heavy velvet curtains drawn closed, with folds, a pelmet and a brass rod. 2.0 x 2.35 x 0.18. */
function curtains(): GenMesh[] {
  const b = new Builder();
  const y0 = 0;
  const y1 = 2.2;
  const folds = 16;
  for (let i = 0; i < folds; i++) {
    const xa = -1 + (i / folds) * 2;
    const xb = -1 + ((i + 1) / folds) * 2;
    const za = i % 2 ? 0.05 : 0.09;
    const zb = i % 2 ? 0.09 : 0.05;
    const col = i % 2 ? PAL.moss : PAL.sage;
    b.face([xa, y0, za], [xb, y0, zb], [xb, y1, zb], [xa, y1, za], col, [(xa + xb) / 2, 1, -0.2]);
  }
  box(b, [-1, y0, -0.09], [1, y1, -0.07], PAL.moss); // lining against the wall
  for (const sx of [-1, 1]) box(b, [sx > 0 ? 0.975 : -1, y0, -0.09], [sx > 0 ? 1 : -0.975, y1, 0.09], PAL.moss); // side returns to the wall
  b.softBox(0, 0, 2.0, 0.18, 2.2, 2.35, PAL.moss, { corner: 0.02, bevel: 0.02 });
  b.rod([-0.99, 2.28, 0.09], [0.99, 2.28, 0.09], 0.012, 0.012, 6, PAL.brass);
  // Gold tassels on the pelmet.
  for (let i = 0; i < 9; i++) b.ball([-0.88 + i * 0.22, 2.19, 0.085], [0.012, 0.02, 0.012], PAL.mustard, 4, 3);
  return [b.m];
}

// ---- Hall --------------------------------------------------------------------------------------

/** Console table with turned legs and a drawer apron. 1.4 x 0.8 x 0.4 (table shape). */
function consoleTable(): GenMesh[] {
  const b = tableLike([1.4, 0.8, 0.4], PAL.honey, PAL.darkWood, { turned: true, apron: PAL.wood });
  for (const x of [-0.3, 0.3]) b.ball([x, 0.728, 0.165], [0.012, 0.012, 0.01], PAL.brass, 5, 3);
  return [b.m];
}

/** Glazed square umbrella stand with two umbrellas and a cane. 0.3 x 0.6 x 0.3. */
function umbrellaStand(): GenMesh[] {
  const b = new Builder();
  // A square glazed stand (it fills its square collider, so its corners hide what the server hides).
  b.softBox(0, 0, 0.3, 0.3, 0, 0.46, PAL.cream, { corner: 0.03, bevel: 0.012, top: PAL.navy });
  for (let k = 0; k < 3; k++) b.softBox(0, 0, 0.302, 0.302, 0.14 + k * 0.1, 0.16 + k * 0.1, PAL.dustyBlue, { corner: 0.03, bevel: 0 });
  // A furled red umbrella and a green one, crook handles, and a walking cane (all within 0.65).
  b.lathe(-0.04, 0.02, [[0.0, 0.3], [0.045, 0.38], [0.03, 0.5], [0.012, 0.56]], 8, PAL.terracotta, { capTop: true, capBottom: false });
  b.rod([-0.04, 0.56, 0.02], [-0.04, 0.6, 0.02], 0.008, 0.008, 5, PAL.darkWood);
  b.rod([-0.04, 0.6, 0.02], [-0.0, 0.63, 0.02], 0.01, 0.01, 5, PAL.darkWood);
  b.lathe(0.05, -0.03, [[0.0, 0.3], [0.04, 0.37], [0.028, 0.48], [0.01, 0.54]], 8, PAL.moss, { capTop: true, capBottom: false });
  b.rod([0.05, 0.54, -0.03], [0.05, 0.6, -0.03], 0.008, 0.008, 5, PAL.ink);
  b.rod([0.05, 0.6, -0.03], [0.09, 0.62, -0.03], 0.01, 0.01, 5, PAL.ink);
  b.rod([0.02, 0.4, 0.07], [0.03, 0.63, 0.08], 0.01, 0.01, 5, PAL.walnut);
  return [b.m];
}

/** Coat stand with a weighted base, a coat, a scarf and a hat. 0.4 x 1.7 x 0.4. */
function coatStand(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.2, 0], [0.2, 0.05], [0.16, 0.22], [0.06, 0.3]], 12, PAL.darkWood);
  b.cylinder(0, 0, 0.3, 1.6, 0.025, 0.02, 6, PAL.wood, 1, false);
  b.ball([0, 1.62, 0], [0.04, 0.04, 0.04], PAL.darkWood, 6, 4);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    b.rod([0, 1.5, 0], [Math.sin(a) * 0.14, 1.56, Math.cos(a) * 0.14], 0.008, 0.008, 4, PAL.darkWood);
  }
  // A long mustard coat hanging from a hook (inside the 0.4 footprint).
  b.lathe(0.0, 0.03, [[0.04, 1.52], [0.12, 1.44], [0.14, 1.2], [0.165, 0.75], [0.0, 0.74]], 8, PAL.mustard, { capTop: true, capBottom: false, phase: 0.4 });
  b.rod([0.0, 1.44, 0.155], [0.0, 0.78, 0.19], 0.006, 0.006, 4, 0xb88330);
  // A striped scarf over another hook and a bowler hat on top.
  b.rod([-0.1, 1.53, -0.1], [-0.12, 1.05, -0.12], 0.03, 0.025, 5, PAL.terracotta);
  b.rod([-0.06, 1.53, -0.14], [-0.07, 1.15, -0.16], 0.03, 0.025, 5, PAL.cream);
  b.lathe(0, 0, [[0.13, 1.64], [0.13, 1.655], [0.08, 1.66], [0.085, 1.7], [0.0, 1.71]], 10, PAL.ink);
  return [b.m];
}

/** Shoe rack top and legs (boots and shoes are soft decor around it). 0.7 x 0.45 x 0.4 (table shape). */
function shoeRack(): GenMesh[] {
  const b = tableLike([0.7, 0.45, 0.4], PAL.wood, PAL.darkWood);
  // Slatted top.
  for (let k = 0; k < 5; k++) box(b, [-0.34, 0.45, -0.18 + k * 0.08], [0.34, 0.455, -0.14 + k * 0.08], PAL.honey);
  return [b.m];
}

/**
 * Banister: a closed, panelled balustrade (the collider is a solid 1.1 m block, so the art is solid
 * too: no gaps between balusters that would show a mouse the server hides): a plinth, raised
 * panels with turned-baluster reliefs, newel posts and a honey handrail. 3.9 long, 5 cm deep.
 */
function banister(): GenMesh[] {
  const b = new Builder();
  const L = 1.95;
  box(b, [-L, 0, -0.025], [L, 1.04, 0.025], PAL.cream);
  box(b, [-L, 0, -0.027], [L, 0.12, 0.027], PAL.darkWood);
  b.softBox(0, 0, 3.9, 0.05, 1.04, 1.1, PAL.honey, { corner: 0.02, bevel: 0.015 });
  // Raised panels on both faces, 4 mm proud, with a relief of slim balusters.
  for (const sz of [-1, 1]) {
    const z0 = sz * 0.025;
    const z1 = sz * 0.029;
    for (let x = -L + 0.08; x < L - 0.3; x += 0.42) {
      box(b, [x, 0.2, Math.min(z0, z1)], [x + 0.36, 0.95, Math.max(z0, z1)], PAL.paper);
      for (const dx of [0.09, 0.18, 0.27]) box(b, [x + dx - 0.012, 0.26, Math.min(z0, z1) + sz * 0.0005], [x + dx + 0.012, 0.9, Math.max(z0, z1) + sz * 0.0005], PAL.wood);
    }
  }
  for (const s of [-1, 1]) b.softBox(s * (L - 0.025), 0, 0.05, 0.05, 0, 1.1, PAL.walnut, { corner: 0.005, bevel: 0.01 });
  return [b.m];
}

/** A stack of newspapers tied with string. 0.4 x 0.3 x 0.35. */
function papers(): GenMesh[] {
  const b = new Builder();
  const rnd = seeded(5);
  let y = 0;
  for (let i = 0; y < 0.295; i++) {
    const t = Math.min(0.025 + rnd() * 0.01, 0.3 - y);
    b.softBox((rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.012, 0.385 - rnd() * 0.01, 0.335 - rnd() * 0.01, y, y + t, i % 3 === 1 ? 0xe8dfcc : PAL.paper, { corner: 0.004, bevel: 0.004 });
    y += t;
  }
  box(b, [-0.006, 0, -0.17], [0.006, 0.302, 0.17], PAL.wickerDark);
  box(b, [-0.2, 0, -0.006], [0.2, 0.302, 0.006], PAL.wickerDark);
  return [b.m];
}

/** The stair wall: wainscot panels, dado rail, cream plaster, a picture rail. 4.5 x 2.8 x 0.1. */
function stairWall(): GenMesh[] {
  const b = new Builder();
  box(b, [-2.25, 0, -0.05], [2.25, 2.8, 0.05], PAL.cream);
  for (const s of [-1, 1]) {
    const z = s * 0.05;
    const zz = z + s * 0.006;
    box(b, [-2.25, 0, Math.min(z, zz)], [2.25, 0.12, Math.max(z, zz)], PAL.darkWood);
    box(b, [-2.25, 0.88, Math.min(z, zz)], [2.25, 0.92, Math.max(z, zz)], PAL.darkWood);
    box(b, [-2.25, 2.4, Math.min(z, zz)], [2.25, 2.43, Math.max(z, zz)], PAL.wood);
    for (let x = -2.15; x < 2.1; x += 0.5) box(b, [x, 0.2, Math.min(z, z + s * 0.004)], [x + 0.4, 0.8, Math.max(z, z + s * 0.004)], PAL.wood);
  }
  return [b.m];
}

/** A brass table lamp with a fabric shade for the console (lamp/hall; base at the origin). */
function tableLamp(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.07, 0], [0.07, 0.015], [0.04, 0.03], [0.05, 0.09], [0.03, 0.14], [0.01, 0.16], [0.01, 0.22]], 10, PAL.brass);
  b.lathe(0, 0, [[0.13, 0.16], [0.11, 0.25], [0.07, 0.32], [0.07, 0.325]], 12, (_i, a) => (Math.round((a / (Math.PI * 2)) * 12) % 2 ? PAL.cream : 0xeadab4), { capTop: false, capBottom: false });
  const bulb = new Builder();
  bulb.ball([0, 0.2, 0], [0.035, 0.04, 0.035], 0xfff1c4, 8, 5);
  return [b.m, { ...bulb.m, emissive: true }];
}

// ---- Soft decor (no colliders) --------------------------------------------------------------

/** A long hall runner with a border and diamond pattern. 0.8 x 0.012 x 3.0 (local x 3.0 along). */
function runner(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 3.0, 0.8, 0, 0.008, PAL.terracotta, { corner: 0.03, bevel: 0 });
  b.softBox(0, 0, 2.84, 0.64, 0.008, 0.01, PAL.cream, { corner: 0.02, bevel: 0 });
  b.softBox(0, 0, 2.74, 0.54, 0.01, 0.012, PAL.navy, { corner: 0.02, bevel: 0 });
  for (let i = 0; i < 6; i++) {
    const x = -1.15 + i * 0.46;
    b.cylinder(x, 0, 0.012, 0.0125, 0.16, 0.16, 4, PAL.mustard, 1, true);
  }
  return [b.m];
}

/** A pair of brogues. 0.24 x 0.09 x 0.26 (pair side by side). */
function shoes(col: number): GenMesh[] {
  const b = new Builder();
  for (const s of [-1, 1]) {
    const x = s * 0.06;
    b.softBox(x, 0, 0.1, 0.26, 0, 0.02, PAL.ink, { corner: 0.04, bevel: 0.005 });
    b.softBox(x, 0.02, 0.09, 0.2, 0.02, 0.07, col, { corner: 0.04, bevel: 0.03 });
    b.softBox(x, -0.07, 0.085, 0.1, 0.02, 0.09, col, { corner: 0.035, bevel: 0.02 });
    b.softBox(x, -0.04, 0.05, 0.06, 0.085, 0.091, PAL.soot, { corner: 0.02, bevel: 0 });
  }
  return [b.m];
}

/** Wellington boots, a little muddy. 0.26 x 0.28 x 0.28 (under the step height). */
function wellies(): GenMesh[] {
  const b = new Builder();
  for (const s of [-1, 1]) {
    const x = s * 0.065;
    b.softBox(x, 0.04, 0.11, 0.2, 0, 0.06, PAL.moss, { corner: 0.045, bevel: 0.02 });
    b.lathe(x, -0.02, [[0.05, 0.04], [0.052, 0.19], [0.055, 0.28]], 8, (i) => (i === 0 ? PAL.leafDark : PAL.moss), { capTop: false });
    b.lathe(x, -0.02, [[0.055, 0.28], [0.045, 0.28], [0.045, 0.22]], 8, PAL.soot, { capTop: false, capBottom: false });
    b.softBox(x, 0.04, 0.112, 0.202, 0, 0.012, 0x6b5a44, { corner: 0.045, bevel: 0 });
  }
  return [b.m];
}

/** A potted fern for corners and windowsills (soft decor on a wall). 0.4 x 0.6 x 0.4. */
function fern(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.12, 0], [0.16, 0.22], [0.17, 0.24], [0.17, 0.26], [0.15, 0.26]], 10, (i) => (i >= 2 ? 0xb06a46 : PAL.pot));
  b.cylinder(0, 0, 0.23, 0.24, 0.15, 0.15, 10, 0x4b3526, 1, true);
  const rnd = seeded(31);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + rnd() * 0.3;
    const len = 0.2 + rnd() * 0.1;
    const up = 0.18 + rnd() * 0.12;
    const p0: V3 = [Math.sin(a) * 0.03, 0.24, Math.cos(a) * 0.03];
    const p1: V3 = [Math.sin(a) * len * 0.6, 0.24 + up, Math.cos(a) * len * 0.6];
    const p2: V3 = [Math.sin(a) * Math.min(len, 0.19), 0.24 + up * 0.6, Math.cos(a) * Math.min(len, 0.19)];
    const side: V3 = [Math.cos(a) * 0.035, 0, -Math.sin(a) * 0.035];
    const col = k % 2 ? PAL.leaf : PAL.leafDark;
    b.face(p0, [p1[0] + side[0], p1[1], p1[2] + side[2]], p1, [p1[0] - side[0], p1[1], p1[2] - side[2]], col, [0, 0, 0]);
    b.triIn([p1[0] - side[0], p1[1], p1[2] - side[2]], [p1[0] + side[0], p1[1], p1[2] + side[2]], p2, col, [0, 0.9, 0]);
  }
  return [b.m];
}

/** Cardboard boxes, taped, one open flap (for halls, the cellar and the attic). 0.6 x 0.45 x 0.45. */
function boxes(): GenMesh[] {
  const b = new Builder();
  const kraft = 0xc29a66;
  b.softBox(-0.08, 0, 0.42, 0.42, 0, 0.3, kraft, { corner: 0.005, bevel: 0.004 });
  box(b, [-0.29, 0.3, -0.02], [0.13, 0.302, 0.02], 0xd8c39a);
  b.softBox(0.17, 0.05, 0.24, 0.26, 0, 0.18, 0xb68c5a, { corner: 0.004, bevel: 0.004 });
  box(b, [0.05, 0.18, 0.03], [0.29, 0.182, 0.07], 0xd8c39a);
  b.softBox(-0.08, -0.03, 0.3, 0.3, 0.3, 0.45, 0xb68c5a, { corner: 0.004, bevel: 0.004 });
  box(b, [-0.06, 0.38, 0.12], [0.1, 0.42, 0.121], PAL.ink); // a "fragile" scribble
  return [b.m];
}

/** A wall mirror in a gilt frame (hangs on a wall). 0.6 x 0.8 x 0.04. */
function mirror(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.6, 0.04, 0, 0.8, PAL.brass, { corner: 0.02, bevel: 0.015 });
  box(b, [-0.24, 0.08, 0.02], [0.24, 0.72, 0.024], 0xbfd3d6);
  box(b, [-0.2, 0.5, 0.024], [-0.12, 0.66, 0.025], 0xe6f0f0);
  return [b.m];
}

/** A wooden mantel clock (soft decor on the mantel). 0.3 x 0.24 x 0.12. */
function mantelClock(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.3, 0.12, 0, 0.03, PAL.darkWood, { corner: 0.01, bevel: 0.008 });
  b.softBox(0, 0, 0.24, 0.1, 0.03, 0.16, PAL.walnut, { corner: 0.01, bevel: 0 });
  b.lathe(0, 0, [[0.12, 0.16], [0.11, 0.2], [0.06, 0.235], [0.0, 0.24]], 10, PAL.walnut, { capBottom: false });
  b.rod([0, 0.12, 0.05], [0, 0.12, 0.056], 0.07, 0.07, 14, PAL.paper);
  b.rod([0, 0.12, 0.05], [0, 0.12, 0.054], 0.076, 0.076, 14, PAL.brass, false);
  box(b, [-0.002, 0.12, 0.056], [0.002, 0.17, 0.058], PAL.ink);
  box(b, [0.0, 0.118, 0.056], [0.035, 0.122, 0.058], PAL.ink);
  return [b.m];
}

/** A telephone with a curly cord (soft decor on the console). 0.2 x 0.12 x 0.18. */
function telephone(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.18, 0.16, 0, 0.07, PAL.ink, { corner: 0.03, bevel: 0.025 });
  b.rod([0, 0.075, 0.03], [0, 0.076, 0.03], 0.045, 0.045, 10, PAL.paper);
  b.softBox(0, -0.04, 0.2, 0.05, 0.075, 0.1, PAL.ink, { corner: 0.02, bevel: 0.015 });
  for (const s of [-1, 1]) b.ball([s * 0.085, 0.105, -0.04], [0.03, 0.02, 0.03], PAL.ink, 6, 3);
  return [b.m];
}

// ---- Disguise variants (D7: same model, variant and material for real props and disguises) ----

/** A hardback book lying flat: cover colour, page block, a band on the spine. 0.22 x 0.05 x 0.16. */
function book(cover: number, band: number): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.22, 0.16, 0, 0.008, cover, { corner: 0.004, bevel: 0.002 });
  b.softBox(0, 0, 0.22, 0.16, 0.042, 0.05, cover, { corner: 0.004, bevel: 0.002 });
  b.softBox(0.008, 0, 0.205, 0.15, 0.008, 0.042, PAL.paper, { corner: 0.002, bevel: 0 });
  box(b, [-0.11, 0.0, -0.08], [-0.098, 0.05, 0.08], cover);
  box(b, [-0.111, 0.012, -0.08], [-0.1, 0.018, 0.08], band);
  box(b, [-0.111, 0.032, -0.08], [-0.1, 0.038, 0.08], band);
  box(b, [-0.04, 0.05, -0.04], [0.06, 0.0505, 0.04], band);
  return [b.m];
}

/** A potted succulent rosette in a striped pot (cactus disguise variant c). 0.14 x 0.3 x 0.14. */
function succulent(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.05, 0], [0.065, 0.1], [0.07, 0.11], [0.07, 0.13], [0.062, 0.13]], 10, (i) => (i === 1 ? PAL.cream : PAL.dustyBlue));
  b.cylinder(0, 0, 0.12, 0.125, 0.062, 0.062, 10, 0x4b3526, 1, true);
  // Rosette: three rings of fleshy leaves, tallest in the middle, up to 0.3.
  for (const [n, r, h, col] of [
    [7, 0.055, 0.08, PAL.sage],
    [6, 0.035, 0.13, 0x9cb487],
    [4, 0.015, 0.175, 0xb7c99d],
  ] as const) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r * 20;
      const base: V3 = [Math.sin(a) * r * 0.3, 0.125, Math.cos(a) * r * 0.3];
      const tip: V3 = [Math.sin(a) * r, 0.125 + h, Math.cos(a) * r];
      b.rod(base, tip, 0.022, 0.004, 5, col);
    }
  }
  return [b.m];
}

/** A felt slipper in a check pattern (slipper disguise variant c). 0.28 x 0.08 x 0.11. */
function slipperCheck(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.28, 0.11, 0, 0.025, 0xe9dcc6, { corner: 0.04, bevel: 0.006 });
  for (let i = 0; i < 4; i++) b.softBox(0.015 + i * 0.03, 0, 0.03, 0.1, 0.025, 0.07, i % 2 ? PAL.terracotta : 0x8f3f2e, { corner: 0.004, bevel: 0 });
  b.softBox(-0.065, 0, 0.13, 0.104, 0.025, 0.045, PAL.terracotta, { corner: 0.03, bevel: 0.006 });
  b.softBox(0.06, 0, 0.13, 0.1, 0.07, 0.08, PAL.cream, { corner: 0.03, bevel: 0.006 });
  return [b.m];
}

export const HOUSE_GENERATED: Record<string, () => GenMesh[]> = {
  // Living room.
  "gen:fireplace": fireplace,
  "gen:hearth": hearth,
  "gen:log_basket": logBasket,
  "gen:footstool": footstool,
  "gen:sofa_seat": sofaSeat,
  "gen:sofa_back": sofaBack,
  "gen:sofa_legs": sofaLegs,
  "gen:floor_cushion": floorCushion,
  "gen:side_table": sideTable,
  "gen:coffee_table": coffeeTable,
  "gen:rocker": rocker,
  "gen:armchair": armchair,
  "gen:piano": piano,
  "gen:piano_keys": pianoKeys,
  "gen:piano_bench": pianoBench,
  "gen:music_stack": musicStack,
  "gen:bookcase": bookcase,
  "gen:step_stool": stepStool,
  "gen:radiogram": radiogram,
  "gen:tv_stand": tvStand,
  "gen:floor_lamp": floorLamp,
  "gen:bulb_glow": () => bulbGlow(0.06),
  "gen:yarn_basket": yarnBasket,
  "gen:curtains": curtains,
  // Hall.
  "gen:console_table": consoleTable,
  "gen:umbrella_stand": umbrellaStand,
  "gen:coat_stand": coatStand,
  "gen:shoe_rack": shoeRack,
  "gen:banister": banister,
  "gen:papers": papers,
  "gen:stair_wall": stairWall,
  "gen:table_lamp": tableLamp,
  // Soft decor.
  "gen:runner": runner,
  "gen:shoes_brown": () => shoes(0x7a4a2a),
  "gen:shoes_black": () => shoes(0x2f2a28),
  "gen:wellies": wellies,
  "gen:fern": fern,
  "gen:boxes": boxes,
  "gen:mirror": mirror,
  "gen:mantel_clock": mantelClock,
  "gen:telephone": telephone,
  // Disguise variants.
  "gen:book_b": () => book(PAL.moss, PAL.brass),
  "gen:book_c": () => book(0x9b3b34, PAL.mustard),
  "gen:succulent": succulent,
  "gen:slipper_c": slipperCheck,
};
