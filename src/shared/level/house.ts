// The redesigned grandma's house (redesign-house-level), as far as it is built: all of tier S (the
// ground floor and the cellar, design D4) with the stairs compiled (task 2.2). The upper floor,
// attic, garden and shed are added in tasks 4.2 and 4.3; until then every tier compiles to tier S,
// the main stair is boxed in behind its closed `upper` gate and the garden doors are closed.
import {
  CELLAR_EAST_ZONE,
  CELLAR_INSTANCES,
  CELLAR_WEST_ZONE,
  DINING_INSTANCES,
  DINING_ZONE,
  EAST_LAMPS,
  EAST_MOVES,
  EAST_NODES,
  EAST_OPENINGS,
  EAST_PROPS,
  EAST_SPOTS,
  FLOORS,
  HALL_INSTANCES,
  HALL_STAIRS,
  HALL_STAIR_RAIL,
  HALL_ZONE,
  KITCHEN_INSTANCES,
  KITCHEN_LAMPS,
  KITCHEN_MOVES,
  KITCHEN_NODES,
  KITCHEN_OPENINGS,
  KITCHEN_PROPS,
  KITCHEN_SPOTS,
  KITCHEN_ZONE,
  LIVING_INSTANCES,
  LIVING_ZONE,
  MUDROOM_INSTANCES,
  MUDROOM_ZONE,
  PANTRY_INSTANCES,
  PANTRY_ZONE,
  SUNROOM_INSTANCES,
  SUNROOM_ZONE,
  TIERS,
  WEST_LAMPS,
  WEST_MOVES,
  WEST_NODES,
  WEST_OPENINGS,
  WEST_PROPS,
  WEST_SPOTS,
  WEST_STAIRS,
} from "./grandma-house";
import type { LevelDef, ZoneDef } from "./types";

const ZONES = [KITCHEN_ZONE, PANTRY_ZONE, MUDROOM_ZONE, HALL_ZONE, LIVING_ZONE, DINING_ZONE, SUNROOM_ZONE, CELLAR_WEST_ZONE, CELLAR_EAST_ZONE];
const IDS = new Set(ZONES.map((z) => z.id));
/** Neighbours among the built zones only. */
const built = (z: ZoneDef): ZoneDef => ({ ...z, neighbours: z.neighbours.filter((n) => IDS.has(n)) });

export const GRANDMA_HOUSE: LevelDef = {
  id: "grandma-house",
  version: 2,
  formatVersion: 1,
  floors: FLOORS.filter((f) => f.id === "cellar" || f.id === "ground"),
  tiers: TIERS,
  zones: ZONES.map(built),
  instances: [...KITCHEN_INSTANCES, ...PANTRY_INSTANCES, ...MUDROOM_INSTANCES, ...HALL_INSTANCES, HALL_STAIR_RAIL, ...LIVING_INSTANCES, ...DINING_INSTANCES, ...SUNROOM_INSTANCES, ...CELLAR_INSTANCES],
  openings: [...KITCHEN_OPENINGS, ...EAST_OPENINGS, ...WEST_OPENINGS],
  stairs: [...HALL_STAIRS, ...WEST_STAIRS],
  props: [...KITCHEN_PROPS, ...EAST_PROPS, ...WEST_PROPS],
  lamps: [...KITCHEN_LAMPS, ...EAST_LAMPS, ...WEST_LAMPS],
  spots: [...KITCHEN_SPOTS, ...EAST_SPOTS, ...WEST_SPOTS],
  nav: { nodes: [...KITCHEN_NODES, ...EAST_NODES, ...WEST_NODES], moves: [...KITCHEN_MOVES, ...EAST_MOVES, ...WEST_MOVES] },
};
