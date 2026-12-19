// The redesigned grandma's house in the LevelDef format (redesign-house-level D10), ported from
// `openspec/changes/redesign-house-level/layout/level-layout.json` (layout v1, d830e08).
//
// Kitchen pilot (task 1.2): only the kitchen zone is ported so far. Disguise props are expanded
// from the layout's clusters to one instance each, with its own `artId` and `variant` and at least
// 0.5 m spacing. Nav nodes and moves are the layout's kitchen graph; nodes for the spawn spots and
// the intermediate nodes the physics walk needed are marked "pilot fix" (task 1.4: fixed until the
// validator is green). The remaining zones are ported in task 2.1.
import type { FloorDef, InstanceDef, NavMove, NavNode, OpeningDef, PropDef, SpotDef, TierDef, ZoneDef } from "./types";

export const FLOORS: FloorDef[] = [
  { id: "cellar", y: -2.6, ceiling: 2.4 },
  { id: "ground", y: 0, ceiling: 2.8 },
  { id: "upper", y: 3, ceiling: 2.6 },
  { id: "attic", y: 6, ceiling: 2.6, roof: { ridgeZ: -1, ridgeH: 2.6, eaveH: 0.3, eaveZ: [-8, 6] } },
];

export const TIERS: TierDef[] = [
  { id: "S", players: [2, 5], opens: ["core"] },
  { id: "M", players: [6, 8], opens: ["core", "upper"] },
  { id: "L", players: [9, 10], opens: ["core", "upper", "upper-west", "attic"] },
  { id: "LG", players: [9, 10], opens: ["core", "upper", "garden"] },
];

export const KITCHEN_ZONE: ZoneDef = {
  id: "kitchen",
  floor: "ground",
  tier: "core",
  name: { en: "Kitchen", ru: "Кухня" },
  rect: [-10, -8, -1, -1],
  bounds: [{ min: [-10, 0, -8], max: [-1, 3, -1] }],
  neighbours: ["hall", "living", "pantry"],
  mood: "warm-morning",
};

type InstanceRow = [id: string, artId: string, rect: [number, number, number, number], y: [number, number], shape: InstanceDef["shape"], extra?: Partial<InstanceDef>];

// Layout rows (rect and y exactly as in layout v1; transform is derived from them).
const KITCHEN_ROWS: InstanceRow[] = [
  ["k-counter", "kitchen/counter", [-9.9, -7.9, -4.2, -7.3], [0, 0.9], "block", { tags: ["perch"], label: "Counter + sink" }],
  ["k-stove", "kitchen/stove", [-4.2, -7.9, -3.2, -7.2], [0, 0.9], "block", { tags: ["landmark", "perch"], label: "Wood stove" }],
  ["k-counter-e", "kitchen/counter-e", [-3.2, -7.9, -1.1, -7.3], [0, 0.9], "block", { tags: ["perch"], label: "Counter" }],
  ["k-spice", "kitchen/spice", [-3, -7.9, -2, -7.6], [1.32, 1.35], "hang", { label: "Spice shelf 1.35" }],
  ["k-cupboards", "kitchen/cupboards", [-9.9, -7.9, -6, -7.55], [1.55, 2.3], "hang", { label: "Wall cupboards" }],
  ["k-crate", "kitchen/crate", [-6, -7.25, -5.5, -6.85], [0, 0.45], "block", { tags: ["step"], label: "Bread crate" }],
  // Validator fix (pilot): 1.7 m was exactly 1.0 m above the radiator top 0.4 m away, inside the
  // generous mouse reach, and no seeker perch reaches it; D3 asks for more than 1.05 m.
  ["k-icebox", "kitchen/icebox", [-9.9, -3.2, -9.2, -2.4], [0, 1.8], "block", { label: "Icebox" }],
  ["k-dresser", "kitchen/dresser", [-1.6, -4.6, -1.1, -2.6], [0, 2.4], "shelves", { levels: [0.9], tags: ["landmark"], label: "Welsh dresser" }],
  ["k-scuttle", "kitchen/scuttle", [-2.1, -3.2, -1.65, -2.8], [0, 0.45], "block", { tags: ["step", "perch"], label: "Scuttle" }],
  ["k-table", "kitchen/table", [-6.6, -5.2, -4.4, -3.8], [0, 0.75], "table", { label: "Kitchen table" }],
  ["k-chair-1", "kitchen/chair", [-7.1, -4.75, -6.65, -4.3], [0, 0.45], "table"],
  ["k-chair-2", "kitchen/chair", [-4.35, -4.75, -3.9, -4.3], [0, 0.45], "table"],
  ["k-chair-3", "kitchen/chair", [-5.75, -5.7, -5.3, -5.25], [0, 0.45], "table"],
  ["k-chair-4", "kitchen/chair", [-5.75, -3.75, -5.3, -3.3], [0, 0.45], "table"],
  ["k-stool", "kitchen/stool", [-2.6, -6.9, -2.2, -6.5], [0, 0.6], "table", { tags: ["perch"], label: "Stool" }],
  ["k-bin", "kitchen/bin", [-9.8, -6.8, -9.3, -6.3], [0, 0.5], "block", { label: "Bin" }],
  ["k-onions", "kitchen/onions", [-9.8, -5.8, -9.2, -5], [0, 0.35], "block", { label: "Onion sack" }],
  ["k-radiator", "kitchen/radiator", [-9.97, -4.6, -9.82, -3.6], [0.15, 0.7], "raised"],
  ["k-mop", "kitchen/mop", [-1.6, -1.7, -1.2, -1.3], [0, 0.4], "block", { label: "Mop" }],
];

const r3 = (n: number) => Math.round(n * 1000) / 1000;

function instance(zone: string, [id, artId, rect, y, shape, extra]: InstanceRow, floorY = 0): InstanceDef {
  return {
    id,
    zone,
    artId,
    variant: "a",
    transform: {
      pos: [r3((rect[0] + rect[2]) / 2), r3(floorY + y[0]), r3((rect[1] + rect[3]) / 2)],
      yaw: 0,
      size: [r3(rect[2] - rect[0]), r3(y[1] - y[0]), r3(rect[3] - rect[1])],
    },
    solid: true,
    colliders: "auto",
    shape,
    rect,
    y,
    ...extra,
  };
}

export const KITCHEN_INSTANCES: InstanceDef[] = KITCHEN_ROWS.map((r) => instance("kitchen", r));

export const KITCHEN_OPENINGS: OpeningDef[] = [
  { id: "d-kitchen-hall", kind: "door", floor: "ground", wall: "z", at: -1, span: [-5.4, -4.4] },
  { id: "d-kitchen-pantry", kind: "door", floor: "ground", wall: "z", at: -1, span: [-8.2, -7] },
  { id: "d-kitchen-living", kind: "door", floor: "ground", wall: "x", at: -1, span: [-6.2, -5] },
  { id: "g-kitchen-living-crack", kind: "mouseGap", floor: "ground", wall: "x", at: -1, span: [-2.45, -2.05] },
  { id: "w-kitchen-n", kind: "window", floor: "ground", wall: "z", at: -8, span: [-8.6, -6.6], sill: 0.95, top: 2.2, note: "art opening; collision stays solid and glass blocks the net" },
];

/** Layout clusters expanded per instance (0.5 m apart, one variant each). */
export const KITCHEN_PROPS: PropDef[] = [
  // pc-kitchen-mug-1: 3 mugs on the dresser plate rack, along the rack (z). Art-check fix (pilot):
  // the layout put a mug exactly on the hide spot; mugs now flank the spot (0.3 m and more).
  { id: "kitchen-mug-1", zone: "kitchen", kind: "mug", artId: "prop/mug", variant: "a", pos: [-1.35, 0.9, -4.4], yaw: 0.3 },
  { id: "kitchen-mug-2", zone: "kitchen", kind: "mug", artId: "prop/mug", variant: "b", pos: [-1.35, 0.9, -3.9], yaw: 1.2 },
  { id: "kitchen-mug-3", zone: "kitchen", kind: "mug", artId: "prop/mug", variant: "c", pos: [-1.35, 0.9, -2.9], yaw: 2.4 },
  // pc-kitchen-mug-2: a breakfast cup on the table.
  { id: "kitchen-mug-4", zone: "kitchen", kind: "mug", artId: "prop/mug", variant: "a", pos: [-5, 0.75, -4.5], yaw: 0.8 },
  // pc-kitchen-jar-3: 3 jars on the counter under the cupboards.
  { id: "kitchen-jar-1", zone: "kitchen", kind: "jar", artId: "prop/jar", variant: "a", pos: [-9, 0.9, -7.6], yaw: 0 },
  { id: "kitchen-jar-2", zone: "kitchen", kind: "jar", artId: "prop/jar", variant: "b", pos: [-8.5, 0.9, -7.6], yaw: 0 },
  { id: "kitchen-jar-3", zone: "kitchen", kind: "jar", artId: "prop/jar", variant: "c", pos: [-8, 0.9, -7.6], yaw: 0 },
  // pc-kitchen-jar-4: 2 jars on the spice shelf, beside the hide spot (art-check fix, pilot).
  { id: "kitchen-jar-4", zone: "kitchen", kind: "jar", artId: "prop/jar", variant: "a", pos: [-2.9, 1.35, -7.75], yaw: 0 },
  { id: "kitchen-jar-5", zone: "kitchen", kind: "jar", artId: "prop/jar", variant: "c", pos: [-2.4, 1.35, -7.75], yaw: 0 },
  // pc-kitchen-slipper-5: 2 slippers warming by the stove.
  { id: "kitchen-slipper-1", zone: "kitchen", kind: "slipper", artId: "prop/slipper", variant: "a", pos: [-3.95, 0, -6.8], yaw: 0.2 },
  { id: "kitchen-slipper-2", zone: "kitchen", kind: "slipper", artId: "prop/slipper", variant: "b", pos: [-3.45, 0, -6.8], yaw: -0.15 },
];

export const KITCHEN_LAMPS = [{ id: "lamp-kitchen", zone: "kitchen", pos: [-5.5, 2.6, -4.5] as [number, number, number], artId: "lamp/kitchen" }];

export const KITCHEN_SPOTS: SpotDef[] = [
  { id: "h-kitchen-1", kind: "hide", zone: "kitchen", pos: [-5.5, 0, -4.5], quality: "obvious", tags: ["dark", "under"], exposure: 0.5, capacity: 3, label: "Under the kitchen table", node: "s:h-kitchen-1", cover: ["k-table"] },
  { id: "h-kitchen-2", kind: "hide", zone: "kitchen", pos: [-9.55, 0, -6], quality: "obvious", tags: ["behind"], exposure: 0.5, capacity: 2, label: "Behind the bin", node: "s:h-kitchen-2", cover: ["k-bin", "k-onions"] },
  { id: "h-kitchen-3", kind: "hide", zone: "kitchen", pos: [-1.35, 0.9, -3.6], quality: "clever", tags: ["high", "prop-cluster"], exposure: 0.3, capacity: 2, label: "Dresser plate rack (mug disguise)", node: "s:h-kitchen-3", cover: ["k-dresser", "k-scuttle"] },
  { id: "h-kitchen-4", kind: "hide", zone: "kitchen", pos: [-9.55, 0, -4.8], quality: "clever", tags: ["behind"], exposure: 0.3, capacity: 2, label: "Behind the onion sack", node: "s:h-kitchen-4", cover: ["k-onions", "k-radiator"] },
  // Validator fix (pilot): z -7.75 put the mouse 1 cm into the wall behind the 0.3 m shelf.
  { id: "h-kitchen-5", kind: "hide", zone: "kitchen", pos: [-2.15, 1.35, -7.72], quality: "risky", tags: ["high"], exposure: 0.8, capacity: 1, label: "Spice shelf", node: "s:h-kitchen-5", cover: ["k-counter-e", "k-spice"] },
  { id: "h-kitchen-6", kind: "hide", zone: "kitchen", pos: [-8.25, 0.9, -7.6], quality: "risky", tags: ["high"], exposure: 0.8, capacity: 1, label: "Jar row on the counter", node: "s:h-kitchen-6", cover: ["k-counter", "k-cupboards"] },
  { id: "c-kitchen-counter", kind: "cheese", zone: "kitchen", pos: [-5.2, 0.9, -7.6], node: "k_counter", label: "crate 0.45 -> counter 0.9; carrier drops off the counter edge" },
  { id: "c-kitchen-table", kind: "cheese", zone: "kitchen", pos: [-5.5, 0.75, -4.5], node: "k_table", label: "chair 0.45 -> table 0.75 among breakfast cups" },
  { id: "spawn-hider-1", kind: "hiderSpawn", zone: "kitchen", pos: [-8.5, 0, -6], node: "k_w" },
  { id: "spawn-hider-2", kind: "hiderSpawn", zone: "kitchen", pos: [-2.5, 0, -3], node: "k_e" },
  { id: "spawn-hider-3", kind: "hiderSpawn", zone: "kitchen", pos: [-6.5, 0, -2], node: "k_s" },
];

const both: NavMove["bodies"] = ["mouse", "seeker"];
const mouse: NavMove["bodies"] = ["mouse"];

export const KITCHEN_NODES: NavNode[] = [
  { id: "k_w", pos: [-8.5, 0, -5.5], zone: "kitchen" },
  // Pilot fix: k_c was under the table (-5.5, -4.5), where the seeker cannot stand and a mouse
  // cannot jump onto the table above it; it is now the open floor north of the table.
  { id: "k_c", pos: [-5.5, 0, -6.3], zone: "kitchen" },
  { id: "k_ne", pos: [-2.5, 0, -5.5], zone: "kitchen" },
  { id: "k_counter", pos: [-5.2, 0.9, -7.6], zone: "kitchen" },
  // Pilot fix: door nodes 0.4 m from the wall line (at 0.25 m the seeker body overlapped the wall).
  { id: "k_dP", pos: [-7.6, 0, -1.4], zone: "kitchen" },
  { id: "k_dH", pos: [-4.9, 0, -1.4], zone: "kitchen" },
  { id: "k_dLR", pos: [-1.4, 0, -5.6], zone: "kitchen" },
  { id: "k_crack", pos: [-1.25, 0, -2.25], zone: "kitchen" },
  { id: "k_table", pos: [-5.5, 0.75, -4.5], zone: "kitchen" },
  { id: "s:h-kitchen-1", pos: [-5.5, 0, -4.5], zone: "kitchen" },
  { id: "s:h-kitchen-2", pos: [-9.55, 0, -6], zone: "kitchen" },
  { id: "s:h-kitchen-3", pos: [-1.35, 0.9, -3.6], zone: "kitchen" },
  { id: "s:h-kitchen-4", pos: [-9.55, 0, -4.8], zone: "kitchen" },
  { id: "s:h-kitchen-5", pos: [-2.15, 1.35, -7.72], zone: "kitchen" },
  { id: "s:h-kitchen-6", pos: [-8.25, 0.9, -7.6], zone: "kitchen" },
  // Pilot fix: nodes for the spawn spots (D4 needs a node within 0.5 m of every spot).
  { id: "k_e", pos: [-2.5, 0, -3], zone: "kitchen" },
  { id: "k_s", pos: [-6.5, 0, -2], zone: "kitchen" },
  // Pilot fix: the vertical routes of the zone sheet as nodes (chair 0.45 -> table 0.75; scuttle
  // 0.45 -> plate rack 0.9; counter front 0.9 -> spice shelf 1.35).
  { id: "k_chair3", pos: [-5.525, 0.45, -5.475], zone: "kitchen" },
  { id: "k_scuttle", pos: [-1.875, 0.45, -3], zone: "kitchen" },
  { id: "k_counter_e", pos: [-2.2, 0.9, -7.42], zone: "kitchen" },
];

/** Two directed moves. */
const pair = (a: string, b: string, move: NavMove["move"], bodies: NavMove["bodies"], back: NavMove["move"] = move, carrierUp = true, carrierDown = true): NavMove[] => [
  { from: a, to: b, move, bodies, carrierOk: carrierUp && move !== "jump" },
  { from: b, to: a, move: back, bodies, carrierOk: carrierDown && back !== "jump" },
];

export const KITCHEN_MOVES: NavMove[] = [
  ...pair("k_w", "k_c", "walk", both),
  ...pair("k_c", "k_ne", "walk", both),
  ...pair("k_dP", "k_w", "walk", both),
  // Pilot fix: the straight line from the doors to k_c crosses the table: mouse only.
  ...pair("k_dP", "k_c", "walk", mouse),
  ...pair("k_dH", "k_c", "walk", mouse),
  ...pair("k_dH", "k_ne", "walk", both),
  ...pair("k_ne", "k_dLR", "walk", both),
  // Pilot fix: k_ne -> k_crack ran into the dresser's side panel; the crack is reached over k_e.
  ...pair("k_c", "k_counter", "jump", mouse, "drop"),
  // Pilot fix: onto the table over a chair (the layout jumped from under the table).
  ...pair("k_c", "k_chair3", "jump", mouse, "drop"),
  ...pair("k_chair3", "k_table", "jump", mouse, "drop"),
  ...pair("k_c", "s:h-kitchen-1", "crouch", mouse),
  ...pair("k_w", "s:h-kitchen-2", "walk", mouse),
  // Pilot fix: the plate rack is reached from the scuttle; the dresser's side panel blocks the crack side.
  ...pair("k_e", "k_scuttle", "jump", mouse, "drop"),
  ...pair("k_scuttle", "s:h-kitchen-3", "jump", mouse, "drop"),
  ...pair("k_w", "s:h-kitchen-4", "walk", mouse),
  // Pilot fix: the spice shelf is reached from the front of the east counter, not from the floor.
  ...pair("k_ne", "k_counter_e", "jump", mouse, "drop"),
  ...pair("k_counter_e", "s:h-kitchen-5", "jump", mouse, "drop"),
  ...pair("k_w", "s:h-kitchen-6", "jump", mouse, "drop"),
  // Pilot fix: spawn nodes.
  ...pair("k_e", "k_crack", "walk", both),
  ...pair("k_e", "k_ne", "walk", both),
  ...pair("k_s", "k_dP", "walk", both),
  ...pair("k_s", "k_dH", "walk", both),
];
