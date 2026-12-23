// The lamps of an evening round (OpenSpec lights-out): where they hang and how they light their rooms. Some rooms have a
// lamp in their shell, by day too; the others get a simple one, only in the evening (lamp-mesh.ts). No Babylon.js in here:
// the light grid is worked out in a worker.
import type { Vec3 } from "../../shared/geom";
import type { MapRoom, RoomId } from "../../shared/maps/types";

export type Rgb = readonly [r: number, g: number, b: number];

/** The soft light of a room with its lamps on, before the lamps' own glow. About as bright as by day, so an evening plays the same. */
export const EVENING_SOFT: Readonly<Record<RoomId, Rgb>> = {
  living: [0.86, 0.66, 0.46],
  kitchen: [0.86, 0.76, 0.58],
  hall: [0.88, 0.68, 0.44],
  garden: [0.62, 0.66, 0.58],
  pantry: [0.96, 0.7, 0.4],
  stairs: [0.82, 0.6, 0.46],
  boiler: [0.72, 0.54, 0.44],
  vault: [0.62, 0.6, 0.62],
  landing: [0.88, 0.74, 0.54],
  bedroom: [0.62, 0.62, 0.78],
  nursery: [0.92, 0.76, 0.52],
  bathroom: [0.84, 0.86, 0.84],
  library: [0.68, 0.74, 0.52],
  attic: [0.84, 0.64, 0.44],
};
/** The light from above that shapes things. No daylight in it, so all rooms have the same. */
export const EVENING_DIRECT: Rgb = [0.58, 0.44, 0.29];

/** Dusk that comes from everywhere and not from a window of the map: glass walls and roof windows. */
export const DUSK_EVERYWHERE: Readonly<Partial<Record<RoomId, number>>> = { garden: 0.6, stairs: 0.16, attic: 0.14 };
/** What burns and is not a lamp. */
export const FIRES: ReadonlySet<string> = new Set(["house/boiler"]);

/** Flush: under a ceiling. Glass: only the glass of a lamp that is there. Bulb: under a shade that is there. Ball: on a cord. */
type Kind = "flush" | "glass" | "bulb" | "ball" | "flame";
export interface Lamp {
  kind: Kind;
  /** From the corner of the room with the smallest x and z, at its floor. For a ball the top of its cord. */
  at: Vec3;
  cord?: number;
}

export const LAMPS: Readonly<Record<RoomId, readonly Lamp[]>> = {
  living: [{ kind: "glass", at: [4, 2.591, 3] }],
  kitchen: [{ kind: "glass", at: [2.7, 2.591, 4.5] }],
  hall: [{ kind: "glass", at: [8.4, 2.591, 2] }, { kind: "glass", at: [3.4, 2.591, 2] }],
  garden: [{ kind: "ball", at: [2.2, 5.46, 3], cord: 1.1 }, { kind: "ball", at: [2.2, 5.46, 7.4], cord: 1.3 }],
  pantry: [{ kind: "bulb", at: [1.65, 2.12, 5.1] }],
  stairs: [{ kind: "ball", at: [6.6, 5.48, 2.6], cord: 0.7 }, { kind: "ball", at: [1.8, 5.48, 2.6], cord: 0.7 }],
  boiler: [{ kind: "flush", at: [4, 2.6, 5.6] }],
  vault: [{ kind: "flame", at: [6.6, 2.27, 4.2] }, { kind: "flush", at: [2.4, 2.6, 4] }],
  landing: [{ kind: "flush", at: [3.4, 2.6, 2.6] }, { kind: "flush", at: [8.2, 2.6, 2.6] }],
  bedroom: [{ kind: "flush", at: [3.5, 2.6, 3.4] }],
  nursery: [{ kind: "flush", at: [3, 2.6, 3] }],
  bathroom: [{ kind: "flush", at: [2.5, 2.6, 3] }],
  library: [{ kind: "bulb", at: [2.2, 2.12, 1.65] }],
  attic: [{ kind: "ball", at: [5, 2.5, 3.5], cord: 0.12 }, { kind: "ball", at: [13.6, 2.5, 3.5], cord: 0.12 }],
};

const SHINE: Readonly<Record<Kind, { color: Rgb; reach: number; drop: number }>> = {
  flush: { color: [0.62, 0.42, 0.2], reach: 6, drop: 0.12 },
  glass: { color: [0.62, 0.42, 0.2], reach: 6, drop: 0.12 },
  bulb: { color: [0.72, 0.46, 0.18], reach: 5, drop: 0.1 },
  ball: { color: [0.66, 0.45, 0.22], reach: 6.5, drop: 0 },
  flame: { color: [0.8, 0.42, 0.12], reach: 5, drop: 0.05 },
};

/** Where the light of a lamp is, on the map. */
export const placeLamp = (r: MapRoom, { at, cord = 0 }: Lamp): Vec3 => [r.min[0] + at[0], r.min[1] + at[1] - cord, r.min[2] + at[2]];

/** The glow of every lamp, in the frame of the map. */
export function lampsOf(rooms: readonly MapRoom[]): { at: Vec3; reach: number; color: Rgb }[] {
  return rooms.flatMap((r) => LAMPS[r.id].map((l) => {
    const { color, reach, drop } = SHINE[l.kind];
    const [x, y, z] = placeLamp(r, l);
    return { at: [x, y - drop, z] as Vec3, reach, color };
  }));
}
