// How the lamps of an evening round light their rooms (OpenSpec lights-out). No Babylon.js in here: the light grid is worked
// out in a worker.
import type { Vec3 } from "../../shared/geom";
import { LAMPS, placeLamp, type Lamp } from "../../shared/lamps";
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

const SHINE: Readonly<Record<Lamp["kind"], { color: Rgb; reach: number; drop: number }>> = {
  flush: { color: [0.62, 0.42, 0.2], reach: 6, drop: 0.12 },
  glass: { color: [0.62, 0.42, 0.2], reach: 6, drop: 0.12 },
  bulb: { color: [0.72, 0.46, 0.18], reach: 5, drop: 0.1 },
  ball: { color: [0.66, 0.45, 0.22], reach: 6.5, drop: 0 },
  flame: { color: [0.8, 0.42, 0.12], reach: 5, drop: 0.05 },
};

/** The glow of every lamp, in the frame of the map. */
export function lampsOf(rooms: readonly MapRoom[]): { at: Vec3; reach: number; color: Rgb }[] {
  return rooms.flatMap((r) => LAMPS[r.id].map((l) => {
    const { color, reach, drop } = SHINE[l.kind];
    const [x, y, z] = placeLamp(r, l);
    return { at: [x, y - drop, z] as Vec3, reach, color };
  }));
}
