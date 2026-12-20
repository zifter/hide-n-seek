// The redesigned grandma's house (redesign-house-level), as far as it is built: tier S (the ground
// floor and the cellar) and tier M (the landing, bedroom and spare room, task 4.2), with the stairs
// compiled (task 2.2). The bathroom, sewing room, attic, garden and shed are added in task 4.3; until
// then tiers L and LG compile to tier M, their gates stay closed and the attic stair is boxed in.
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
  BEDROOM_ZONE,
  LANDING_ZONE,
  SPARE_ZONE,
  UPPER_INSTANCES,
  UPPER_LAMPS,
  UPPER_MOVES,
  UPPER_NODES,
  UPPER_OPENINGS,
  UPPER_PROPS,
  UPPER_SPOTS,
  UPPER_STAIRS,
  WEST_LAMPS,
  WEST_MOVES,
  WEST_NODES,
  WEST_OPENINGS,
  WEST_PROPS,
  WEST_SPOTS,
  WEST_STAIRS,
} from "./grandma-house";
import type { LevelDef, ZoneDef } from "./types";

const ZONES = [KITCHEN_ZONE, PANTRY_ZONE, MUDROOM_ZONE, HALL_ZONE, LIVING_ZONE, DINING_ZONE, SUNROOM_ZONE, CELLAR_WEST_ZONE, CELLAR_EAST_ZONE, LANDING_ZONE, BEDROOM_ZONE, SPARE_ZONE];
const IDS = new Set(ZONES.map((z) => z.id));
/** Neighbours among the built zones only. */
const built = (z: ZoneDef): ZoneDef => ({ ...z, neighbours: z.neighbours.filter((n) => IDS.has(n)) });

export const GRANDMA_HOUSE: LevelDef = {
  id: "grandma-house",
  version: 2,
  formatVersion: 1,
  floors: FLOORS.filter((f) => f.id !== "attic"),
  tiers: TIERS,
  zones: ZONES.map(built),
  instances: [...KITCHEN_INSTANCES, ...PANTRY_INSTANCES, ...MUDROOM_INSTANCES, ...HALL_INSTANCES, HALL_STAIR_RAIL, ...LIVING_INSTANCES, ...DINING_INSTANCES, ...SUNROOM_INSTANCES, ...CELLAR_INSTANCES, ...UPPER_INSTANCES],
  openings: [...KITCHEN_OPENINGS, ...EAST_OPENINGS, ...WEST_OPENINGS, ...UPPER_OPENINGS],
  stairs: [...HALL_STAIRS, ...WEST_STAIRS, ...UPPER_STAIRS],
  props: [...KITCHEN_PROPS, ...EAST_PROPS, ...WEST_PROPS, ...UPPER_PROPS],
  lamps: [...KITCHEN_LAMPS, ...EAST_LAMPS, ...WEST_LAMPS, ...UPPER_LAMPS],
  spots: [...KITCHEN_SPOTS, ...EAST_SPOTS, ...WEST_SPOTS, ...UPPER_SPOTS],
  nav: { nodes: [...KITCHEN_NODES, ...EAST_NODES, ...WEST_NODES, ...UPPER_NODES], moves: [...KITCHEN_MOVES, ...EAST_MOVES, ...WEST_MOVES, ...UPPER_MOVES] },
};
