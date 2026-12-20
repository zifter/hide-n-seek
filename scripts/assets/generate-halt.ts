// The Branch-Line Halt, tier S (add-halt-art; add-halt-s-tier D8): models made in this repository
// (own work, MIT) in the Nooks toy-diorama style of the house set (scripts/assets/generate-house.ts):
// chunky soft boxes, bevelled tops, flat vertex colours. A small country railway halt at night:
// brick and plaster, cast iron, enamel, worn wood, brass.
//
// Collider rules as for the house set (living-hall-art D3): every model is authored at its layout
// size (x along the wall, y up, z depth, front +z, bottom centre at the origin) and the build fits
// it to its instance box; "block" items read solid to the floor on every side; "table" items take
// their legs from the compiler (tableLike); "shelves" put the back, sides and boards where the
// compiler does, with contents at most 4.5 cm deep against the back panel; "steps" are authored in
// world orientation (rising toward +x, catalog `orient: "world"`).
import { PAL, tableLike } from "./generate-house";
import { Builder, seeded, type GenMesh, type V3 } from "./mesh";

/** Halt colours on top of the house palette: night iron, enamel, railway green. */
export const HALT = {
  iron: 0x2e3236,
  ironLight: 0x4a5056,
  railGreen: 0x2f5d4a,
  railGreenLight: 0x4f7f66,
  enamelBlue: 0x274a7a,
  enamelWhite: 0xeef0ea,
  cream: 0xece0c2,
  brick: 0x9a4b38,
  tin: 0xb7bcc0,
  tinDark: 0x8d9398,
  leather: 0x7a4a2c,
  rubber: 0x262628,
  canvas: 0xd9cba6,
  burlap: 0xc8ad7c,
  glass: 0xbfd8e0,
  cake: 0xe8c27a,
  icing: 0xf5e6e0,
  jam: 0xb2343a,
} as const;

const box = (b: Builder, min: V3, max: V3, col: number) => b.box(min, max, col);

/** Shelves at the compiler's places: back panel at -z, sides at the x ends, boards at `levels` and the top. */
function shelves(w: number, h: number, d: number, levels: number[], wood: number, back: number): Builder {
  const b = new Builder();
  const W = w / 2;
  const D = d / 2;
  const t = 0.03;
  box(b, [-W, 0, -D], [W, h, -D + t], back);
  box(b, [-W, 0, -D], [-W + t, h, D], wood);
  box(b, [W - t, 0, -D], [W, h, D], wood);
  for (const lv of [...levels, h]) b.softBox(0, 0, w, d, lv - t, lv, wood, { corner: 0.005, bevel: 0.005 });
  return b;
}

// ---- Platform ----------------------------------------------------------------------------------

/**
 * Station bench, used on the platform (1.8 x 0.45 x 0.5) and in the hall (2.3 x 0.45 x 0.45): a
 * slatted seat on slim cast-iron legs. The legs are 4.5 cm, 1 cm in from the corners, so they stay
 * inside the 7 cm leg colliders at both sizes after the fit stretches the model.
 */
function bench(): GenMesh[] {
  const b = new Builder();
  const W = 0.9;
  const D = 0.25;
  b.softBox(0, 0, 1.8, 0.5, 0.4, 0.45, PAL.honey, { corner: 0.02, bevel: 0.01 });
  for (let k = 0; k < 4; k++) box(b, [-0.88, 0.449, -0.22 + k * 0.12], [0.88, 0.452, -0.14 + k * 0.12], k % 2 ? PAL.wood : PAL.honey);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W - 0.01 - 0.0225);
    const z = sz * (D - 0.01 - 0.0225);
    b.softBox(x, z, 0.045, 0.045, 0, 0.4, HALT.iron, { corner: 0.008, bevel: 0 });
  }
  return [b.m];
}

/** Four milk churns, two tall at the back, two short in front with a tin cup. 1 x 1.2 x 1. */
function churns(): GenMesh[] {
  const b = new Builder();
  const churn = (x: number, z: number, h: number) => {
    b.lathe(x, z, [[0.2, 0], [0.22, 0.03], [0.22, h * 0.62], [0.16, h * 0.78], [0.1, h * 0.86], [0.1, h * 0.95], [0.12, h * 0.97], [0.12, h]], 12, (i) => (i === 1 ? HALT.tinDark : HALT.tin));
    b.cylinder(x, z, h, h + 0.02, 0.08, 0.08, 10, HALT.tinDark, 1, true);
    for (const s of [-1, 1]) b.rod([x + s * 0.17, h * 0.72, z], [x + s * 0.2, h * 0.82, z], 0.012, 0.012, 4, HALT.tinDark);
  };
  churn(-0.25, -0.25, 1.18);
  churn(0.25, -0.25, 1.1);
  churn(-0.25, 0.25, 0.85);
  churn(0.25, 0.25, 0.8);
  // Painted ownership bands.
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]] as const) b.cylinder(x, z, 0.3, 0.34, 0.223, 0.223, 12, HALT.railGreen, 1, false);
  return [b.m];
}

/** Crate steps rising toward +x: three stacks at 0.29, 0.58 and 0.87. 1.5 x 0.87 x 0.45. */
function crateSteps(levels: number[], w: number, d: number, col: (i: number) => number): GenMesh[] {
  const b = new Builder();
  const n = levels.length;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n;
    const x1 = w / 2;
    const top = levels[i]!;
    // One crate per level band within this step's column (each column spans to the east end).
    const y0 = i === 0 ? 0 : levels[i - 1]!;
    b.softBox((x0 + x1) / 2, 0, x1 - x0, d, y0, top, col(i), { corner: 0.01, bevel: 0.008 });
    // Slats and a stencilled band on the front and the west face.
    for (const fy of [y0 + (top - y0) * 0.3, y0 + (top - y0) * 0.65]) box(b, [x0, fy, d / 2], [x1, fy + 0.025, d / 2 + 0.004], PAL.darkWood);
    box(b, [x0 - 0.004, y0 + 0.02, -d / 2 + 0.03], [x0, top - 0.02, -d / 2 + 0.06], PAL.darkWood);
    box(b, [x0 - 0.004, y0 + 0.02, d / 2 - 0.06], [x0, top - 0.02, d / 2 - 0.03], PAL.darkWood);
  }
  return [b.m];
}

/** Cast-iron canopy pillar: a full-width plinth, a fluted shaft and a bracket capital. 0.24 x 3 x 0.24. */
function pillar(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.24, 0.24, 0, 0.32, HALT.railGreen, { corner: 0.02, bevel: 0.02 });
  b.lathe(0, 0, [[0.1, 0.32], [0.09, 0.4], [0.08, 2.55], [0.1, 2.65], [0.12, 2.75]], 8, HALT.railGreen);
  b.softBox(0, 0, 0.24, 0.24, 2.75, 3, HALT.railGreenLight, { corner: 0.01, bevel: 0.01 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.rod([Math.sin(a) * 0.082, 0.45, Math.cos(a) * 0.082], [Math.sin(a) * 0.072, 2.5, Math.cos(a) * 0.072], 0.008, 0.008, 3, HALT.railGreenLight);
  }
  return [b.m];
}

/** Timetable shelf: a board on two iron brackets (the brackets stay within the board's depth). 1.5 x 0.05 x 0.4. */
function timetableShelf(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.5, 0.4, 0, 0.05, PAL.honey, { corner: 0.01, bevel: 0.01 });
  for (const x of [-0.55, 0.55]) box(b, [x - 0.015, 0.0, -0.2], [x + 0.015, 0.012, 0.15], HALT.iron);
  return [b.m];
}

/** Luggage trolley: iron frame, plank deck and a stack of cases and a hatbox. 1.5 x 0.5 x 0.8. */
function trolley(): GenMesh[] {
  const b = new Builder();
  // Wheels and axle under the deck (0.12 high: too low for a mouse, as the collider says).
  for (const x of [-0.55, 0.55]) for (const z of [-0.36, 0.36]) b.rod([x, 0.06, z - 0.03], [x, 0.06, z + 0.03], 0.06, 0.06, 10, HALT.iron);
  b.softBox(0, 0, 1.5, 0.8, 0.1, 0.18, PAL.wood, { corner: 0.01, bevel: 0.01 });
  for (let k = 0; k < 6; k++) box(b, [-0.75 + k * 0.25, 0.18, -0.4], [-0.745 + k * 0.25, 0.182, 0.4], PAL.darkWood);
  // Cases: leather, canvas and a tin trunk, filling the box to 0.5.
  b.softBox(-0.38, -0.05, 0.7, 0.66, 0.18, 0.36, HALT.leather, { corner: 0.03, bevel: 0.02 });
  b.softBox(0.36, 0.0, 0.74, 0.78, 0.18, 0.4, HALT.tinDark, { corner: 0.02, bevel: 0.015 });
  b.softBox(-0.36, 0.05, 0.6, 0.5, 0.36, 0.5, HALT.canvas, { corner: 0.03, bevel: 0.02 });
  b.cylinder(0.32, 0.0, 0.4, 0.5, 0.18, 0.18, 12, PAL.rose, 1, true);
  for (const [x, y, z] of [[-0.38, 0.27, 0.285], [0.36, 0.29, 0.392], [-0.36, 0.43, 0.3]] as const) box(b, [x - 0.04, y - 0.01, z], [x + 0.04, y + 0.01, z + 0.006], PAL.brass);
  b.rod([0.75, 0.18, -0.3], [0.75, 0.48, -0.3], 0.015, 0.015, 5, HALT.iron);
  b.rod([0.75, 0.18, 0.3], [0.75, 0.48, 0.3], 0.015, 0.015, 5, HALT.iron);
  b.rod([0.75, 0.48, -0.3], [0.75, 0.48, 0.3], 0.018, 0.018, 5, HALT.iron);
  return [b.m];
}

/** Wooden flower tub with geraniums inside its box. 1.2 x 0.5 x 0.8. */
function tub(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.2, 0.8, 0, 0.34, HALT.railGreen, { corner: 0.03, bevel: 0.02 });
  for (const y of [0.06, 0.28]) b.softBox(0, 0, 1.21, 0.81, y, y + 0.03, HALT.iron, { corner: 0.03, bevel: 0 });
  b.softBox(0, 0, 1.12, 0.72, 0.32, 0.34, 0x4b3526, { corner: 0.02, bevel: 0 });
  const rnd = seeded(41);
  for (let i = 0; i < 14; i++) {
    const x = -0.48 + (i % 7) * 0.16 + (rnd() - 0.5) * 0.04;
    const z = i < 7 ? -0.16 : 0.16;
    b.ball([x, 0.4, z], [0.08, 0.06, 0.08], PAL.leafDark, 6, 3);
    b.ball([x + 0.02, 0.47, z], [0.035, 0.03, 0.035], i % 3 ? 0xc8403a : PAL.rose, 5, 3);
  }
  return [b.m];
}

// ---- Ticket office ----------------------------------------------------------------------------

/** The clerk's long desk: green baize top, turned legs, a drawer apron. 3 x 0.75 x 1 (local x along). */
function clerkDesk(): GenMesh[] {
  const b = tableLike([3, 0.75, 1], PAL.walnut, PAL.walnut, { turned: true, apron: PAL.darkWood, topCol: PAL.walnut });
  // Green baize inlaid flush in the top (anything above the top would squash the fitted model).
  b.softBox(0, 0, 2.7, 0.8, 0.749, 0.752, HALT.railGreen, { corner: 0.02, bevel: 0 });
  return [b.m];
}

/** Clerk's chair without a back (the collider is the seat only): round leather seat. 0.45. */
function chair(): GenMesh[] {
  const b = tableLike([0.45, 0.45, 0.45], PAL.walnut, PAL.walnut, { turned: true });
  b.cylinder(0, 0, 0.449, 0.452, 0.18, 0.18, 12, HALT.leather, 1, true);
  return [b.m];
}

/** Iron safe with a brass dial and handle on a plinth. 1 x 1.2 x 0.8. */
function safe(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1, 0.8, 0, 0.08, HALT.iron, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0, 0.98, 0.78, 0.08, 1.2, 0x3a4a44, { corner: 0.04, bevel: 0.04 });
  box(b, [-0.4, 0.18, 0.39], [0.4, 1.1, 0.4], 0x324039);
  box(b, [-0.36, 0.22, 0.4], [0.36, 1.06, 0.404], PAL.brass);
  box(b, [-0.34, 0.24, 0.404], [0.34, 1.04, 0.406], 0x324039);
  b.rod([0.1, 0.7, 0.406], [0.1, 0.7, 0.43], 0.07, 0.07, 14, PAL.brass);
  b.rod([-0.2, 0.62, 0.406], [-0.2, 0.62, 0.43], 0.025, 0.025, 8, PAL.brass);
  b.rod([-0.2, 0.62, 0.43], [-0.2, 0.5, 0.43], 0.012, 0.012, 5, PAL.brass);
  box(b, [-0.2, 0.98, 0.406], [0.2, 1.02, 0.41], PAL.brass);
  return [b.m];
}

/** The ticket rack: shelves at 0.3 and 0.8, top at 2; ticket bundles against the back. 1.6 x 2 x 0.5. */
function ticketRack(): GenMesh[] {
  const b = shelves(1.6, 2, 0.5, [0.3, 0.8], PAL.walnut, PAL.darkWood);
  const cols = [0xd8c07a, 0x9fc0d8, 0xd89f9f, 0xa8c89a, HALT.cream];
  const rnd = seeded(5);
  for (const lv of [0.03, 0.3, 0.8, 1.35]) {
    for (let i = 0; i < 12; i++) {
      const x = -0.74 + i * 0.122;
      const h = 0.05 + rnd() * 0.04;
      box(b, [x, lv, -0.22], [x + 0.1, lv + h, -0.22 + 0.04], cols[(i + Math.round(lv * 10)) % cols.length]!);
    }
  }
  return [b.m];
}

/** Tea table: a small table with a tin tray inlaid in its top. 1 x 0.75 x 0.8. */
function trayTable(): GenMesh[] {
  const b = tableLike([1, 0.75, 0.8], PAL.honey, PAL.wood, { turned: true });
  b.softBox(0, 0, 0.6, 0.4, 0.749, 0.753, HALT.tin, { corner: 0.03, bevel: 0 });
  return [b.m];
}

/** Wicker waste-paper basket with crumpled paper. 0.5 x 0.5 x 0.5. */
function wasteBasket(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.5, 0.5, 0, 0.46, PAL.wicker, { corner: 0.08, bevel: 0.02, seg: 2 });
  for (let k = 0; k < 4; k++) b.softBox(0, 0, 0.505, 0.505, 0.06 + k * 0.1, 0.075 + k * 0.1, PAL.wickerDark, { corner: 0.08, bevel: 0, seg: 2 });
  for (const [x, z] of [[-0.08, -0.06], [0.1, 0.05], [0.0, 0.12]] as const) b.ball([x, 0.46, z], [0.07, 0.04, 0.07], HALT.enamelWhite, 6, 3);
  return [b.m];
}

// ---- Waiting hall ------------------------------------------------------------------------------

/**
 * Cast-iron station stove: a square firebox body with rounded corners (it fills its collider, so
 * it hides what the server hides), a glowing fire door, a brass band and a domed top with a flue
 * collar. 1 x 1 x 0.8.
 */
function stove(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1, 0.8, 0, 0.12, HALT.iron, { corner: 0.04, bevel: 0.02 });
  b.softBox(0, 0, 0.97, 0.78, 0.12, 0.76, HALT.iron, { corner: 0.12, bevel: 0, seg: 3 });
  b.softBox(0, 0, 0.985, 0.79, 0.4, 0.44, HALT.ironLight, { corner: 0.12, bevel: 0, seg: 3 });
  b.softBox(0, 0, 0.99, 0.795, 0.72, 0.76, PAL.brass, { corner: 0.12, bevel: 0, seg: 3 });
  b.softBox(0, 0, 0.97, 0.78, 0.76, 0.92, HALT.iron, { corner: 0.14, bevel: 0.12, seg: 3 });
  b.cylinder(0, 0, 0.92, 1.0, 0.12, 0.12, 12, HALT.ironLight, 1, true);
  // The fire door, glowing (the stove-glow mood), and a vent row.
  box(b, [-0.18, 0.18, 0.39], [0.18, 0.38, 0.4], 0x1c1a19);
  box(b, [-0.14, 0.21, 0.395], [0.14, 0.35, 0.402], 0xe0763a);
  for (let k = 0; k < 4; k++) box(b, [-0.12 + k * 0.07, 0.52, 0.39], [-0.09 + k * 0.07, 0.6, 0.397], 0xb8562e);
  return [b.m];
}

/**
 * The stove's flue pipe (owner decision, add-halt-art): a cast-iron pipe from the stove top to the
 * ceiling with joint collars, a brass damper ring and a ceiling flange, filling its 0.15 m collider.
 * 0.15 x 2 x 0.15 (bottom at the stove top).
 */
function stoveFlue(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.075, 0], [0.075, 0.06], [0.068, 0.08], [0.068, 1.92], [0.075, 1.94], [0.075, 2]], 10, HALT.iron);
  for (const y of [0.5, 1.0, 1.5]) b.cylinder(0, 0, y, y + 0.03, 0.074, 0.074, 10, HALT.ironLight, 1, false);
  b.cylinder(0, 0, 0.3, 0.34, 0.075, 0.075, 10, PAL.brass, 1, false);
  return [b.m];
}

/** Warming shelf: an iron-banded wooden box with a kettle on it. 1 x 0.58 x 0.5. */
function stoveShelf(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1, 0.5, 0, 0.5, PAL.darkWood, { corner: 0.02, bevel: 0.015 });
  for (const y of [0.05, 0.45]) b.softBox(0, 0, 1.005, 0.505, y, y + 0.03, HALT.iron, { corner: 0.02, bevel: 0 });
  b.lathe(0.18, 0, [[0.07, 0.5], [0.08, 0.53], [0.06, 0.57], [0.02, 0.58]], 10, HALT.tinDark);
  return [b.m];
}

/** Stove fender: a tiled hearth slab with a brass rail. 1 x 0.29 x 0.5. */
function fender(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1, 0.5, 0, 0.22, HALT.brick, { corner: 0.02, bevel: 0.01 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.softBox(-0.375 + i * 0.25, -0.125 + j * 0.25, 0.24, 0.24, 0.22, 0.24, (i + j) % 2 ? PAL.stone : 0xd8d0c0, { corner: 0.004, bevel: 0 });
  b.rod([-0.48, 0.27, 0.22], [0.48, 0.27, 0.22], 0.018, 0.018, 6, PAL.brass);
  for (const x of [-0.48, 0.48]) b.rod([x, 0.22, 0.22], [x, 0.27, 0.22], 0.015, 0.015, 5, PAL.brass);
  return [b.m];
}

/** Coal scuttle: a square iron hod of coal with a brass handle (fills its box). 0.35 x 0.45 x 0.35. */
function scuttle(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.35, 0.35, 0, 0.38, HALT.iron, { corner: 0.04, bevel: 0.01 });
  b.softBox(0, 0, 0.3, 0.3, 0.37, 0.385, 0x1a1a1a, { corner: 0.03, bevel: 0 });
  const rnd = seeded(9);
  for (let i = 0; i < 6; i++) b.ball([(rnd() - 0.5) * 0.18, 0.39 + rnd() * 0.02, (rnd() - 0.5) * 0.18], [0.04, 0.025, 0.04], 0x222222, 5, 3);
  b.rod([-0.16, 0.38, 0], [0, 0.45, 0], 0.01, 0.01, 4, PAL.brass);
  b.rod([0, 0.45, 0], [0.16, 0.38, 0], 0.01, 0.01, 4, PAL.brass);
  return [b.m];
}

/** Paper bundles tied with string, two steps rising toward +x (0.29, 0.58). 1 x 0.58 x 0.8. */
function paperBundles(): GenMesh[] {
  return crateSteps([0.29, 0.58], 1, 0.8, (i) => (i ? 0xe8dfcc : HALT.cream));
}

/** Newspaper stand: a green kiosk box with papers on its sloped front. 0.8 x 1 x 0.8. */
function newsstand(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.8, 0.8, 0, 0.85, HALT.railGreen, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0, 0.8, 0.8, 0.85, 1.0, HALT.railGreenLight, { corner: 0.03, bevel: 0.03 });
  const cols = [HALT.enamelWhite, 0xe9d9a8, 0xf0e6dc, 0xd9e4ee];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const y = 0.2 + r * 0.2;
    box(b, [-0.34 + c * 0.235, y, 0.4], [-0.14 + c * 0.235, y + 0.16, 0.405], cols[(r + c) % cols.length]!);
    box(b, [-0.32 + c * 0.235, y + 0.12, 0.405], [-0.16 + c * 0.235, y + 0.135, 0.407], HALT.iron);
  }
  box(b, [-0.36, 0.9, 0.4], [0.36, 0.97, 0.405], HALT.enamelBlue);
  return [b.m];
}

/** Lost-property shelves: board at 0.3, top at 0.8; hats, a glove and a parcel against the back. 1.5 x 0.8 x 0.8. */
function lostShelves(): GenMesh[] {
  const b = shelves(1.5, 0.8, 0.8, [0.3], PAL.wood, PAL.darkWood);
  b.softBox(-0.45, -0.35, 0.3, 0.04, 0.03, 0.2, HALT.canvas, { corner: 0.01, bevel: 0.005 });
  b.softBox(0.3, -0.35, 0.4, 0.04, 0.3, 0.42, HALT.leather, { corner: 0.01, bevel: 0.005 });
  box(b, [0.55, 0.03, -0.37], [0.6, 0.27, -0.34], HALT.ironLight);
  b.softBox(-0.2, 0, 0.6, 0.7, 0.799, 0.802, HALT.cream, { corner: 0.02, bevel: 0 });
  return [b.m];
}

/** Potted palm: a square planter (full width at mouse height) and fronds within the box. 0.7 x 1.5 x 0.7. */
function palm(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.7, 0.7, 0, 0.5, PAL.terracotta, { corner: 0.04, bevel: 0.03 });
  box(b, [-0.36, 0.42, -0.36], [0.36, 0.46, 0.36], 0xa85a40);
  b.softBox(0, 0, 0.62, 0.62, 0.5, 0.52, 0x4b3526, { corner: 0.03, bevel: 0 });
  b.rod([0, 0.5, 0], [0.02, 1.0, 0.01], 0.05, 0.04, 6, PAL.wickerDark);
  const rnd = seeded(17);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rnd() * 0.4;
    const reach = 0.3;
    const tip: V3 = [Math.sin(a) * reach, 1.05 + rnd() * 0.4, Math.cos(a) * reach];
    const mid: V3 = [Math.sin(a) * reach * 0.6, 1.25 + rnd() * 0.2, Math.cos(a) * reach * 0.6];
    const side: V3 = [Math.cos(a) * 0.06, 0, -Math.sin(a) * 0.06];
    const col = k % 2 ? PAL.leaf : PAL.leafDark;
    b.face([0.02, 1.0, 0.01], [mid[0] + side[0], mid[1], mid[2] + side[2]], mid, [mid[0] - side[0], mid[1], mid[2] - side[2]], col, [0, 0.8, 0]);
    b.triIn([mid[0] - side[0], mid[1], mid[2] - side[2]], [mid[0] + side[0], mid[1], mid[2] + side[2]], tip, col, [0, 1.6, 0]);
  }
  return [b.m];
}

// ---- Café -------------------------------------------------------------------------------------

/** The café counter: a panelled wooden base with a glazed cake case in its front. 3 x 0.9 x 0.8. */
function cafeCounter(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 3, 0.8, 0, 0.1, PAL.walnut, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0, 2.98, 0.78, 0.1, 0.84, PAL.darkWood, { corner: 0.02, bevel: 0 });
  b.softBox(0, 0, 3, 0.8, 0.84, 0.9, PAL.honey, { corner: 0.03, bevel: 0.02 });
  // The glazed case: three bays with shelves of cakes behind glass (the glass sits on the face).
  for (let i = 0; i < 3; i++) {
    const x0 = -1.4 + i * 0.95;
    box(b, [x0, 0.2, 0.37], [x0 + 0.85, 0.78, 0.39], 0x3a2a20);
    for (const [y, cols] of [[0.24, [HALT.cake, HALT.jam, HALT.icing]], [0.52, [HALT.icing, HALT.cake, 0x8a5030]]] as const) {
      cols.forEach((c, k) => b.cylinder(x0 + 0.15 + k * 0.28, 0.27, y, y + 0.09, 0.09, 0.09, 10, c, 1, true));
    }
    box(b, [x0, 0.2, 0.39], [x0 + 0.85, 0.78, 0.395], HALT.glass);
    for (const y of [0.2, 0.49, 0.78]) box(b, [x0, y - 0.01, 0.39], [x0 + 0.85, y + 0.01, 0.4], PAL.brass);
  }
  return [b.m];
}

/** Café table: square top with a lace cloth corner, turned legs. 0.9 x 0.75 x 0.9. */
function cafeTable(): GenMesh[] {
  const b = tableLike([0.9, 0.75, 0.9], PAL.honey, PAL.walnut, { turned: true });
  b.softBox(0, 0, 0.6, 0.6, 0.75, 0.753, HALT.enamelWhite, { corner: 0.05, bevel: 0 });
  b.softBox(0, 0, 0.12, 0.12, 0.753, 0.756, 0xd04a5a, { corner: 0.02, bevel: 0 });
  return [b.m];
}

/** A wooden crate of apples, nails on its slats. 0.45 x 0.45 x 0.45 (the build fits it to 0.5 x 0.45 x 0.8 too). */
function crate(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.45, 0.45, 0, 0.4, PAL.wood, { corner: 0.01, bevel: 0.008 });
  for (const y of [0.08, 0.2, 0.32]) {
    box(b, [-0.226, y, -0.226], [0.226, y + 0.02, 0.226], PAL.darkWood);
  }
  b.softBox(0, 0, 0.41, 0.41, 0.4, 0.405, 0x4b3526, { corner: 0.005, bevel: 0 });
  for (let i = 0; i < 9; i++) b.ball([-0.13 + (i % 3) * 0.13, 0.42, -0.13 + Math.floor(i / 3) * 0.13], [0.055, 0.045, 0.055], i % 2 ? 0xc8403a : 0x9fbf4a, 6, 3);
  return [b.m];
}

// ---- Kitchen ----------------------------------------------------------------------------------

/** Flour sacks: three plump sacks, one lying across. 0.7 x 0.5 x 1.2 (local x 1.2 along). */
function flourSacks(): GenMesh[] {
  const b = new Builder();
  for (const x of [-0.38, 0.0, 0.38]) {
    b.softBox(x, 0, 0.38, 0.66, 0, 0.36, HALT.burlap, { corner: 0.12, bevel: 0.1, seg: 3, bottomBevel: 0.03 });
    box(b, [x - 0.08, 0.18, 0.328], [x + 0.08, 0.26, 0.332], HALT.enamelBlue);
  }
  b.softBox(0, 0, 1.0, 0.4, 0.33, 0.5, 0xd2b88a, { corner: 0.14, bevel: 0.07, seg: 3 });
  return [b.m];
}

/** Larder shelves: boards at 0.3 and 0.8, top at 1.9; jars and tins against the back. 2 x 1.9 x 0.5. */
function larder(): GenMesh[] {
  const b = shelves(2, 1.9, 0.5, [0.3, 0.8], PAL.cream, 0xd8ccb0);
  const cols = [HALT.jam, 0xd9a441, 0x8fa77a, HALT.tin, 0xe8dcc8];
  for (const lv of [0.03, 0.3, 0.8, 1.3]) {
    for (let i = 0; i < 9; i++) {
      const x = -0.9 + i * 0.2;
      const h = 0.12 + (i % 3) * 0.03;
      b.cylinder(x, -0.218, lv, lv + h, 0.02, 0.02, 6, cols[(i + Math.round(lv * 10)) % cols.length]!, 1, true);
    }
  }
  return [b.m];
}

/** Kitchen range: black cast-iron range with an oven, a hob rail and a back plate. 1.5 x 1.1 x 0.7. */
function range(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.5, 0.7, 0, 0.82, HALT.iron, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, 0, 1.52, 0.72, 0.82, 0.86, HALT.ironLight, { corner: 0.02, bevel: 0.01 });
  b.softBox(0, -0.3, 1.5, 0.1, 0.86, 1.1, HALT.iron, { corner: 0.02, bevel: 0.02 });
  for (const [x0, x1] of [[-0.66, -0.06], [0.06, 0.66]] as const) {
    box(b, [x0, 0.15, 0.35], [x1, 0.65, 0.355], 0x3a3e42);
    box(b, [x0 + 0.1, 0.55, 0.355], [x1 - 0.1, 0.58, 0.37], PAL.brass);
  }
  for (const x of [-0.4, 0.0, 0.4]) b.cylinder(x, 0.05, 0.86, 0.865, 0.13, 0.13, 12, 0x1e1c1b, 1, true);
  b.lathe(0.4, 0.05, [[0.12, 0.865], [0.13, 0.98], [0.12, 1.0]], 10, HALT.tin);
  b.rod([-0.74, 0.75, 0.36], [0.74, 0.75, 0.36], 0.012, 0.012, 6, PAL.brass);
  return [b.m];
}

/** Wall sink on its raised box: white enamel basin, a wooden drainer and brass taps. 1.1 x 0.6 x 0.6. */
function sink(): GenMesh[] {
  const b = new Builder();
  const y0 = 0.5;
  b.softBox(-0.2, 0, 0.7, 0.6, y0, y0 + 0.3, HALT.enamelWhite, { corner: 0.04, bevel: 0.02 });
  box(b, [-0.5, y0 + 0.12, -0.25], [0.1, y0 + 0.301, 0.25], 0xd8dcd8);
  // The drainer sits on a cupboard as deep as the basin, so the raised box reads solid all round.
  b.softBox(0.35, 0, 0.4, 0.6, y0, y0 + 0.22, PAL.darkWood, { corner: 0.01, bevel: 0.005 });
  b.softBox(0.35, 0, 0.4, 0.6, y0 + 0.22, y0 + 0.3, PAL.honey, { corner: 0.01, bevel: 0.005 });
  for (let k = 0; k < 5; k++) box(b, [0.17 + k * 0.08, y0 + 0.3, -0.26], [0.2 + k * 0.08, y0 + 0.305, 0.26], PAL.wood);
  b.softBox(0, -0.28, 1.1, 0.04, y0 + 0.3, y0 + 0.6, 0xe6efee, { corner: 0.005, bevel: 0 });
  for (const x of [-0.3, -0.1]) {
    b.rod([x, y0 + 0.45, -0.26], [x, y0 + 0.45, -0.16], 0.012, 0.012, 6, PAL.brass);
    b.rod([x, y0 + 0.45, -0.16], [x, y0 + 0.4, -0.16], 0.01, 0.01, 6, PAL.brass);
  }
  return [b.m];
}

// ---- Staff corridor ---------------------------------------------------------------------------

/** The parcel belt body: iron side skirts, end drums and a dark rubber top (the dresser lays the scrolling surface on it). 6 x 0.25 x 0.6. */
function belt(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 6, 0.6, 0, 0.21, HALT.railGreen, { corner: 0.03, bevel: 0.01 });
  b.softBox(0, 0, 6, 0.6, 0.21, 0.25, HALT.rubber, { corner: 0.05, bevel: 0.015 });
  for (const s of [-1, 1]) {
    b.rod([s * 2.94, 0.18, -0.29], [s * 2.94, 0.18, 0.29], 0.06, 0.06, 10, HALT.ironLight);
    // Rivets along the skirts and a yellow-black hazard band at each end.
    for (let k = 0; k < 7; k++) b.ball([s * 0.0 - 2.4 + k * 0.8, 0.1, s * 0.301], [0.012, 0.012, 0.006], HALT.ironLight, 4, 3);
    for (let k = 0; k < 4; k++) box(b, [s * 2.9 - 0.06 + k * 0.03 * s, 0.05, -0.302], [s * 2.9 - 0.045 + k * 0.03 * s, 0.17, 0.302], k % 2 ? 0x1c1c1c : 0xe2b83a);
  }
  return [b.m];
}

/** Staff lockers: four steel doors with vents, numbers and a padlock. 1.4 x 1.8 x 0.4. */
function lockers(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.4, 0.4, 0, 1.8, 0x5d7f8f, { corner: 0.01, bevel: 0.01 });
  for (let i = 0; i < 4; i++) {
    const x0 = -0.68 + i * 0.345;
    box(b, [x0, 0.06, 0.2], [x0 + 0.33, 1.74, 0.204], 0x6c90a0);
    for (let k = 0; k < 4; k++) box(b, [x0 + 0.08, 1.5 - k * 0.04, 0.204], [x0 + 0.25, 1.51 - k * 0.04, 0.206], 0x3f5c68);
    box(b, [x0 + 0.13, 1.6, 0.204], [x0 + 0.2, 1.66, 0.206], HALT.enamelWhite);
    box(b, [x0 + 0.27, 0.86, 0.204], [x0 + 0.3, 0.98, 0.212], HALT.tin);
  }
  b.rod([0.0, 0.88, 0.215], [0.0, 0.88, 0.23], 0.02, 0.02, 6, PAL.brass);
  return [b.m];
}

/** Boot rack: a slatted rack with three pairs of work boots filling it. 1 x 0.4 x 0.4. */
function bootRack(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1, 0.4, 0, 0.06, PAL.wood, { corner: 0.01, bevel: 0.005 });
  for (const s of [-1, 1]) box(b, [s * 0.5 - (s > 0 ? 0.03 : 0), 0, -0.2], [s * 0.5 + (s < 0 ? 0.03 : 0), 0.4, 0.2], PAL.wood);
  box(b, [-0.5, 0.37, -0.2], [0.5, 0.4, 0.2], PAL.wood);
  box(b, [-0.5, 0.0, -0.2], [0.5, 0.4, -0.17], PAL.darkWood);
  // A toe rail across the front at mouse height (the collider is a solid block).
  box(b, [-0.5, 0.12, 0.17], [0.5, 0.2, 0.2], PAL.wood);
  for (let i = 0; i < 6; i++) {
    const x = -0.39 + i * 0.156;
    b.softBox(x, 0.02, 0.13, 0.34, 0.06, 0.12, HALT.rubber, { corner: 0.05, bevel: 0.02 });
    b.lathe(x, -0.06, [[0.055, 0.12], [0.06, 0.3], [0.062, 0.34]], 8, i % 2 ? 0x3a3a2e : 0x4a3a2a, { capTop: false });
  }
  return [b.m];
}

// ---- Lamps (ceiling, `mount: "ceiling"`; the dresser hangs the top at the ceiling) ------------

function bulb(y: number, r: number): GenMesh {
  const b = new Builder();
  b.ball([0, y, 0], [r, r * 1.2, r], 0xfff1c4, 8, 5);
  return { ...b.m, emissive: true };
}

/** Platform gas lantern hanging from the canopy on a rod: a square glazed lantern with a cap. */
function lampPlatform(): GenMesh[] {
  const b = new Builder();
  b.rod([0, 0.4, 0], [0, 0.7, 0], 0.012, 0.012, 6, HALT.railGreen);
  b.lathe(0, 0, [[0.02, 0.38], [0.14, 0.3], [0.1, 0.28]], 4, HALT.railGreen, { phase: Math.PI / 4 });
  for (const [x, z] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]] as const) b.rod([x, 0.08, z], [x * 1.25, 0.3, z * 1.25], 0.008, 0.008, 4, HALT.railGreen);
  b.lathe(0, 0, [[0.09, 0.06], [0.1, 0.08], [0.02, 0.1]], 4, HALT.railGreen, { phase: Math.PI / 4 });
  return [b.m, bulb(0.18, 0.06)];
}

/** Ticket office: a green enamel shade hung low over the desk. */
function lampTicket(): GenMesh[] {
  const b = new Builder();
  b.cylinder(0, 0, 0.3, 0.9, 0.006, 0.006, 6, 0x2b2b2b, 1, false);
  b.lathe(0, 0, [[0.22, 0.12], [0.2, 0.16], [0.08, 0.28], [0.04, 0.3]], 14, HALT.railGreen, { capBottom: false });
  b.lathe(0, 0, [[0.215, 0.119], [0.075, 0.27]], 14, HALT.cream, { capTop: false, capBottom: false });
  return [b.m, bulb(0.15, 0.05)];
}

/** Café: an opal glass globe on a brass rose. */
function lampCafe(): GenMesh[] {
  const b = new Builder();
  b.cylinder(0, 0, 0.36, 0.7, 0.01, 0.01, 6, PAL.brass, 1, false);
  b.lathe(0, 0, [[0.05, 0.33], [0.06, 0.36]], 10, PAL.brass);
  return [b.m, bulb(0.2, 0.13)];
}

/** Corridor: a caged bulkhead work light. */
function lampCorridor(): GenMesh[] {
  const b = new Builder();
  b.cylinder(0, 0, 0.26, 0.32, 0.12, 0.12, 12, HALT.iron, 1, true);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.rod([Math.sin(a) * 0.1, 0.26, Math.cos(a) * 0.1], [Math.sin(a) * 0.06, 0.08, Math.cos(a) * 0.06], 0.006, 0.006, 3, HALT.iron);
  }
  return [b.m, bulb(0.16, 0.07)];
}

/**
 * Waiting hall: a brass station gasolier (owner decision, add-halt-art): a ceiling rose and rod,
 * a brass ring with four arms and four frosted tulip shades, the bulbs lit. About 0.8 m across.
 */
function lampHallStation(): GenMesh[] {
  const b = new Builder();
  b.lathe(0, 0, [[0.08, 0.84], [0.06, 0.86], [0.0, 0.87]], 10, PAL.brass, { capBottom: true });
  b.cylinder(0, 0, 0.36, 0.84, 0.012, 0.012, 6, PAL.brass, 1, false);
  b.lathe(0, 0, [[0.03, 0.3], [0.06, 0.34], [0.04, 0.38]], 10, PAL.brass);
  const glow = new Builder();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const x = Math.sin(a) * 0.32;
    const z = Math.cos(a) * 0.32;
    b.rod([Math.sin(a) * 0.05, 0.34, Math.cos(a) * 0.05], [x, 0.3, z], 0.01, 0.01, 5, PAL.brass);
    b.rod([x, 0.3, z], [x, 0.22, z], 0.012, 0.012, 5, PAL.brass);
    // Frosted tulip shade, open at the bottom, around the bulb.
    b.lathe(x, z, [[0.03, 0.22], [0.07, 0.18], [0.09, 0.1], [0.1, 0.06]], 10, 0xf1ead6, { capTop: true, capBottom: false });
    glow.ball([x, 0.1, z], [0.045, 0.05, 0.045], 0xfff1c4, 8, 5);
  }
  // A brass ring joining the arms.
  for (let k = 0; k < 12; k++) {
    const a0 = (k / 12) * Math.PI * 2;
    const a1 = ((k + 1) / 12) * Math.PI * 2;
    b.rod([Math.sin(a0) * 0.2, 0.32, Math.cos(a0) * 0.2], [Math.sin(a1) * 0.2, 0.32, Math.cos(a1) * 0.2], 0.008, 0.008, 4, PAL.brass, false);
  }
  return [b.m, { ...glow.m, emissive: true }];
}

// ---- Soft decor (on walls and on surfaces, below the step height) ------------------------------

/** Timetable board (on the wall above the shelf): a framed enamel board with lines. 1.4 x 0.8 x 0.04. */
function timetableBoard(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.4, 0.04, 0, 0.8, PAL.walnut, { corner: 0.01, bevel: 0.01 });
  box(b, [-0.65, 0.05, 0.02], [0.65, 0.75, 0.024], HALT.enamelWhite);
  box(b, [-0.6, 0.64, 0.024], [0.6, 0.71, 0.026], HALT.enamelBlue);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) box(b, [-0.58 + c * 0.42, 0.1 + r * 0.065, 0.024], [-0.3 + c * 0.42, 0.115 + r * 0.065, 0.026], HALT.iron);
  return [b.m];
}

/** An enamel station sign: blue with a white border and a white band of "letters". 1.6 x 0.4 x 0.04. */
function enamelSign(): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 1.6, 0.04, 0, 0.4, HALT.enamelWhite, { corner: 0.06, bevel: 0.01 });
  b.softBox(0, 0.002, 1.5, 0.04, 0.04, 0.36, HALT.enamelBlue, { corner: 0.05, bevel: 0 });
  for (let i = 0; i < 9; i++) box(b, [-0.62 + i * 0.14, 0.13, 0.022], [-0.54 + i * 0.14, 0.27, 0.024], HALT.enamelWhite);
  return [b.m];
}

/** A round station clock on a wall bracket. 0.5 x 0.5 x 0.12. */
function stationClock(): GenMesh[] {
  const b = new Builder();
  b.rod([0, 0.25, -0.06], [0, 0.25, 0.04], 0.24, 0.24, 18, HALT.iron);
  b.rod([0, 0.25, 0.04], [0, 0.25, 0.045], 0.21, 0.21, 18, HALT.enamelWhite);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    box(b, [Math.sin(a) * 0.18 - 0.006, 0.25 + Math.cos(a) * 0.18 - 0.006, 0.045], [Math.sin(a) * 0.18 + 0.006, 0.25 + Math.cos(a) * 0.18 + 0.006, 0.048], HALT.iron);
  }
  box(b, [-0.006, 0.25, 0.048], [0.006, 0.4, 0.05], HALT.iron);
  box(b, [0, 0.244, 0.048], [0.12, 0.256, 0.05], HALT.iron);
  return [b.m];
}

/** A poster in a thin frame (hall and café walls): a simple train silhouette on a sunset. 0.6 x 0.8 x 0.03. */
function poster(bg: number, fg: number): GenMesh[] {
  const b = new Builder();
  b.softBox(0, 0, 0.6, 0.03, 0, 0.8, PAL.darkWood, { corner: 0.005, bevel: 0.005 });
  box(b, [-0.27, 0.03, 0.015], [0.27, 0.77, 0.018], bg);
  box(b, [-0.27, 0.03, 0.018], [0.27, 0.3, 0.02], fg);
  box(b, [-0.2, 0.3, 0.018], [0.12, 0.42, 0.02], HALT.iron);
  box(b, [0.04, 0.42, 0.018], [0.1, 0.5, 0.02], HALT.iron);
  b.rod([0.16, 0.62, 0.019], [0.16, 0.62, 0.021], 0.07, 0.07, 12, 0xf2d27a);
  return [b.m];
}

export const HALT_GENERATED: Record<string, () => GenMesh[]> = {
  "gen:halt_bench": bench,
  "gen:halt_churns": churns,
  "gen:halt_crates": () => crateSteps([0.29, 0.58, 0.87], 1.5, 0.45, (i) => [PAL.wood, PAL.honey, 0xa8743f][i]!),
  "gen:halt_pillar": pillar,
  "gen:halt_timetable_shelf": timetableShelf,
  "gen:halt_trolley": trolley,
  "gen:halt_tub": tub,
  "gen:halt_clerk_desk": clerkDesk,
  "gen:halt_chair": chair,
  "gen:halt_safe": safe,
  "gen:halt_ticket_rack": ticketRack,
  "gen:halt_tray_table": trayTable,
  "gen:halt_waste_basket": wasteBasket,
  "gen:halt_stove": stove,
  "gen:halt_stove_flue": stoveFlue,
  "gen:halt_stove_shelf": stoveShelf,
  "gen:halt_fender": fender,
  "gen:halt_scuttle": scuttle,
  "gen:halt_papers": paperBundles,
  "gen:halt_newsstand": newsstand,
  "gen:halt_lost_shelves": lostShelves,
  "gen:halt_palm": palm,
  "gen:halt_cafe_counter": cafeCounter,
  "gen:halt_cafe_table": cafeTable,
  "gen:halt_crate": crate,
  "gen:halt_flour_sacks": flourSacks,
  "gen:halt_larder": larder,
  "gen:halt_range": range,
  "gen:halt_sink": sink,
  "gen:halt_belt": belt,
  "gen:halt_lockers": lockers,
  "gen:halt_boot_rack": bootRack,
  "gen:halt_lamp_platform": lampPlatform,
  "gen:halt_lamp_ticket": lampTicket,
  "gen:halt_lamp_cafe": lampCafe,
  "gen:halt_lamp_corridor": lampCorridor,
  "gen:halt_lamp_hall": lampHallStation,
  "gen:halt_timetable_board": timetableBoard,
  "gen:halt_enamel_sign": enamelSign,
  "gen:halt_clock": stationClock,
  "gen:halt_poster_a": () => poster(0xe8a060, 0x5a7a50),
  "gen:halt_poster_b": () => poster(0x8fb0d0, 0xd9c890),
};
