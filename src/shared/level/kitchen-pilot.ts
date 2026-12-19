// The kitchen pilot level (shared task group 1 of redesign-house-level, add-solo-bots and
// rich-house-art): the kitchen of the redesigned house as a standalone, playable level.
//
// Pilot-only additions, needed because the kitchen is played alone (each is marked below):
// - the doors to the hall, pantry and living room lead to zones that are not in the pilot, so
//   the compiler closes them like gates (solid, rendered as closed doors);
// - the mouse crack behind the dresser is the pilot's mouse hole (in the full level it joins the
//   kitchen and the living room, and the holes are in the sunroom and the jam cellar);
// - two more cheese spots (onion sack, bread crate), so the round can place its 3 pieces;
// - a seeker spawn by the hall door and six more hider spawns (the full level spawns the seeker
//   in the hall and spreads 12 hider spawns over tier S).
// The 10-40 m carry route rule and the 6 m prop distance from the seeker spawn cannot hold in a
// 9 x 7 m room; the pilot validator measures them and reports, with the pilot limits below.
import { KITCHEN_INSTANCES, KITCHEN_LAMPS, KITCHEN_MOVES, KITCHEN_NODES, KITCHEN_OPENINGS, KITCHEN_PROPS, KITCHEN_SPOTS, KITCHEN_ZONE, FLOORS, TIERS } from "./grandma-house";
import type { LevelDef, NavMove } from "./types";

const both: NavMove["bodies"] = ["mouse", "seeker"];
const mouse: NavMove["bodies"] = ["mouse"];

export const KITCHEN_PILOT: LevelDef = {
  id: "kitchen-pilot",
  version: 1,
  formatVersion: 1,
  floors: FLOORS.filter((f) => f.id === "ground"),
  tiers: TIERS,
  zones: [{ ...KITCHEN_ZONE, neighbours: [] }],
  instances: KITCHEN_INSTANCES,
  openings: KITCHEN_OPENINGS,
  stairs: [],
  props: KITCHEN_PROPS,
  lamps: KITCHEN_LAMPS,
  spots: [
    ...KITCHEN_SPOTS,
    // Pilot: the crack behind the dresser is the mouse hole.
    { id: "hole-kitchen-crack", kind: "hole", zone: "kitchen", pos: [-1.25, 0, -2.25], node: "k_crack", label: "Pilot hole: the mouse crack behind the dresser" },
    // Pilot: more cheese spots.
    { id: "c-kitchen-onions", kind: "cheese", zone: "kitchen", pos: [-9.5, 0.35, -5.4], node: "k_onions", label: "Pilot: on the onion sack" },
    { id: "c-kitchen-crate", kind: "cheese", zone: "kitchen", pos: [-5.75, 0.45, -7.05], node: "k_crate", label: "Pilot: on the bread crate" },
    // Pilot: seeker spawn by the hall door, facing into the kitchen (north, -z).
    { id: "spawn-seeker", kind: "seekerSpawn", zone: "kitchen", pos: [-4.9, 0, -1.6], yaw: 0, node: "k_dH" },
    // Pilot: more hider spawns, so 9 hiders start apart.
    { id: "spawn-hider-p1", kind: "hiderSpawn", zone: "kitchen", pos: [-8.5, 0, -3], node: "k_sw" },
    { id: "spawn-hider-p2", kind: "hiderSpawn", zone: "kitchen", pos: [-3, 0, -2], node: "k_se" },
    { id: "spawn-hider-p3", kind: "hiderSpawn", zone: "kitchen", pos: [-7.6, 0, -6.4], node: "k_nw" },
    { id: "spawn-hider-p4", kind: "hiderSpawn", zone: "kitchen", pos: [-2.8, 0, -5], node: "k_ne2" },
    { id: "spawn-hider-p5", kind: "hiderSpawn", zone: "kitchen", pos: [-7, 0, -3.2], node: "k_tw" },
    { id: "spawn-hider-p6", kind: "hiderSpawn", zone: "kitchen", pos: [-4.4, 0, -6.4], node: "k_n" },
  ],
  nav: {
    nodes: [
      // Pilot: the crack is closed (it is the hole), so its node moves 0.4 m off the wall line.
      ...KITCHEN_NODES.map((n) => (n.id === "k_crack" ? { ...n, pos: [-1.4, 0, -2.25] as [number, number, number] } : n)),
      { id: "k_onions", pos: [-9.5, 0.35, -5.4], zone: "kitchen" },
      { id: "k_crate", pos: [-5.75, 0.45, -7.05], zone: "kitchen" },
      { id: "k_sw", pos: [-8.5, 0, -3], zone: "kitchen" },
      { id: "k_se", pos: [-3, 0, -2], zone: "kitchen" },
      { id: "k_nw", pos: [-7.6, 0, -6.4], zone: "kitchen" },
      { id: "k_ne2", pos: [-2.8, 0, -5], zone: "kitchen" },
      { id: "k_tw", pos: [-7, 0, -3.2], zone: "kitchen" },
      { id: "k_n", pos: [-4.4, 0, -6.4], zone: "kitchen" },
    ],
    moves: [
      ...KITCHEN_MOVES,
      { from: "k_w", to: "k_onions", move: "jump", bodies: mouse, carrierOk: false },
      { from: "k_onions", to: "k_w", move: "drop", bodies: mouse, carrierOk: true },
      { from: "k_n", to: "k_crate", move: "jump", bodies: mouse, carrierOk: false },
      { from: "k_crate", to: "k_n", move: "drop", bodies: mouse, carrierOk: true },
      ...[
        ["k_sw", "k_w"],
        ["k_sw", "k_dP"],
        ["k_se", "k_dH"],
        ["k_se", "k_crack"],
        ["k_nw", "k_w"],
        ["k_nw", "k_n"],
        ["k_ne2", "k_ne"],
        ["k_ne2", "k_dLR"],
        ["k_tw", "k_w"],
        ["k_tw", "k_s"],
        ["k_n", "k_ne"],
        ["k_n", "k_c"],
      ].flatMap(([a, b]): NavMove[] => [
        { from: a!, to: b!, move: "walk", bodies: both, carrierOk: true },
        { from: b!, to: a!, move: "walk", bodies: both, carrierOk: true },
      ]),
    ],
  },
};

/** Pilot limits where the full-level rules cannot hold in one room (see the header). */
export const KITCHEN_PILOT_LIMITS = {
  /** Carry route to the nearest hole, metres (full level: 10-40). */
  carryRoute: [3, 40] as [number, number],
  /** Minimum prop distance from the seeker spawn, metres (full level: 6). */
  propFromSeekerSpawn: 0,
};
