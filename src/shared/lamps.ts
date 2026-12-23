// Where the lamps of an evening round hang (OpenSpec lights-out). Some rooms have a lamp in their shell, by day too; the others
// get a simple one, only in the evening (scene/lamp-mesh.ts). The room server needs the places for the ghosts' pranks.
import type { Vec3 } from "./geom";
import type { MapRoom, RoomId } from "./maps/types";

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

/** Where the light of a lamp is, on the map. */
export const placeLamp = (r: MapRoom, { at, cord = 0 }: Lamp): Vec3 => [r.min[0] + at[0], r.min[1] + at[1] - cord, r.min[2] + at[2]];
