// Ground floor east slice (redesign-house-level 4.1, first part): the kitchen, hall, living room,
// dining room and sunroom of the redesigned house as one playable level, with the real sunroom
// mouse hole, so carry routes are measured against the full-level rule (10-40 m) and the props
// keep the full 6 m from the seeker spawn in the hall.
//
// Slice-only closures until the rest of tier S lands (each is marked below):
// - the pantry, mudroom, front-garden and sunroom-garden doors lead to zones that are not in the
//   slice, so the compiler closes them (solid, rendered as closed doors); the sunroom vent is a
//   garden gate and stays closed;
// - the stairs are compiled in task 2.2: until then the main stair (closed by its tier gate in S
//   and without the upper floor here) and the cellar stair are solid stairwell blocks;
// - one more cheese spot (the pilot's onion sack, 26 m from the hole) so a round's 3 pieces do not
//   always land on the same 3 spots, and two more kitchen hider spawns (10 in total) for 9 hiders.
import {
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
  SUNROOM_INSTANCES,
  SUNROOM_ZONE,
  TIERS,
} from "./grandma-house";
import type { InstanceDef, LevelDef, NavMove, ZoneDef } from "./types";

const both: NavMove["bodies"] = ["mouse", "seeker"];
const mouse: NavMove["bodies"] = ["mouse"];

const ZONES = [KITCHEN_ZONE, HALL_ZONE, LIVING_ZONE, DINING_ZONE, SUNROOM_ZONE];
const IDS = new Set(ZONES.map((z) => z.id));
/** Neighbours inside the slice only (the others are not compiled). */
const sliceZone = (z: ZoneDef): ZoneDef => ({ ...z, neighbours: z.neighbours.filter((n) => IDS.has(n)) });

/** Slice: solid stairwells until the compiler builds stairs (task 2.2). */
const stairwell = (id: string, rect: [number, number, number, number], label: string): InstanceDef => ({
  id,
  zone: "hall",
  artId: "slice/stairwell",
  variant: "a",
  transform: { pos: [(rect[0] + rect[2]) / 2, 0, (rect[1] + rect[3]) / 2], yaw: 0, size: [Math.round((rect[2] - rect[0]) * 1000) / 1000, 2.8, Math.round((rect[3] - rect[1]) * 1000) / 1000] },
  solid: true,
  colliders: "auto",
  shape: "block",
  rect,
  y: [0, 2.8],
  label,
});

/** Slice: a full-height block outside a closed doorway. */
const seal = (id: string, zone: string, rect: [number, number, number, number]): InstanceDef => ({ ...stairwell(id, rect, "Slice: seal"), zone, artId: "slice/seal" });

export const GROUND_EAST: LevelDef = {
  id: "ground-east",
  version: 1,
  formatVersion: 1,
  floors: FLOORS.filter((f) => f.id === "ground"),
  tiers: TIERS,
  zones: ZONES.map(sliceZone),
  instances: [
    ...KITCHEN_INSTANCES,
    ...HALL_INSTANCES,
    ...LIVING_INSTANCES,
    ...DINING_INSTANCES,
    ...SUNROOM_INSTANCES,
    stairwell("slice-stair-main", [-2.3, 0.6, -1.1, 5.1], "Slice: main stairwell"),
    stairwell("slice-stair-cellar", [-3.5, 0.6, -2.3, 4.5], "Slice: cellar stairwell"),
    // Slice: seals behind the doors that stay closed here. The floor slab runs under the wall, so
    // a mouse could stand on its outer edge behind a closed door's thin panel, outside the house
    // (the compiler must close gated doors the same way, task 2.2).
    seal("slice-seal-pantry", "kitchen", [-8.2, -0.97, -7, -0.8]),
    seal("slice-seal-mudroom", "hall", [-6.2, 4, -6.03, 5]),
    seal("slice-seal-front", "hall", [-5.2, 6.03, -4, 6.2]),
    seal("slice-seal-sunroom-garden", "sunroom", [7.2, 6.03, 8.4, 6.2]),
  ],
  openings: [...KITCHEN_OPENINGS, ...EAST_OPENINGS],
  stairs: [],
  props: [...KITCHEN_PROPS, ...EAST_PROPS],
  lamps: [...KITCHEN_LAMPS, ...EAST_LAMPS],
  spots: [
    ...KITCHEN_SPOTS,
    ...EAST_SPOTS,
    // Slice: a fourth cheese spot and two more hider spawns (see the header).
    { id: "c-kitchen-onions", kind: "cheese", zone: "kitchen", pos: [-9.5, 0.35, -5.4], node: "k_onions", label: "Slice: on the onion sack" },
    { id: "spawn-hider-e1", kind: "hiderSpawn", zone: "kitchen", pos: [-7.6, 0, -6.4], node: "k_nw" },
    { id: "spawn-hider-e2", kind: "hiderSpawn", zone: "kitchen", pos: [-2.8, 0, -5], node: "k_ne2" },
  ],
  nav: {
    // Slice fix (as in the pilot): k_crack 0.4 m off the wall line, where the seeker body fits.
    nodes: [...KITCHEN_NODES.map((n) => (n.id === "k_crack" ? { ...n, pos: [-1.4, 0, -2.25] as [number, number, number] } : n)), ...EAST_NODES, { id: "k_onions", pos: [-9.5, 0.35, -5.4], zone: "kitchen" }, { id: "k_nw", pos: [-7.6, 0, -6.4], zone: "kitchen" }, { id: "k_ne2", pos: [-2.8, 0, -5], zone: "kitchen" }],
    moves: [
      ...KITCHEN_MOVES,
      ...EAST_MOVES,
      { from: "k_w", to: "k_onions", move: "jump", bodies: mouse, carrierOk: false },
      { from: "k_onions", to: "k_w", move: "drop", bodies: mouse, carrierOk: true },
      ...[
        ["k_nw", "k_w"],
        ["k_nw", "k_c"],
        ["k_ne2", "k_ne"],
        ["k_ne2", "k_dLR"],
      ].flatMap(([a, b]): NavMove[] => [
        { from: a!, to: b!, move: "walk", bodies: both, carrierOk: true },
        { from: b!, to: a!, move: "walk", bodies: both, carrierOk: true },
      ]),
    ],
  },
};
