// The hiding places of a round (spec round-lifecycle): what everybody is told once it is over, and where a place is in the house.
import type { PropKind } from "./constants";
import type { Vec3 } from "./geom";
import type { MapDef, MapRoom } from "./maps/types";

/** The record of the hiding places: how it is kept (src/worker/hiding.ts) and how much of it is told. */
export const HIDING = {
  /** Places are looked at this often while the cat seeks, ms. */
  sampleMs: 100,
  /** A mouse is in the same place while it is this near to where it stopped, m, */
  placeRadius: 0.8,
  /** and a place counts from this long on, ms. */
  placeMs: 4_000,
  /** Places kept for each mouse during the round, and told after it, the longest first. */
  kept: 8,
  told: 3,
  /** The cat passes a mouse that has been in its place for this long, ms, when it comes this near, m, in the same room, */
  passAfterMs: 2_000,
  passFrom: 2,
  /** and has passed it when it is this far again, m. */
  passTo: 2.6,
} as const;

export interface HidingPlace {
  pos: Vec3;
  /** How long the mouse was there while the cat was seeking, ms. */
  ms: number;
  /** The object it looked like for most of that time. */
  as?: PropKind;
}

export interface HidingMouse {
  id: string;
  /** Its longest places, the longest first. */
  places: HidingPlace[];
  /** The closest the cat came without noticing it: how far, m, and what the mouse looked like. */
  near?: { d: number; as?: PropKind };
}

export interface HidingStory {
  round: number;
  /** The record began in the middle of the round: the server had restarted. */
  partial?: true;
  mice: HidingMouse[];
}

/** From one floor of the house to the next, m. */
const STOREY = 2.88;
/** Things on a floor stand up to this much below its height, m. */
const UNDER = 0.3;

/** The storey of a height: 0 is the ground floor, -1 the cellar. */
export const storeyOf = (y: number): number => Math.floor((y + UNDER) / STOREY);

/** The floor areas of a room, [x0, z0, x1, z1]. */
export const floorsOf = (r: MapRoom): readonly (readonly [number, number, number, number])[] => r.floors ?? [[r.min[0], r.min[2], r.max[0], r.max[2]]];

/** Whether a room is there on this storey; a tall one is on two. */
export const onStorey = (r: MapRoom, storey: number): boolean => storeyOf(r.min[1]) <= storey && storey * STOREY < r.max[1] - 1;

/** The room of a place, or null. */
export function roomAt(map: MapDef, [x, y, z]: Vec3): MapRoom | null {
  const storey = storeyOf(y);
  return map.rooms.find((r) => onStorey(r, storey) && floorsOf(r).some((f) => x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3])) ?? null;
}
