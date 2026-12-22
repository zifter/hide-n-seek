// Building blocks of the house (nooks-house-level): walls with openings, floors with holes, stairs,
// and the collision boxes of furniture the flat does not have. Pieces are authored in their own
// frame, facing +z, like the flat's (assets/README.md).
import { MapBuilder, tableBoxes, type LocalBox } from "./build";
import type { BoxKind, RoomId } from "./types";

/** An opening in a wall: from `a` to `b` along it, `lo` to `hi` above the wall's foot. */
export interface Opening {
  a: number;
  b: number;
  lo?: number;
  hi?: number;
}

/** A doorway both bodies use. */
export const door = (a: number, b: number): Opening => ({ a, b, hi: 2.1 });
/** A hole only mice fit through: lower than the cat. */
export const hole = (a: number, b = a + 0.42): Opening => ({ a, b, hi: 0.42 });

export const WALL_T = 0.1;
/** Floor to floor: 24 steps of 0.12 m, the most a body steps up. */
export const STOREY = 2.88;
export const SLAB = 0.28;
export const RISE = 0.12;

export type Rect = [number, number, number, number];

export class HouseBuilder extends MapBuilder {
  /** The rooms on both sides of what shuts a way, by slot. */
  readonly rooms = new Map<string, RoomId[]>();

  /** Starts a placeholder slot made of plain boxes (walls, floors, stairs, closed doors). */
  shell(slot: string, asset: string, color: number): void {
    if (!this.placements.some((p) => p.slot === slot)) this.placements.push({ slot, asset, class: "roomkit", pos: [0, 0, 0], yaw: 0, color, castsShadow: false });
  }

  /** A wall along z at `x` (or along x at `z`), `y0`..`y1`, with openings measured from `y0`. */
  wall(axis: "x" | "z", at: number, from: number, to: number, y0: number, y1: number, openings: Opening[], slot: string, t = WALL_T): void {
    const put = (a: number, b: number, lo: number, hi: number) => {
      if (b - a < 1e-6 || hi - lo < 1e-6) return;
      if (axis === "x") this.box("wall", at - t / 2, lo, a, at + t / 2, hi, b, slot);
      else this.box("wall", a, lo, at - t / 2, b, hi, at + t / 2, slot);
    };
    let c = from;
    for (const o of [...openings].sort((p, q) => p.a - q.a)) {
      put(c, o.a, y0, y1);
      put(o.a, o.b, y0, y0 + (o.lo ?? 0));
      put(o.a, o.b, y0 + (o.hi ?? 2.1), y1);
      c = o.b;
    }
    put(c, to, y0, y1);
  }

  /** A floor slab whose top is at `y`, without the holes. */
  slab(rect: Rect, y: number, holes: Rect[], slot: string, kind: BoxKind = "floor", t = SLAB): void {
    let parts: Rect[] = [rect];
    for (const h of holes) parts = parts.flatMap((r) => cutRect(r, h));
    for (const [x0, z0, x1, z1] of parts) this.box(kind, x0, y - t, z0, x1, y, z1, slot);
  }

  /**
   * A straight flight from floor `y` up one storey, climbing along `dir` from `foot`; `side` is its
   * extent across. Solid flights reach down to `base`; open ones are slabs `thick` thick.
   */
  flight(dir: "+x" | "-x" | "+z" | "-z", foot: number, side: [number, number], y: number, tread: number, slot: string, opts: { base?: number; thick?: number } = {}): void {
    const s = dir[0] === "+" ? 1 : -1;
    for (const t of treads(tread)) {
      const a = foot + s * t.a;
      const b = foot + s * t.b;
      const top = y + t.top;
      const lo = opts.base ?? Math.max(y, top - (opts.thick ?? 0.24));
      if (dir[1] === "x") this.box("floor", a, lo, side[0], b, top, side[1], slot);
      else this.box("floor", side[0], lo, a, side[1], top, b, slot);
    }
  }
}

/** Every fifth step is a small landing, where both bodies stand at the same height (for waypoints). */
export const LANDING = 0.5;

/** The 24 steps of a flight along its run: from, to, and the height of the top above the floor. */
export function treads(tread: number): { a: number; b: number; top: number; landing: boolean }[] {
  const out: { a: number; b: number; top: number; landing: boolean }[] = [];
  let at = 0;
  for (let i = 0; i < 24; i++) {
    const landing = i % 5 === 4;
    const next = at + (landing ? LANDING : tread);
    out.push({ a: at, b: next, top: Math.round(RISE * (i + 1) * 100) / 100, landing });
    at = next;
  }
  return out;
}

/** The four sides of a shaft around `r`, for where it passes a room that is not open. */
export const tube = (r: Rect): Rect[] => [
  [r[0] - 0.05, r[1] - 0.05, r[0], r[3] + 0.05],
  [r[2], r[1] - 0.05, r[2] + 0.05, r[3] + 0.05],
  [r[0], r[1] - 0.05, r[2], r[1]],
  [r[0], r[3], r[2], r[3] + 0.05],
];

function cutRect(r: Rect, h: Rect): Rect[] {
  const x0 = Math.max(r[0], h[0]);
  const z0 = Math.max(r[1], h[1]);
  const x1 = Math.min(r[2], h[2]);
  const z1 = Math.min(r[3], h[3]);
  if (x0 >= x1 || z0 >= z1) return [r];
  const out: Rect[] = [
    [r[0], r[1], x0, r[3]],
    [x1, r[1], r[2], r[3]],
    [x0, r[1], x1, z0],
    [x0, z1, x1, r[3]],
  ];
  return out.filter(([a, b, c, d]) => c - a > 1e-6 && d - b > 1e-6);
}

// ---- Furniture ------------------------------------------------------------------------------------

/** Space a mouse needs under a board, with a little air: the cat (1 m) never fits. */
export const CLEAR = 0.42;
const B = 0.04;

/**
 * Open shelves as a mouse staircase, `w` long: three boards 0.46 m apart, the upper ones left out at
 * opposite ends so that a mouse jumps from board to board. Open on both long sides.
 */
export function shelves(w: number, d: number, top = 1.9): LocalBox[] {
  const hw = w / 2;
  const hd = d / 2;
  const out: LocalBox[] = [
    [-hw, 0.46 - B, -hd, hw, 0.46, hd],
    [-hw + 0.6, 0.92 - B, -hd, hw, 0.92, hd],
    [-hw, 1.38 - B, -hd, hw - 0.6, 1.38, hd],
    [-hw, top - B, -hd, hw, top, hd],
  ];
  for (const x of [-hw, hw - B]) for (const z of [-hd, hd - B]) out.push([x, 0, z, x + B, top, z + B]);
  return out;
}

/** The same without the third board: everything a mouse can climb stays in reach of a net from the floor. */
export const lowShelves = (w: number, d: number, top = 1.9): LocalBox[] => shelves(w, d, top).filter((b) => b[4] !== 1.38);

/** Shelves with their back closed (against a wall or as a screen). */
export const shelvesBacked = (w: number, d: number, top = 1.9): LocalBox[] => [...shelves(w, d, top), [-w / 2, 0, -d / 2 - 0.02, w / 2, top, -d / 2]];

/** A block standing on short legs with room for a mouse under it. */
export function raised(w: number, d: number, top: number, leg = 0.08): LocalBox[] {
  return tableBoxes(w, d, top, top - CLEAR, leg);
}

/** Steps climbing toward -z, each `rise` high and `depth` deep, solid. */
export function steps(w: number, n: number, rise: number, depth: number): LocalBox[] {
  const back = -(n * depth) / 2;
  return Array.from({ length: n }, (_, i): LocalBox => [-w / 2, 0, back + (n - 1 - i) * depth, w / 2, rise * (i + 1), back + (n - i) * depth]);
}

/** A hanging sheet: a mouse runs under it, nobody sees through it. */
export function sheet(w: number): LocalBox[] {
  const hw = w / 2;
  return [
    [-hw, 0.45, -0.02, hw, 1.75, 0.02],
    [-hw - 0.05, 0, -0.03, -hw, 1.85, 0.03],
    [hw, 0, -0.03, hw + 0.05, 1.85, 0.03],
  ];
}

export const HOUSE = {
  sofa: [
    [-1.2, 0, -0.5, 1.2, 0.45, 0.5],
    [-1.2, 0.45, -0.5, 1.2, 0.9, -0.25],
    [-1.2, 0.45, -0.25, -1.0, 0.65, 0.5],
    [1.0, 0.45, -0.25, 1.2, 0.65, 0.5],
  ],
  armchair: [
    [-0.45, 0, -0.45, 0.45, 0.45, 0.45],
    [-0.45, 0.45, -0.45, 0.45, 0.95, -0.25],
  ],
  chair: [...tableBoxes(0.45, 0.45, 0.46, 0.04, 0.04), [-0.225, 0.46, -0.225, 0.225, 0.95, -0.185]],
  /** The clock tower: six ledges 0.48 m apart inside a case, open toward -z's opposite side (+z). */
  clock: clockTower(),
  /** An upright piano: keys at 0.7 m, the top at 1.15 m. */
  piano: [
    [-0.7, 0, -0.3, 0.7, 1.15, 0.02],
    [-0.7, 0.55, 0.02, 0.7, 0.7, 0.3],
    [-0.7, 0, 0.22, -0.6, 0.55, 0.3],
    [0.6, 0, 0.22, 0.7, 0.55, 0.3],
  ],
  /** The lemon tree in its tub, the landmark of the winter garden. */
  tree: [
    [-0.6, 0, -0.6, 0.6, 0.46, 0.6],
    [-0.11, 0.46, -0.11, 0.11, 2.3, 0.11],
    [-1.0, 2.3, -1.0, 1.0, 3.6, 1.0],
  ],
  /** The boiler: a round belly on legs with a glowing ash space under it. */
  boiler: [
    ...raised(1.5, 1.5, 1.7, 0.16),
    [-0.2, 1.7, -0.2, 0.2, 2.6, 0.2],
  ],
  /** A giant cask lying on its cradle. */
  cask: raised(1.9, 1.3, 1.65, 0.2),
  /** A four-poster bed: a mouse fits under it, the canopy is out of reach. */
  bed: [
    [-1.0, CLEAR, -1.1, 1.0, 0.62, 1.1],
    [-1.0, 0.62, -1.1, 1.0, 1.25, -1.02],
    [-0.8, 0.62, -1.0, -0.1, 0.76, -0.6],
    [0.1, 0.62, -1.0, 0.8, 0.76, -0.6],
    [-1.0, 2.1, -1.1, 1.0, 2.16, 1.1],
    ...[-1.0, 0.92].flatMap((x) => [-1.1, 1.02].map((z): LocalBox => [x, 0, z, x + 0.08, 2.1, z + 0.08])),
  ],
  /** The dollhouse: two mouse floors and a roof terrace, open at the front, a door in each side. */
  dollhouse: [
    [-1.0, 0, -0.4, 1.0, 1.4, -0.28],
    [-1.0, 0.42, -0.36, -0.96, 1.4, 0.4],
    [0.96, 0.42, -0.36, 1.0, 1.4, 0.4],
    [-0.03, 0, -0.36, 0.03, 1.36, 0.02],
    [-0.45, 0.42, -0.36, 1.0, 0.46, 0.4],
    [-1.0, 0.88, -0.36, 0.45, 0.92, 0.4],
    [-1.0, 1.36, -0.4, 1.0, 1.4, 0.4],
  ],
  /** A bath with room to lie low inside; the rim is 0.55 m. */
  bath: [
    [-0.9, 0, -0.42, 0.9, 0.12, 0.42],
    [-0.9, 0.12, -0.42, 0.9, 0.55, -0.34],
    [-0.9, 0.12, 0.34, 0.9, 0.55, 0.42],
    [-0.9, 0.12, -0.34, -0.82, 0.55, 0.34],
    [0.82, 0.12, -0.34, 0.9, 0.55, 0.34],
  ],
  /** The great globe on its stand. */
  globe: [
    ...tableBoxes(0.8, 0.8, 0.5, 0.06, 0.06),
    [-0.36, 0.5, -0.36, 0.36, 1.3, 0.36],
  ],
  /** A model aeroplane on trestles: body and wings are one roof for mice. */
  plane: [
    [-0.25, 0.5, -1.3, 0.25, 0.95, 1.3],
    [-1.6, 0.5, -0.35, -0.25, 0.58, 0.35],
    [0.25, 0.5, -0.35, 1.6, 0.58, 0.35],
    [-0.12, 0, -1.0, 0.12, 0.5, -0.9],
    [-0.12, 0, 0.9, 0.12, 0.5, 1.0],
  ],
  /** A folding screen in three leaves. */
  screen: [
    [-0.9, 0, -0.2, -0.86, 1.5, 0.4],
    [-0.86, 0, -0.2, 0.3, 1.5, -0.16],
    [0.3, 0, -0.2, 0.34, 1.5, 0.4],
  ],
  /** The one crate of the house: a step for mice, and cover. */
  crate: [[-0.28, 0, -0.28, 0.28, 0.42, 0.28]],
  /** A door that is not part of this round: a full leaf with two boards across it and a padlock. */
  doorLocked: lockedLeaf(1),
  /** The same for a mouse hole: a board nailed over it. */
  holeLocked: [[-0.21, 0, -0.04, 0.21, 0.42, 0.04]],
  /** The same for the two archways. */
  gateLocked: lockedLeaf(2),
} satisfies Record<string, LocalBox[]>;

/** Seen from both sides; no gap a mouse could take for a way through. */
function lockedLeaf(w: number): LocalBox[] {
  const hw = w / 2;
  return [
    [-hw, 0, -0.03, hw, 2.1, 0.03],
    [-hw, 0.55, -0.07, hw, 0.73, 0.07],
    [-hw, 1.35, -0.07, hw, 1.53, 0.07],
    [-0.12, 0.92, -0.09, 0.12, 1.2, 0.09],
  ];
}

function clockTower(): LocalBox[] {
  // 1.2 x 1.0 m outside; its open side (the pendulum's) faces +z, toward the stairs.
  const L = [-0.55, -0.05] as const;
  const R = [0.05, 0.55] as const;
  const out: LocalBox[] = [
    // Side walls with a mouse door at the foot.
    [-0.6, CLEAR, -0.5, -0.55, 4.3, 0.5],
    // The east door is taller, still too low for the cat, so its net reaches the first ledge.
    [0.55, 0.95, -0.5, 0.6, 4.3, 0.5],
    [-0.6, 0, -0.5, -0.55, CLEAR, -0.2],
    [-0.6, 0, 0.25, -0.55, CLEAR, 0.5],
    [0.55, 0, -0.5, 0.6, 0.95, -0.2],
    [0.55, 0, 0.25, 0.6, 0.95, 0.5],
    // The dial side, with the way out to the gallery beam at the top left.
    [-0.55, 0, -0.5, 0.55, 2.88, -0.45],
    [-0.05, 2.88, -0.5, 0.55, 4.3, -0.45],
    [-0.55, 3.3, -0.5, -0.05, 4.3, -0.45],
    [-0.6, 4.3, -0.5, 0.6, 4.45, 0.5],
  ];
  for (let i = 1; i <= 6; i++) {
    const [a, b] = i % 2 ? R : L;
    out.push([a, 0.48 * i - 0.04, -0.45, b, 0.48 * i, 0.5]);
  }
  return out;
}
