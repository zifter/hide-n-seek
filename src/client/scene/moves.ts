// What moves in the rooms by itself (OpenSpec living-house D1): for each model the parts that move and how. Places
// are in the model's own frame, as the scripts in assets/blender have them: metres, y up from its floor.
// Nothing here is an object a mouse can turn into or hide behind, and nothing moves where a mouse walks.
import type { Vec3 } from "../../shared/geom";

/** All movement repeats after this many seconds, and each period is a whole part of it. */
export const LOOP_S = 720;

interface Part {
  /** The material: a key of the shared ones, or the model's own name for it. */
  on: string;
  box: readonly [Vec3, Vec3];
  /** What stands still in the box all the same. */
  except?: readonly (readonly [Vec3, Vec3])[];
  /** Only what is painted in one of these colours. */
  tints?: readonly number[];
  /** Seconds for one swing or one turn. */
  period: number;
}

export type Move = Part &
  (
    | { how: "swing"; pivot: Vec3; axis: Vec3; angle: number }
    /** Cloth and leaves: held at `top`, free at `free`, where it moves by `by`; `waves` is how the swing runs along it, in turns per metre. */
    | { how: "hang"; top: number; free: number; by: Vec3; waves: Vec3; /** Pieces of this length along `waves` move as one. */ each?: number; /** Flat on a wall: it only comes away from it, by `by`. */ wall?: boolean }
    /** The same on all four walls of a room with these half sizes, away from the wall. */
    | { how: "flutter"; top: number; free: number; by: number; room: readonly [number, number]; waves: number }
    | { how: "turn"; pivot: Vec3; axis: Vec3; back?: boolean; /** Only within this distance of the pivot. */ within?: number }
    /** To the one side and back. */
    | { how: "slide"; by: Vec3 }
    /** Shines a little more and less, each spot of this size in its own time. */
    | { how: "shine"; spot: number }
  );

/** Light that moves over a surface. Ripples and gleams are not on Low. */
export type Light = { on: string } & ({ kind: "fire" } | { kind: "flames"; low: number; high: number } | { kind: "ripple"; at: Vec3; reach: number } | { kind: "gleam"; from: number; to: number; low: number; high: number });

export interface Moving {
  moves?: readonly Move[];
  lights?: readonly Light[];
  /** Flat paint that keeps the shade of a part which moves away from it. */
  unshade?: readonly { on: string; box: readonly [Vec3, Vec3] }[];
}

const CORAL = 0xcc503b;
const INK = 0x292435;
/** The hands of the tall clock. */
const DARK = 0x2b2320;

/** The curtains of the flat's window, whose middle is at `x` of a wall at z -3. The cloth behind them stays. */
const curtains = (x: number): Move[] =>
  [-1, 1].map((s) => ({
    on: "paint",
    box: [[x + s * 1.22 - 0.27, 0.93, -3.0175], [x + s * 1.22 + 0.27, 2.4, -2.985]],
    tints: [CORAL],
    period: s < 0 ? 6 : 7.2,
    how: "hang",
    top: 2.39,
    free: 0.94,
    by: [0.02, 0, 0.022],
    waves: [0.9, 0, 0],
    wall: true,
  }));

/** A lamp on its cord from the ceiling. */
const lamp = (x: number, top: number, z: number, period: number): Move[] =>
  ["iron", "enamel"].map((on) => ({ on, box: [[x - 0.2, 2.1, z - 0.2], [x + 0.2, top, z + 0.2]], period, how: "swing", pivot: [x, top - 0.03, z], axis: [0.5, 0, 0.87], angle: 0.075 }));

/** Dried herbs on a string. */
const bunch = (min: Vec3, max: Vec3, pivot: Vec3, period: number): Move[] => ["paint", "canvas"].map((on) => ({ on, box: [min, max], period, how: "swing", pivot, axis: [0.6, 0, 0.8], angle: 0.08 }));

/** Where the herbs of the pantry are tied (assets/blender/life_ground.py). */
const HERBS = [
  [0.95, 1.13], [2.45, 1.11], [1.05, 2.22], [2.3, 2.24], [0.9, 3.33], [2.3, 4.45], [0.95, 5.58], [2.35, 5.56], [1, 6.69], [2.62, 6.68], [1.05, 7.78], [2.5, 7.8], [0.9, 8.89], [2.3, 8.91], [2.75, 8.89],
] as const;

const hand = (tint: number, box: Move["box"], pivot: Vec3, axis: Vec3, period: number, within: number): Move => ({ on: "paint", box, tints: [tint], period, how: "turn", pivot, axis, within });
/** A wheel of the clock's work; they lie on the back wall. */
const wheel = (x: number, y: number, r: number, period: number, back = false): Move => ({ on: "brass", box: [[x - r - 0.001, y - r - 0.001, -0.451], [x + r + 0.001, y + r + 0.001, -0.43]], period, how: "turn", pivot: [x, y, -0.45], axis: [0, 0, 1], back, within: r + 0.0002 });

export const MOVING: Readonly<Record<string, Moving>> = {
  "house/clock-tower": {
    moves: [
      { on: "brass", box: [[-0.13, 0.98, -0.452], [0.13, 3.06, -0.43]], period: 3, how: "swing", pivot: [0, 3.05, -0.45], axis: [0, 0, 1], angle: 0.06 },
      hand(DARK, [[-0.25, 3.5, -0.5064], [0.25, 4.1, -0.5052]], [0, 3.8, -0.5], [0, 0, -1], 720, 0.32),
      hand(DARK, [[-0.35, 3.4, -0.508], [0.35, 4.2, -0.5066]], [0, 3.8, -0.5], [0, 0, -1], 60, 0.33),
      // Two corners of the next wheel's teeth reach into this one.
      { ...wheel(-0.13, 3.83, 0.25, 48), except: [[0.0991, 3.9292], [0.1033, 3.9197]].map(([x, y]): [Vec3, Vec3] => [[x! - 0.001, y! - 0.001, -1], [x! + 0.001, y! + 0.001, 0]]) },
      wheel(0.225, 3.6, 0.155, 30, true),
      wheel(0.27, 4.0, 0.185, 36, true),
      wheel(0.37, 3.27, 0.12, 24),
    ],
    unshade: [{ on: "paint", box: [[-0.42, 3.38, -0.5042], [0.42, 4.22, -0.503]] }],
  },
  "house/garland-beam": { moves: [{ on: "paint", box: [[-0.3, -0.12, -0.5], [0.3, 0.03, 0.5]], period: 5, how: "hang", top: 0.02, free: -0.1, by: [0.004, 0, 0.018], waves: [0, 0, 0.8] }] },
  "house/walls-living": {
    moves: [...curtains(-0.85), hand(INK, [[2.15, 1.5, -2.9931], [2.65, 2.02, -2.9918]], [2.4, 1.76, -3], [0, 0, 1], 720, 0.13), hand(INK, [[2.15, 1.5, -2.9918], [2.65, 2.02, -2.9905]], [2.4, 1.76, -3], [0, 0, 1], 60, 0.2)],
  },
  "house/walls-kitchen": {
    moves: [
      ...curtains(-0.08),
      // The pans on the rail beside the stove.
      ...["walnut", "brass"].map((on): Move => ({ on, box: [[2.93, 1.03, -2.3], [3.04, 1.39, 2.3]], period: 4, how: "hang", top: 1.364, free: 1.05, by: [0, 0, 0.022], waves: [0, 0, 1.1], each: 0.246 })),
    ],
  },
  "house/walls-hall": {
    // The painted gleam on the round mirror.
    moves: [{ on: "paint", box: [[-0.77, 1.2, -1.9438], [0.13, 2.0, -1.9425]], tints: [0xfff4e0], period: 24, how: "slide", by: [0.12, 0, 0] }],
  },
  "house/lemon-tree": { moves: [{ on: "paint", box: [[-1.1, 2.2, -1.1], [1.1, 3.7, 1.1]], period: 5, how: "hang", top: 2.0, free: 3.5, by: [0.045, 0.012, 0.035], waves: [0.35, 0.3, 0.45] }] },
  "house/walls-garden": {
    moves: [{ on: "paint", box: [[2.1, 0.1, -5], [2.3, 5.5, 5]], tints: [0x4f8a4a, 0x6ba35a, 0x3f7746], period: 6, how: "hang", top: -4, free: 5, by: [0, 0.016, 0.034], waves: [0, 0.5, 0.35] }],
  },
  "house/walls-pantry": { moves: lamp(-0.35, 2.6, 0.1, 4.5) },
  // The washing over the landing and the towel beside the bench.
  "house/life-landing": {
    moves: [
      ...[2.35, 3.4].map((x, i): Move => ({ on: "linen", box: [[x - 0.09, 1.95, 0], [x + 0.09, 2.55, 2.9]], period: i ? 5 : 6, how: "hang", top: 2.42, free: 2.0, by: [0.045, 0, 0.012], waves: [0, 0, 0.35] })),
      { on: "linen", box: [[6.2, 0.95, 0.04], [6.44, 1.66, 0.15]], period: 7.2, how: "hang", top: 1.6, free: 0.97, by: [0.006, 0, 0.012], waves: [0.8, 0, 0], wall: true },
    ],
  },
  // The lantern on its chain in the vault (assets/blender/life_cellar.py).
  "house/life-vault": {
    moves: [{ on: "paint", box: [[6.49, 2.1, 4.09], [6.71, 2.61, 4.31]], period: 4.5, how: "swing", pivot: [6.6, 2.6, 4.2], axis: [0.6, 0, 0.8], angle: 0.07 }],
  },
  "house/life-hall": {
    moves: [{ on: "wool", box: [[2.13, 1.54, 0.06], [2.45, 2.15, 0.18]], period: 6, how: "hang", top: 2.12, free: 1.55, by: [0.026, 0, 0.008], waves: [0.4, 0, 0], wall: true }],
  },
  // The bunches of herbs under the beams, and the towels on the wall over the stairs.
  "house/life-pantry": {
    moves: [
      ...HERBS.flatMap(([x, z], i) => bunch([x - 0.19, 1.98, z - 0.19], [x + 0.19, 2.53, z + 0.19], [x, 2.52, z], [4.5, 5, 4, 4.8][i % 4]!)),
      { on: "paint", box: [[3.91, 0.44, 3.34], [4, 1.01, 8.01]], period: 6, how: "hang", top: 0.99, free: 0.45, by: [-0.012, 0, 0.012], waves: [0, 0, 0.3], wall: true },
    ],
  },
  // The model ship on its threads.
  "house/life-library": { moves: [{ on: "prints", box: [[2.9, 2, 1.45], [3.3, 2.6, 2.7]], period: 8, how: "swing", pivot: [3.1, 2.59, 2.08], axis: [0.35, 0, 0.94], angle: 0.05 }] },
  // The paper lanterns on their line, not the hatbox on the wardrobe beside them.
  "house/life-bedroom": { moves: ["glow", "prints"].map((on): Move => ({ on, box: [[0.05, 2.33, 2.4], [4.62, 2.58, 3.3]], except: [[[0.11, 2.2, 2.83], [0.55, 2.42, 3.27]]], period: 6, how: "hang", top: 2.56, free: 2.34, by: [0.012, 0, 0.022], waves: [0.45, 0, 0.3] })) },
  // The aeroplane between two clouds.
  "house/life-nursery": { moves: [{ on: "prints", box: [[2.45, 2.2, 2.3], [3.85, 2.6, 3.6]], except: [[[2.2, 2.2, 2.28], [2.6, 2.53, 2.4]], [[3.73, 2.2, 2.37], [4.07, 2.51, 2.51]]], period: 7.2, how: "swing", pivot: [3.15, 2.58, 2.95], axis: [0.8, 0, 0.6], angle: 0.06 }] },
  "house/life-bathroom": { moves: [{ on: "linen", box: [[1.88, 2.3, 2.42], [3.36, 2.53, 3.38]], period: 6, how: "hang", top: 2.5, free: 2.32, by: [0.012, 0, 0.012], waves: [0.5, 0, 0.5] }] },
  // The banner beside the stairs and the flags high on the wall over the piano.
  "house/life-stairs": {
    moves: [
      { on: "prints", box: [[0.18, 1.2, 4.93], [1.78, 3.6, 4.99]], period: 7.2, how: "hang", top: 3.58, free: 1.3, by: [0.008, 0, -0.022], waves: [0.5, 0.25, 0], wall: true },
      { on: "prints", box: [[0.055, 3.3, 1.5], [0.11, 4.2, 5]], except: [[[0.055, 3.58, 4.92], [0.2, 3.68, 5]]], period: 5, how: "hang", top: 4.14, free: 3.5, by: [0.02, 0, 0.004], waves: [0, 0, 0.6], wall: true },
    ],
  },
  // The paper glider beside the chimney, the long banner under the ridge and the scarf on its peg.
  "house/life-attic": {
    moves: [
      { on: "prints", box: [[7.05, 2, 2.05], [8.2, 2.5, 3.2]], period: 7.2, how: "swing", pivot: [7.62, 2.49, 2.62], axis: [0.76, 0, 0.64], angle: 0.09 },
      { on: "prints", box: [[9.35, 1.8, 2.2], [12.55, 2.43, 2.26]], period: 6, how: "hang", top: 2.38, free: 1.88, by: [0.004, 0, 0.02], waves: [0.35, 0, 0], wall: true },
      { on: "prints", box: [[9.37, 0.95, 6.9], [9.65, 1.95, 6.99]], period: 6, how: "hang", top: 1.92, free: 1.05, by: [0.02, 0, -0.008], waves: [0, 0.4, 0], wall: true },
    ],
  },
  "house/walls-library": { moves: lamp(-1.3, 2.65, -0.35, 5) },
  // One degree in a second: seen only by who stops and looks.
  "house/globe": { moves: [{ on: "paint", box: [[-0.35, 0.5, -0.35], [0.35, 1.25, 0.35]], period: 360, how: "turn", pivot: [0, 0.894, 0], axis: [-0.3986, 0.9171, 0] }] },
  "flat/plant": { moves: [{ on: "plant", box: [[-0.25, 0.2, -0.25], [0.25, 0.7, 0.25]], period: 6, how: "hang", top: 0.2, free: 0.6, by: [0.02, 0, 0.014], waves: [0.8, 0, 0.6] }] },
  "house/walls-nursery": {
    // Not the curtains, which are the same cloth on the wall of the window.
    moves: [{ on: "linen", box: [[-3, 2.1, -3], [3, 2.41, 3]], except: [[[-0.56, 2, -3], [-0.08, 2.5, -2.9]], [[1.96, 2, -3], [2.36, 2.5, -2.9]]], period: 5, how: "flutter", top: 2.37, free: 2.17, by: 0.03, room: [2.95, 2.95], waves: 0.45 }],
  },
  "house/walls-bedroom": { moves: [{ on: "brass", box: [[-3.5, 1.1, -3], [3.5, 2.7, 3]], period: 8, how: "shine", spot: 0.25 }] },
  "house/walls-bathroom": { lights: [{ on: "paint", kind: "ripple", at: [0.5, 2.6, -0.1], reach: 1.9 }] },
  "house/bath": { lights: [{ on: "enamel", kind: "gleam", from: -0.6, to: 0.6, low: 0.3, high: 0.5 }] },
  "house/boiler": { lights: [{ on: "fire", kind: "fire" }, { on: "enamel", kind: "flames", low: 0.8, high: 1.42 }] },
};
