// A light of its own for each area of the house (OpenSpec improve-rendering D15): a coarse grid that tells how
// strong and what colour the soft light and the direct light are at each point. Players and furniture read the same grid, so
// a player never stands out by the light. A map whose pieces do not name rooms (the flat) keeps its light.
import type { Box, Vec3 } from "../../shared/geom";
import type { MapDef, MapRoom, RoomId } from "../../shared/maps/types";
import { DUSK_EVERYWHERE, EVENING_DIRECT, EVENING_SOFT, FIRES, lampsOf } from "./lamps";
import { atOnce, betweenFrames } from "./occlusion";
import { openings, SHELL } from "./rooms";

export interface LightGrid {
  /** Cells along x, y and z; the values run x first, then y, then z, in RGBA. */
  size: Vec3;
  min: Vec3;
  cell: number;
  /** Factors of the soft light from all around, 127 = unchanged. */
  soft: Uint8Array;
  /** Factors of the key light and the sun. */
  direct: Uint8Array;
  /**
   * Only in the evening (lights-out): for each cell the number of its room in `map.rooms`. The fourth value of `direct` then
   * says how much dusk or firelight there is without any lamp.
   */
  rooms: Uint8Array | null;
  /** Also then: which cells get light from the lamps of a next room, from which one and how much, 255 = all of it. */
  spill: Spill | null;
}

export interface Spill {
  cells: Uint32Array;
  rooms: Uint8Array;
  shares: Uint8Array;
}

/** What a map needs to give to have its light worked out. */
export type LitMap = Pick<MapDef, "rooms" | "placements" | "boxes" | "bounds" | "windows"> & { evening?: boolean };

type Rgb = readonly [r: number, g: number, b: number];

/** The plan's light of each room. Rooms without windows get little of the key light, which stands for daylight. */
export const ROOM_LIGHT: Record<RoomId, { soft: Rgb; direct: Rgb }> = {
  // Warm evening.
  living: { soft: [1.08, 0.95, 0.8], direct: [1.08, 0.92, 0.74] },
  // Clear, a little mint.
  kitchen: { soft: [0.96, 1.05, 1], direct: [1, 1.02, 0.97] },
  // A lamp, ochre.
  hall: { soft: [1.12, 0.95, 0.68], direct: [0.6, 0.5, 0.35] },
  // Daylight through leaves.
  garden: { soft: [0.98, 1.14, 0.96], direct: [1.02, 1.08, 0.95] },
  // An amber bulb.
  pantry: { soft: [1.18, 0.88, 0.5], direct: [0.5, 0.36, 0.18] },
  // Sunset on mahogany.
  stairs: { soft: [1.12, 0.86, 0.7], direct: [0.9, 0.58, 0.38] },
  // Dusk around the fire, which is a glow below.
  boiler: { soft: [0.78, 0.62, 0.56], direct: [0.14, 0.1, 0.08] },
  // Cold and blue.
  vault: { soft: [0.6, 0.8, 1.15], direct: [0.1, 0.15, 0.24] },
  // Soft and sandy.
  landing: { soft: [1.08, 1, 0.84], direct: [0.6, 0.54, 0.42] },
  // Moonlight, also from the window.
  bedroom: { soft: [0.66, 0.8, 1.16], direct: [0.42, 0.58, 1] },
  // Sunny and yellow.
  nursery: { soft: [1.12, 1.03, 0.76], direct: [1.15, 1, 0.68] },
  // Cold white.
  bathroom: { soft: [0.96, 1.07, 1.15], direct: [0.85, 0.96, 1.08] },
  // A green lamp in a dim room.
  library: { soft: [0.74, 0.94, 0.68], direct: [0.26, 0.34, 0.24] },
  // Copper dust.
  attic: { soft: [1.05, 0.84, 0.62], direct: [0.8, 0.54, 0.34] },
};

/** What glows, by asset, in the frame of its model: it adds to the soft light of what it can see. */
const GLOWS: Record<string, readonly { at: Vec3; reach: number; color: Rgb }[]> = {
  "house/mouse-home": [{ at: [0, 0.35, 0.2], reach: 1.4, color: [0.9, 0.5, 0.16] }],
  "house/boiler": [
    { at: [0, 0.7, -0.95], reach: 6, color: [1.7, 0.72, 0.2] },
    { at: [-0.9, 0.5, 0], reach: 2.2, color: [0.8, 0.3, 0.08] },
    { at: [0.9, 0.5, 0], reach: 2.2, color: [0.8, 0.3, 0.08] },
    { at: [0, 0.5, 0.9], reach: 2.2, color: [0.8, 0.3, 0.08] },
  ],
};

/** 127 stands for 1, so that a map without room lights is exactly as it was. */
const ONE = 127;
const CELL = 0.25;
/** The light of two rooms runs together this far from the opening between them, m. */
const BLEND = 1.5;

export const PLAIN_LIGHT: LightGrid = { size: [1, 1, 1], min: [0, 0, 0], cell: 1000, soft: new Uint8Array(4).fill(ONE), direct: new Uint8Array(4).fill(ONE), rooms: null, spill: null };

const gap = (p: Vec3, { min, max }: Box) => Math.hypot(...p.map((v, i) => Math.max(min[i]! - v, 0, v - max[i]!)));

/** How far a lamp shines through an opening into a dark room, m, and dusk through a window. */
const SPILL = 4;
const DUSK = 4.5;
/** An opening of this size or more lets all of it through, square metres; a mouse hole only a little. */
const DOOR = 1.2;

/** How much light comes to `p` from an opening or a window: all of it right there, then less, and less to the side. */
function through(p: Vec3, o: Box, axis: number, reach: number): number {
  const far = gap(p, o);
  if (far >= reach) return 0;
  const middle = o.min.map((v, i) => (v + o.max[i]!) / 2) as Vec3;
  const long = Math.hypot(...p.map((v, i) => v - middle[i]!)) || 1;
  const straight = Math.min(1, Math.abs(p[axis]! - middle[axis]!) / long);
  const side = Math.min(1, far / 0.6);
  return (1 - far / reach) ** 2 * (1 - side + side * (0.3 + 0.7 * straight));
}

/** Whether a wall, a floor or a piece of furniture stands between two points. */
function blocked(a: Vec3, b: Vec3, boxes: readonly Box[]): boolean {
  return boxes.some(({ min, max }) => {
    let [near, far] = [0, 1];
    for (let i = 0; i < 3; i++) {
      const d = b[i]! - a[i]!;
      if (Math.abs(d) < 1e-9) {
        if (a[i]! < min[i]! || a[i]! > max[i]!) return false;
        continue;
      }
      const [t0, t1] = [(min[i]! - a[i]!) / d, (max[i]! - a[i]!) / d];
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
    }
    return near < far;
  });
}

export const lightGrid = (map: LitMap): LightGrid => atOnce(lightSteps(map));
/** The same between frames, for a browser that cannot do it in a worker. */
export const lightGridSlowly = (map: LitMap, stop?: () => boolean) => betweenFrames(lightSteps(map), stop);

/** Pauses after every row. */
function* lightSteps(map: LitMap): Generator<undefined, LightGrid> {
  if (!map.evening && !map.placements.some((p) => p.rooms)) return PLAIN_LIGHT;
  const evening = !!map.evening;
  const { min, max } = map.bounds;
  const size = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / CELL - 1e-6)) as Vec3;
  const [nx, ny, nz] = size;
  const soft = new Uint8Array(nx * ny * nz * 4).fill(255);
  const direct = new Uint8Array(nx * ny * nz * 4).fill(255);
  const numbers = evening ? new Uint8Array(nx * ny * nz) : null;
  const spill = { cells: [] as number[], rooms: [] as number[], shares: [] as number[] };
  const open = openings(map);
  const number = new Map(map.rooms.map((r, k) => [r.id, k]));
  const windows = map.rooms.map((r) => (evening ? map.windows.filter((w) => gap(w.min.map((v, k) => (v + w.max[k]!) / 2) as Vec3, r) < 0.2) : []));
  const softOf = (id: RoomId): Rgb => (evening ? EVENING_SOFT[id] : ROOM_LIGHT[id].soft);
  const directOf = (id: RoomId): Rgb => (evening ? EVENING_DIRECT : ROOM_LIGHT[id].direct);
  // The fire in the stove burns on in the dark: its light is not the lamp's.
  const placed = map.placements.filter((p) => !evening || !FIRES.has(p.asset));
  const ways = new Map(map.rooms.map((r) => [r.id, open.flatMap((o) => (o.rooms[0] === r.id ? [{ to: o.rooms[1], o }] : o.rooms[1] === r.id ? [{ to: o.rooms[0], o }] : []))]));
  const toWorld = (p: MapDef["placements"][number]) =>
    (GLOWS[p.asset] ?? []).map(({ at: [x, y, z], reach, color }) => {
      const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const at: Vec3 = [p.pos[0] + x * c + z * s, p.pos[1] + y, p.pos[2] - x * s + z * c];
      return { at, reach, color };
    });
  const seen = <G extends { at: Vec3; reach: number }>(g: G) => {
    const near = map.boxes.filter((b) => gap(g.at, b) < g.reach);
    const shell = near.filter((b) => b.kind === "wall" || (b.slot && SHELL.test(b.slot)));
    return { ...g, shell, rest: near.filter((b) => !shell.includes(b)) };
  };
  const glows = [...placed.flatMap(toWorld), ...(evening ? lampsOf(map.rooms) : [])].map(seen);
  // Lamps hang above the furniture; its shadows are the key light's.
  if (evening) for (const g of glows) g.rest = [];
  const fires = evening ? map.placements.filter((p) => FIRES.has(p.asset)).flatMap(toWorld).map(seen) : [];
  const walls = map.boxes.filter((b) => b.kind === "wall" || (b.slot && SHELL.test(b.slot)));
  const doors = new Map(open.map((o) => {
    const [u, v] = [0, 1, 2].filter((k) => k !== o.axis) as [number, number];
    const middle = o.min.map((a, k) => (a + o.max[k]!) / 2) as Vec3;
    middle[o.axis] = o.plane;
    const near = map.boxes.filter((b) => b.kind !== "floor" && !walls.includes(b) && gap(middle, b) < SPILL);
    return [o, { size: Math.min(1, ((o.max[u]! - o.min[u]!) * (o.max[v]! - o.min[v]!)) / DOOR), middle, near }];
  }));
  const put = (to: Uint8Array, i: number, c: readonly number[]) => c.forEach((v, k) => (to[i + k] = Math.min(255, Math.round(v * ONE))));
  let i = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      yield;
      for (let x = 0; x < nx; x++, i += 4) {
        const p: Vec3 = [min[0] + (x + 0.5) * CELL, min[1] + (y + 0.5) * CELL, min[2] + (z + 0.5) * CELL];
        // In a floor or beside the house: as the nearest room. Of two that overlap, the later one, as on the plan.
        const room = map.rooms.reduce<[MapRoom | null, number]>((best, r) => (gap(p, r) <= best[1] ? [r, gap(p, r)] : best), [null, Infinity])[0]!;
        let share = 1;
        const s = [...softOf(room.id)];
        const d = [...directOf(room.id)];
        for (const { to, o } of ways.get(room.id)!) {
          const near = 1 - gap(p, o) / BLEND;
          if (near <= 0) continue;
          const w = near * near * (3 - 2 * near);
          share += w;
          softOf(to).forEach((v, k) => (s[k]! += v * w));
          directOf(to).forEach((v, k) => (d[k]! += v * w));
        }
        for (let k = 0; k < 3; k++) {
          s[k]! /= share;
          d[k]! /= share;
        }
        for (const g of glows) {
          const far = Math.hypot(p[0] - g.at[0], p[1] - g.at[1], p[2] - g.at[2]) / g.reach;
          // Nothing through walls and floors; behind furniture a little still comes back from the walls.
          if (far < 1 && !blocked(p, g.at, g.shell)) g.color.forEach((v, k) => (s[k]! += v * (1 - far) ** 2 * (blocked(p, g.at, g.rest) ? 0.2 : 1)));
        }
        put(soft, i, s);
        put(direct, i, d);
        if (!numbers) continue;
        const home = number.get(room.id)!;
        const sums = new Map<RoomId, number>();
        for (const { to, o } of ways.get(room.id)!) {
          const door = doors.get(o)!;
          let k = through(p, o, o.axis, SPILL);
          if (k > 0.04 && blocked(p, door.middle, door.near)) k *= 0.45;
          // Right in a hole its light is all there is.
          sums.set(to, Math.min(1, (sums.get(to) ?? 0) + k * Math.max(door.size, 1 - gap(p, o) / 0.4)));
        }
        for (const [to, share] of sums) {
          if (share < 0.008) continue;
          spill.cells.push(i / 4);
          spill.rooms.push(number.get(to)!);
          spill.shares.push(Math.round(share * 255));
        }
        let dusk = DUSK_EVERYWHERE[room.id] ?? 0;
        for (const w of windows[home]!) dusk = Math.max(dusk, through(p, w, 2, DUSK));
        for (const g of fires) {
          const far = gap(p, { min: g.at, max: g.at }) / g.reach;
          if (far < 1 && !blocked(p, g.at, g.shell)) dusk = Math.max(dusk, Math.min(1, 1.6 * (1 - far) ** 2 * (blocked(p, g.at, g.rest) ? 0.2 : 1)));
        }
        numbers[i / 4] = home;
        direct[i + 3] = Math.round(dusk * 255);
      }
    }
  return { size, min: [...min] as Vec3, cell: CELL, soft, direct, rooms: numbers, spill: numbers && { cells: Uint32Array.from(spill.cells), rooms: Uint8Array.from(spill.rooms), shares: Uint8Array.from(spill.shares) } };
}
