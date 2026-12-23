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

const hand = (tint: number, box: Move["box"], pivot: Vec3, axis: Vec3, period: number, within: number): Move => ({ on: "paint", box, tints: [tint], period, how: "turn", pivot, axis, within });
/** A wheel of the clock's work; they lie on the back wall. */
const wheel = (x: number, y: number, r: number, period: number, back = false): Move => ({ on: "brass", box: [[x - r, y - r, -0.451], [x + r, y + r, -0.43]], period, how: "turn", pivot: [x, y, -0.45], axis: [0, 0, 1], back, within: r });

export const MOVING: Readonly<Record<string, Moving>> = {
  "house/clock-tower": {
    moves: [
      { on: "brass", box: [[-0.13, 0.98, -0.452], [0.13, 3.06, -0.43]], period: 3, how: "swing", pivot: [0, 3.05, -0.45], axis: [0, 0, 1], angle: 0.06 },
      hand(DARK, [[-0.25, 3.5, -0.5064], [0.25, 4.1, -0.5052]], [0, 3.8, -0.5], [0, 0, -1], 720, 0.32),
      hand(DARK, [[-0.35, 3.4, -0.508], [0.35, 4.2, -0.5066]], [0, 3.8, -0.5], [0, 0, -1], 60, 0.33),
      wheel(-0.13, 3.83, 0.262, 48),
      wheel(0.225, 3.6, 0.165, 30, true),
      wheel(0.27, 4.0, 0.195, 36, true),
      wheel(0.37, 3.27, 0.13, 24),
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
      ...[6.05, 8.2].map((x, i): Move => ({ on: "linen", box: [[x - 0.09, 1.95, 0], [x + 0.09, 2.55, 2.9]], period: i ? 5 : 6, how: "hang", top: 2.42, free: 2.0, by: [0.045, 0, 0.012], waves: [0, 0, 0.35] })),
      { on: "linen", box: [[6.2, 0.95, 0.04], [6.44, 1.66, 0.15]], period: 7.2, how: "hang", top: 1.6, free: 0.97, by: [0.006, 0, 0.012], waves: [0.8, 0, 0], wall: true },
    ],
  },
  "house/walls-library": { moves: lamp(-1.3, 2.65, -0.35, 5) },
  "house/globe": { moves: [{ on: "paint", box: [[-0.35, 0.5, -0.35], [0.35, 1.25, 0.35]], period: 48, how: "turn", pivot: [0, 0.894, 0], axis: [-0.3986, 0.9171, 0] }] },
  "flat/plant": { moves: [{ on: "plant", box: [[-0.25, 0.2, -0.25], [0.25, 0.7, 0.25]], period: 6, how: "hang", top: 0.2, free: 0.6, by: [0.02, 0, 0.014], waves: [0.8, 0, 0.6] }] },
  "house/walls-nursery": { moves: [{ on: "linen", box: [[-3, 2.1, -3], [3, 2.4, 3]], period: 5, how: "flutter", top: 2.37, free: 2.17, by: 0.03, room: [2.95, 2.95], waves: 0.45 }] },
  "house/walls-bedroom": { moves: [{ on: "brass", box: [[-3.5, 1.1, -3], [3.5, 2.7, 3]], period: 8, how: "shine", spot: 0.25 }] },
  "house/walls-bathroom": { lights: [{ on: "paint", kind: "ripple", at: [0.5, 2.6, -0.1], reach: 1.9 }] },
  "house/bath": { lights: [{ on: "enamel", kind: "gleam", from: -0.6, to: 0.6, low: 0.3, high: 0.5 }] },
  "house/boiler": { lights: [{ on: "fire", kind: "fire" }, { on: "enamel", kind: "flames", low: 0.8, high: 1.42 }] },
};
