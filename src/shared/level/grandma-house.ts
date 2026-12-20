// The redesigned grandma's house in the LevelDef format (redesign-house-level D10), ported from
// `openspec/changes/redesign-house-level/layout/level-layout.json` (layout v1, d830e08).
//
// Kitchen pilot (task 1.2): only the kitchen zone is ported so far. Disguise props are expanded
// from the layout's clusters to one instance each, with its own `artId` and `variant` and at least
// 0.5 m spacing. Nav nodes and moves are the layout's kitchen graph; nodes for the spawn spots and
// the intermediate nodes the physics walk needed are marked "pilot fix" (task 1.4: fixed until the
// validator is green). The remaining zones are ported in task 2.1.
import type { FloorDef, InstanceDef, NavMove, NavNode, OpeningDef, PropDef, SpotDef, StairDef, TierDef, ZoneDef } from "./types";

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
  ...pair("k_c", "s:h-kitchen-1", "walk", mouse),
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

// ---- Ground floor east (redesign-house-level 4.1, first part): hall, living room, dining room
// and sunroom, ported from layout v1 like the kitchen. Changes against the layout are marked
// "east fix" with the reason (validator findings, and the owner decision of 2026-12-19 that removes
// crouching: no hide spot or route may need it, so every "crouch" move of the layout is a walk for
// the 0.36 m mouse and every under-furniture spot is caught by a standing seeker).

export const HALL_ZONE: ZoneDef = {
  id: "hall",
  floor: "ground",
  tier: "core",
  name: { en: "Hall", ru: "Холл" },
  rect: [-6, -1, -1, 6],
  bounds: [{ min: [-6, 0, -1], max: [-1, 3, 6] }],
  neighbours: ["cellar-west", "dining", "garden", "kitchen", "landing", "mudroom"],
  mood: "stained-glass",
};

export const LIVING_ZONE: ZoneDef = {
  id: "living",
  floor: "ground",
  tier: "core",
  name: { en: "Living room", ru: "Гостиная" },
  rect: [-1, -8, 10, -1],
  bounds: [{ min: [-1, 0, -8], max: [10, 3, -1] }],
  neighbours: ["bedroom", "dining", "kitchen", "sunroom"],
  mood: "fire-glow",
};

export const DINING_ZONE: ZoneDef = {
  id: "dining",
  floor: "ground",
  tier: "core",
  name: { en: "Dining room", ru: "Столовая" },
  rect: [-1, -1, 5, 6],
  bounds: [{ min: [-1, 0, -1], max: [5, 3, 6] }],
  neighbours: ["hall", "living", "sunroom"],
  mood: "lamp-evening",
};

export const SUNROOM_ZONE: ZoneDef = {
  id: "sunroom",
  floor: "ground",
  tier: "core",
  name: { en: "Sunroom", ru: "Веранда" },
  rect: [5, -1, 10, 6],
  bounds: [{ min: [5, 0, -1], max: [10, 3, 6] }],
  neighbours: ["dining", "garden", "living"],
  mood: "bright-green",
};

const HALL_ROWS: InstanceRow[] = [
  ["h-console", "hall/console", [-5.95, 0.2, -5.55, 1.6], [0, 0.8], "table", { label: "Console + phone" }],
  ["h-umbrella", "hall/umbrella", [-5.9, 2, -5.6, 2.3], [0, 0.6], "block", { tags: ["step"], label: "Umbrellas" }],
  ["h-coatstand", "hall/coatstand", [-5.9, 5.3, -5.5, 5.7], [0, 1.7], "block", { label: "Coat stand" }],
  ["h-shoerack", "hall/shoerack", [-5.9, 2.4, -5.5, 3.1], [0, 0.45], "table", { label: "Shoe rack" }],
  ["h-radiator", "hall/radiator", [-5.97, 3.2, -5.82, 3.9], [0.15, 0.7], "raised"],
  ["h-banister", "hall/banister", [-3.55, 0.6, -3.5, 4.5], [0, 1.1], "block", { label: "Banister" }],
  ["h-papers", "hall/papers", [-3.4, -0.95, -3, -0.6], [0, 0.3], "block", { tags: ["step"], label: "Papers" }],
  // Encloses the main stair so the tier gate cannot be bypassed from the cellar stair side.
  ["h-stairwall", "hall/stairwall", [-2.4, 0.6, -2.3, 5.1], [0, 2.8], "block", { tags: ["landmark"], label: "Stair wall (the staircase pair)" }],
];

const LIVING_ROWS: InstanceRow[] = [
  ["lr-fireplace", "living/fireplace", [2, -8, 3.6, -7.5], [0, 1.2], "block", { tags: ["landmark"], label: "Fireplace, mantel 1.2" }],
  ["lr-hearth", "living/hearth", [1.8, -7.5, 3.8, -6.9], [0, 0.1], "block", { label: "Hearth" }],
  ["lr-logs", "living/logs", [3.65, -7.5, 4.1, -7], [0, 0.75], "block", { tags: ["step", "perch"], label: "Log basket" }],
  ["lr-footstool", "living/footstool", [3.9, -6.9, 4.4, -6.4], [0, 0.4], "block", { tags: ["step"], label: "Footstool" }],
  ["lr-sofa", "living/sofa", [3, -2.9, 6, -2.3], [0.45, 0.7], "raised", { label: "Sofa (tall legs)" }],
  ["lr-sofa-back", "living/sofa-back", [3, -2.3, 6, -2.1], [0.45, 1], "raised", { label: "Sofa back" }],
  // East fix (art request): leg colliders for the sofa art (living/sofa-legs), 6 cm square.
  ["lr-sofa-leg-1", "living/sofa-legs", [3, -2.9, 3.06, -2.84], [0, 0.45], "block"],
  ["lr-sofa-leg-2", "living/sofa-legs", [5.94, -2.9, 6, -2.84], [0, 0.45], "block"],
  ["lr-sofa-leg-3", "living/sofa-legs", [3, -2.16, 3.06, -2.1], [0, 0.45], "block"],
  ["lr-sofa-leg-4", "living/sofa-legs", [5.94, -2.16, 6, -2.1], [0, 0.45], "block"],
  ["lr-cushion", "living/cushion", [6.2, -3.4, 6.7, -3], [0, 0.3], "block", { tags: ["step"], label: "Cushion" }],
  ["lr-side", "living/side", [6.2, -2.9, 6.7, -2.4], [0, 0.6], "table", { label: "Side table" }],
  ["lr-coffee", "living/coffee", [3.5, -5, 5.5, -4.2], [0, 0.45], "table", { label: "Coffee table" }],
  // East fix (art request): the rocker is a seat on legs (0.45) with a back on its north side
  // (0.45-1.0), not a 0.45 m block, so the art can have a back and open runners.
  ["lr-rocker", "living/rocker", [0.2, -5.9, 1, -5.2], [0, 0.45], "table", { label: "Rocker seat" }],
  ["lr-rocker-back", "living/rocker-back", [0.2, -6, 1, -5.9], [0.45, 1], "raised", { label: "Rocker back" }],
  // East fix (art request): an upholstered seat (0.45, a seeker perch) and a back on the east side
  // (to 0.95), facing the fire.
  ["lr-armchair", "living/armchair", [6.5, -6.2, 7.15, -5.4], [0, 0.45], "block", { tags: ["perch"], label: "Armchair seat" }],
  ["lr-armchair-back", "living/armchair-back", [7.15, -6.2, 7.3, -5.4], [0, 0.95], "block", { label: "Armchair back" }],
  ["lr-piano", "living/piano", [-0.9, -4.6, -0.3, -2.9], [0, 1.2], "block", { tags: ["landmark"], label: "Upright piano 1.2" }],
  ["lr-keys", "living/keys", [-0.3, -4.4, -0.05, -3.1], [0.6, 0.75], "raised", { label: "Keyboard" }],
  ["lr-bench", "living/bench", [0, -4.4, 0.5, -3.1], [0, 0.55], "table", { tags: ["perch"], label: "Piano bench" }],
  ["lr-music", "living/music", [0.55, -3.9, 0.9, -3.55], [0, 0.3], "block", { tags: ["step"], label: "Music stack" }],
  // East fix (no crouch): shelves at 0.3/0.8/1.2 (were 0.4/0.8/1.2): the bottom shelf is a 0.3 m step
  // up into a 0.47 m space, so the book spot needs no jump into a slot; the top stays 1.1 m above
  // the last shelf (out of reach, D3: more than 1.05 m).
  ["lr-bookcase", "living/bookcase", [9.4, -7.4, 9.9, -5.6], [0, 2.3], "shelves", { levels: [0.3, 0.8, 1.2], label: "Bookcase" }],
  // East fix: 0.6 -> 0.45 m, a seeker perch (hops of at most 0.5 m) that sees the radio cabinet top
  // and the upper bookcase shelves (from the floor the net's line is blocked by the 0.9 m top);
  // 0.45 m square, so a mouse walks between its legs (0.40 m left exactly the mouse's width).
  ["lr-stepstool", "living/stepstool", [8.575, -7.225, 9.025, -6.775], [0, 0.45], "table", { tags: ["perch"], label: "Step stool" }],
  // East fix: a radiogram to the east wall (was 1.0 m long): it closes the pocket between its end and
  // the bookcase, where a disguised mug or book could not be netted.
  ["lr-radio", "living/radio", [8.2, -7.9, 9.9, -7.4], [0, 0.9], "block", { label: "Radiogram" }],
  ["lr-lamp", "living/lamp", [8.6, -3, 8.9, -2.7], [0, 1.6], "block", { label: "Floor lamp" }],
  ["lr-basket", "living/basket", [1.1, -5.9, 1.6, -5.4], [0, 0.3], "block", { tags: ["step"], label: "Yarn basket" }],
  ["lr-curtains", "living/curtains", [5, -7.98, 7, -7.8], [0.05, 2.4], "hang", { label: "Curtains" }],
];

const DINING_ROWS: InstanceRow[] = [
  ["dr-table", "dining/table", [0.6, 1.4, 3.4, 3.6], [0, 0.75], "table", { tags: ["landmark"], label: "Dining table" }],
  // East fix: chairs 0.45 m square like the kitchen's (0.40 m chairs leave 0.32 m between the
  // legs, exactly the mouse's width: the space under them was a pen a mouse cannot walk into).
  ["dr-chair-1", "dining/chair", [0.075, 1.775, 0.525, 2.225], [0, 0.45], "table"],
  ["dr-chair-2", "dining/chair", [0.075, 2.775, 0.525, 3.225], [0, 0.45], "table"],
  ["dr-chair-3", "dining/chair", [3.475, 1.775, 3.925, 2.225], [0, 0.45], "table"],
  ["dr-chair-4", "dining/chair", [3.475, 2.775, 3.925, 3.225], [0, 0.45], "table"],
  ["dr-chair-5", "dining/chair", [1.775, 0.825, 2.225, 1.275], [0, 0.45], "table"],
  ["dr-chair-6", "dining/chair", [1.775, 3.725, 2.225, 4.175], [0, 0.45], "table"],
  ["dr-china", "dining/china", [-0.9, 3.8, -0.4, 5.6], [0, 1.9], "block", { label: "China cabinet" }],
  ["dr-sideboard", "dining/sideboard", [1, 5.4, 3.5, 5.9], [0, 0.9], "block", { label: "Sideboard" }],
  ["dr-clock", "dining/clock", [4.4, 4.8, 4.9, 5.3], [0, 2.1], "block", { tags: ["landmark"], label: "Grandfather clock" }],
  ["dr-plant", "dining/plant", [4.4, -0.8, 4.9, -0.3], [0, 0.6], "table", { label: "Fern stand" }],
  // East fix (no crouch): top 0.7 -> 0.8, so the 0.36 m mouse fits on the lower tray (0.32 m before);
  // 0.4 m deep against the wall (was 0.6 m), so the seeker passes between it and the west chairs
  // (the 0.28 m gap sent the seeker round the table: tours, D16).
  ["dr-trolley", "dining/trolley", [-0.9, 1, -0.5, 1.8], [0, 0.8], "shelves", { levels: [0.35], label: "Tea trolley" }],
  // East fix: a pouffe as the step to the sideboard top (0.9 m is above the 0.55 m rise budget).
  ["dr-pouffe", "dining/pouffe", [0.5, 5.4, 0.95, 5.85], [0, 0.45], "block", { tags: ["step"], label: "Pouffe" }],
];

const SUNROOM_ROWS: InstanceRow[] = [
  ["sr-chair-1", "sunroom/chair", [6, 0, 6.8, 0.8], [0, 0.45], "block", { label: "Wicker chair" }],
  ["sr-chair-2", "sunroom/chair", [8, 0, 8.8, 0.8], [0, 0.45], "block", { label: "Wicker chair" }],
  ["sr-table", "sunroom/table", [7.2, 1.5, 8.2, 2.3], [0, 0.5], "table", { label: "Wicker table" }],
  ["sr-theatre", "sunroom/theatre", [9, 0, 9.9, 4.8], [0, 0.6], "steps", { levels: [0.3, 0.6], ascend: "+x", tags: ["landmark"], label: "Plant theatre 0.3/0.6" }],
  ["sr-lemon", "sunroom/lemon", [5.3, 4.8, 6.2, 5.7], [0, 0.5], "block", { label: "Lemon tree pot" }],
  ["sr-birdcage", "sunroom/birdcage", [6.2, 3, 6.7, 3.5], [0, 1.2], "table", { label: "Birdcage stand" }],
  ["sr-cans", "sunroom/cans", [5.2, 1.2, 5.6, 1.8], [0, 0.35], "block", { label: "Watering cans" }],
  ["sr-trays", "sunroom/trays", [7.4, 4.6, 8.8, 5.2], [0, 0.25], "block", { label: "Seed trays" }],
];

export const HALL_INSTANCES: InstanceDef[] = HALL_ROWS.map((r) => instance("hall", r));
export const LIVING_INSTANCES: InstanceDef[] = LIVING_ROWS.map((r) => instance("living", r));
export const DINING_INSTANCES: InstanceDef[] = DINING_ROWS.map((r) => instance("dining", r));
export const SUNROOM_INSTANCES: InstanceDef[] = SUNROOM_ROWS.map((r) => instance("sunroom", r));

const win = (id: string, wall: "x" | "z", at: number, span: [number, number], sill: number, top: number): OpeningDef => ({ id, kind: "window", floor: "ground", wall, at, span, sill, top, note: "art opening; collision stays solid and glass blocks the net" });

/** Openings of the east rooms (the kitchen's own are in KITCHEN_OPENINGS). */
export const EAST_OPENINGS: OpeningDef[] = [
  { id: "d-mudroom-hall", kind: "door", floor: "ground", wall: "x", at: -6, span: [4, 5] },
  { id: "d-hall-dining", kind: "door", floor: "ground", wall: "x", at: -1, span: [-0.8, 0.4] },
  { id: "a-living-dining", kind: "arch", floor: "ground", wall: "z", at: -1, span: [0.5, 3.5] },
  { id: "d-living-sunroom", kind: "door", floor: "ground", wall: "z", at: -1, span: [7.2, 8.4] },
  { id: "d-dining-sunroom", kind: "door", floor: "ground", wall: "x", at: 5, span: [2, 4] },
  { id: "d-front", kind: "door", floor: "ground", wall: "z", at: 6, span: [-5.2, -4], gate: "garden" },
  { id: "d-sunroom-garden", kind: "door", floor: "ground", wall: "z", at: 6, span: [7.2, 8.4], gate: "garden" },
  { id: "g-sunroom-vent", kind: "mouseGap", floor: "ground", wall: "z", at: 6, span: [9.2, 9.6], gate: "garden", note: "broken vent under the glass wall" },
  { id: "d-stair-door", kind: "gate", floor: "ground", wall: "z", at: 5.15, span: [-2.3, -1.1], gate: "upper", note: "door at the stair foot, closed in tier S" },
  win("w-living-n", "z", -8, [5, 7], 0.9, 2.4),
  win("w-living-e", "x", 10, [-3.5, -2], 0.9, 2.2),
  win("w-dining-s", "z", 6, [1, 3.5], 0.95, 2.2),
  win("w-hall-front", "z", 6, [-5.2, -4], 1, 2),
  win("w-sunroom-e", "x", 10, [-0.8, 5.8], 0.3, 2.6),
  win("w-sunroom-s", "z", 6, [5.2, 9.8], 0.3, 2.6),
];

/** The stairs of the hall (compiled in task 2.2). */
export const HALL_STAIRS: StairDef[] = [
  { id: "st-main", floor: "ground", rect: [-2.3, 0.6, -1.1, 5.1], up: "N", from: 0, to: 3, steps: 15 },
  { id: "st-cellar", floor: "ground", rect: [-3.5, 0.6, -2.3, 4.5], up: "N", from: -2.6, to: 0, steps: 13 },
];

const prop = (id: string, zone: string, kind: PropDef["kind"], variant: string, pos: [number, number, number], yaw = 0): PropDef => ({ id, zone, kind, artId: `prop/${kind}`, variant, pos, yaw });

/** Layout clusters expanded per instance (0.5 m apart, one variant each, beside the hide spots). */
export const EAST_PROPS: PropDef[] = [
  // pc-living-book-7: 4 books on the bookcase, flanking the hide spot on the 0.8 shelf.
  prop("living-book-1", "living", "book", "a", [9.65, 0.3, -7.1], 1.57),
  prop("living-book-2", "living", "book", "b", [9.65, 0.3, -6.6], 1.57),
  prop("living-book-3", "living", "book", "a", [9.65, 0.8, -6.4], 1.57),
  prop("living-book-4", "living", "book", "b", [9.65, 0.8, -5.9], 1.57),
  // pc-living-book-8 and pc-living-mug-9: a book and 2 mugs on the coffee table.
  prop("living-book-5", "living", "book", "a", [4.6, 0.45, -4.6], 0.4),
  prop("living-mug-1", "living", "mug", "a", [4, 0.45, -4.6], 0.5),
  prop("living-mug-2", "living", "mug", "c", [5.1, 0.45, -4.4], 2),
  // pc-living-cactus-10: a cactus on the radio cabinet.
  prop("living-cactus-1", "living", "cactus", "a", [8.7, 0.9, -7.65]),
  // pc-living-slipper-11: 2 slippers by the rocker (east fix: off the hide spot behind it).
  prop("living-slipper-1", "living", "slipper", "a", [1.1, 0, -6.7], 0.3),
  prop("living-slipper-2", "living", "slipper", "b", [1.6, 0, -6.9], -0.2),
  // pc-dining-mug-12: 3 teacups on the sideboard beside the hide spot.
  prop("dining-mug-1", "dining", "mug", "a", [2, 0.9, 5.65], 0.2),
  prop("dining-mug-2", "dining", "mug", "b", [2.5, 0.9, 5.65], 1.1),
  prop("dining-mug-3", "dining", "mug", "c", [3, 0.9, 5.65], 2.3),
  // pc-dining-mug-13 and pc-dining-jar-14: cups and a jam jar on the table.
  prop("dining-mug-4", "dining", "mug", "b", [2.3, 0.75, 1.8], 0.7),
  prop("dining-mug-5", "dining", "mug", "a", [3.1, 0.75, 2.45], 1.9),
  prop("dining-jar-1", "dining", "jar", "b", [1.5, 0.75, 3]),
  // pc-sunroom-cactus-15: 6 cacti on the upper step of the plant theatre, beside the hide spot.
  prop("sunroom-cactus-1", "sunroom", "cactus", "a", [9.68, 0.6, 0.5]),
  prop("sunroom-cactus-2", "sunroom", "cactus", "b", [9.68, 0.6, 1]),
  prop("sunroom-cactus-3", "sunroom", "cactus", "a", [9.68, 0.6, 1.5]),
  prop("sunroom-cactus-4", "sunroom", "cactus", "b", [9.68, 0.6, 2]),
  prop("sunroom-cactus-5", "sunroom", "cactus", "a", [9.68, 0.6, 2.8]),
  prop("sunroom-cactus-6", "sunroom", "cactus", "b", [9.68, 0.6, 3.3]),
  // pc-sunroom-jar-16: a jar on the wicker table, beside the hide spot.
  prop("sunroom-jar-1", "sunroom", "jar", "c", [7.35, 0.5, 1.65]),
];

export const EAST_LAMPS = [
  { id: "lamp-hall", zone: "hall", pos: [-5.75, 0.95, 0.9] as [number, number, number], artId: "lamp/hall" },
  { id: "lamp-living", zone: "living", pos: [8.75, 1.6, -2.85] as [number, number, number], artId: "lamp/living" },
  { id: "lamp-dining", zone: "dining", pos: [2, 2.5, 2.5] as [number, number, number], artId: "lamp/dining" },
  { id: "lamp-sunroom", zone: "sunroom", pos: [7.5, 2.5, 2.5] as [number, number, number], artId: "lamp/sunroom" },
];

const hide = (id: string, zone: string, pos: [number, number, number], quality: SpotDef["quality"], tags: SpotDef["tags"], cover: string[], label: string): SpotDef => ({
  id,
  kind: "hide",
  zone,
  pos,
  quality,
  tags,
  exposure: quality === "obvious" ? 0.5 : quality === "clever" ? 0.3 : 0.8,
  capacity: quality === "obvious" ? (tags!.includes("under") ? 3 : 2) : quality === "clever" ? 2 : 1,
  label,
  node: `s:${id}`,
  cover,
});

export const EAST_SPOTS: SpotDef[] = [
  hide("h-hall-1", "hall", [-5.73, 0, 0.9], "obvious", ["dark", "under"], ["h-console"], "Under the console table"),
  hide("h-hall-2", "hall", [-5.7, 0, 2.75], "clever", ["behind"], ["h-shoerack"], "Among boots in the shoe rack"),
  hide("h-hall-3", "hall", [-5.73, 0.8, 1.3], "risky", ["high"], ["h-console", "h-umbrella"], "On the console table by the telephone"),
  hide("h-living-1", "living", [4.5, 0, -2.6], "obvious", ["dark", "under"], ["lr-sofa", "lr-sofa-back"], "Under the sofa"),
  hide("h-living-2", "living", [0.6, 0, -6.4], "obvious", ["behind"], ["lr-rocker", "lr-rocker-back"], "Behind the rocker"),
  hide("h-living-3", "living", [9.65, 0.3, -6.1], "clever", ["prop-cluster"], ["lr-bookcase"], "Bookcase among books (book disguise)"),
  hide("h-living-4", "living", [1.35, 0.3, -5.65], "clever", ["inside"], ["lr-rocker", "lr-basket"], "In the yarn basket"),
  hide("h-living-5", "living", [-0.6, 0, -2.25], "clever", ["behind"], [], "Crack behind the piano (to the kitchen)"),
  hide("h-living-6", "living", [-0.6, 1.2, -3.75], "risky", ["high"], ["lr-piano", "lr-keys", "lr-bench"], "On the piano"),
  hide("h-living-7", "living", [2.8, 1.2, -7.72], "risky", ["high"], ["lr-fireplace", "lr-hearth"], "Mantel among the photo frames"),
  hide("h-dining-1", "dining", [2, 0, 2.5], "obvious", ["dark", "under"], ["dr-table"], "Under the dining table"),
  hide("h-dining-2", "dining", [1.5, 0.9, 5.65], "clever", ["high", "prop-cluster"], ["dr-sideboard"], "Sideboard teacups (mug disguise)"),
  hide("h-dining-3", "dining", [-0.7, 0.35, 1.4], "clever", ["behind"], ["dr-trolley"], "Tea trolley lower tray"),
  hide("h-dining-4", "dining", [2.8, 0.75, 2], "risky", ["high", "prop-cluster"], ["dr-table"], "On the table among cups"),
  hide("h-sunroom-1", "sunroom", [5.75, 0, 4.6], "obvious", ["behind"], ["sr-lemon"], "Behind the lemon pot"),
  hide("h-sunroom-2", "sunroom", [9.22, 0.3, 2.4], "clever", ["prop-cluster"], ["sr-theatre"], "Plant theatre among cacti"),
  hide("h-sunroom-3", "sunroom", [5.4, 0, 2.05], "clever", ["behind"], ["sr-cans"], "Behind the watering cans"),
  hide("h-sunroom-4", "sunroom", [7.7, 0.5, 1.9], "risky", ["high"], ["sr-table"], "On the wicker table"),
  { id: "c-living-hearth", kind: "cheese", zone: "living", pos: [2.8, 0.1, -7.2], node: "lr_hearth", label: "open hearth in front of the fire, seen from the whole room" },
  { id: "hole-sunroom", kind: "hole", zone: "sunroom", pos: [9.6, 0, 5.5], node: "holeA", label: "baseboard hole at the foot of the plant theatre" },
  { id: "spawn-seeker", kind: "seekerSpawn", zone: "hall", pos: [-4.6, 0, 3], yaw: 0, node: "h_c" },
  { id: "spawn-hider-6", kind: "hiderSpawn", zone: "living", pos: [1.8, 0, -4.8], node: "lr_sp6" },
  { id: "spawn-hider-7", kind: "hiderSpawn", zone: "living", pos: [8, 0, -5], node: "lr_sp7" },
  { id: "spawn-hider-8", kind: "hiderSpawn", zone: "living", pos: [5, 0, -3.6], node: "lr_sp8" },
  { id: "spawn-hider-9", kind: "hiderSpawn", zone: "dining", pos: [0.2, 0, 4.6], node: "dr_sp9" },
  { id: "spawn-hider-10", kind: "hiderSpawn", zone: "sunroom", pos: [7, 0, 3.5], node: "sr_sp10" },
];

const node = (id: string, zone: string, pos: [number, number, number]): NavNode => ({ id, pos, zone });

export const EAST_NODES: NavNode[] = [
  node("h_c", "hall", [-4.6, 0, 3]),
  node("h_n", "hall", [-4.7, 0, -0.3]),
  node("h_vest", "hall", [-2.9, 0, -0.2]),
  node("h_foot", "hall", [-1.7, 0, 5.5]),
  // East fix: 0.4 m from the south wall (at 5.75 the seeker overlapped it).
  node("h_front", "hall", [-4.6, 0, 5.5]),
  // East fix: the console top is reached over the shoe rack and the umbrella stand (the layout
  // jumped from the stair foot, 4 m away; the umbrella stand alone is a 0.6 m rise).
  node("h_rack", "hall", [-5.72, 0.45, 2.75]),
  node("h_umb", "hall", [-5.73, 0.6, 2.15]),
  node("lr_w", "living", [-0.4, 0, -5.6]),
  node("lr_c", "living", [4.5, 0, -3.8]),
  node("lr_e", "living", [8.5, 0, -5]),
  node("lr_hearth", "living", [2.8, 0.1, -7.2]),
  node("lr_crack", "living", [-0.6, 0, -2.25]),
  node("lr_chim", "living", [3.62, 0, -6.55]),
  node("lr_arch", "living", [2, 0, -1.25]),
  // East fix: the seeker cannot pass under the coffee table; the hearth side joins over lr_mid.
  node("lr_mid", "living", [2.8, 0, -3.8]),
  node("lr_dSR", "living", [7.8, 0, -1.25]),
  // East fix: the vertical routes of the zone sheet as nodes.
  node("lr_stool", "living", [4.15, 0.4, -6.65]),
  node("lr_logs", "living", [3.875, 0.75, -7.25]),
  node("lr_music", "living", [0.725, 0.3, -3.725]),
  node("lr_bench", "living", [0.25, 0.55, -3.75]),
  node("lr_keys", "living", [-0.14, 0.75, -3.75]),
  node("lr_sp6", "living", [1.8, 0, -4.8]),
  node("lr_sp7", "living", [8, 0, -5]),
  node("lr_sp8", "living", [5, 0, -3.6]),
  node("dr_dH", "dining", [-0.75, 0, -0.2]),
  node("dr_n", "dining", [2, 0, 0.4]),
  node("dr_s", "dining", [2, 0, 4.8]),
  node("dr_table", "dining", [2, 0.75, 2.5]),
  // East fix: z 3 -> 2.7, clear of the birdcage stand leg on the sunroom side.
  node("dr_dSR", "dining", [4.75, 0, 2.7]),
  node("dr_chair5", "dining", [2, 0.45, 1.05]),
  node("dr_sp9", "dining", [0.2, 0, 4.6]),
  node("dr_w", "dining", [-0.1, 0, 2.5]),
  node("dr_trol", "dining", [-0.1, 0, 1.4]),
  node("dr_pouffe", "dining", [0.72, 0.45, 5.6]),
  node("sr_n", "sunroom", [7.8, 0, -0.4]),
  // East fix: z 3 -> 2.7 (birdcage stand leg); the north door joins over sr_w, west of the table.
  node("sr_c", "sunroom", [7.5, 0, 2.7]),
  node("sr_w", "sunroom", [6.7, 0, 1.6]),
  node("holeA", "sunroom", [9.6, 0, 5.5]),
  node("sr_door", "sunroom", [7.8, 0, 5.5]),
  node("sr_sp10", "sunroom", [7, 0, 3.5]),
  ...EAST_SPOTS.filter((s) => s.kind === "hide").map((s) => node(s.node!, s.zone, s.pos)),
];

export const EAST_MOVES: NavMove[] = [
  // Doors between the rooms (and to the kitchen).
  ...pair("k_dH", "h_n", "walk", both),
  ...pair("k_dLR", "lr_w", "walk", both),
  ...pair("k_crack", "lr_crack", "walk", mouse),
  ...pair("h_vest", "dr_dH", "walk", both),
  ...pair("dr_n", "lr_arch", "walk", both),
  ...pair("lr_dSR", "sr_n", "walk", both),
  ...pair("dr_dSR", "sr_c", "walk", both),
  // Hall.
  ...pair("h_n", "h_c", "walk", both),
  ...pair("h_n", "h_vest", "walk", both),
  ...pair("h_c", "h_foot", "walk", both),
  ...pair("h_c", "h_front", "walk", both),
  ...pair("h_n", "s:h-hall-1", "walk", mouse),
  ...pair("h_c", "s:h-hall-2", "walk", mouse),
  ...pair("h_c", "h_rack", "jump", mouse, "drop"),
  ...pair("h_rack", "h_umb", "jump", mouse, "drop"),
  ...pair("h_umb", "s:h-hall-3", "jump", mouse, "drop"),
  // Living room.
  ...pair("lr_arch", "lr_c", "walk", both),
  ...pair("lr_w", "lr_c", "walk", both),
  ...pair("lr_c", "lr_e", "walk", both),
  ...pair("lr_w", "lr_hearth", "walk", both),
  ...pair("lr_hearth", "lr_mid", "walk", both),
  ...pair("lr_mid", "lr_c", "walk", both),
  ...pair("lr_crack", "lr_arch", "walk", both),
  ...pair("lr_e", "lr_dSR", "walk", both),
  ...pair("lr_chim", "lr_mid", "walk", both),
  ...pair("lr_chim", "lr_hearth", "walk", both),
  ...pair("lr_c", "s:h-living-1", "walk", mouse),
  ...pair("lr_w", "s:h-living-2", "walk", mouse),
  ...pair("lr_e", "s:h-living-3", "walk", mouse),
  ...pair("lr_sp6", "s:h-living-4", "walk", mouse),
  ...pair("lr_crack", "s:h-living-5", "walk", mouse),
  ...pair("lr_arch", "lr_music", "walk", mouse),
  ...pair("lr_music", "lr_bench", "jump", mouse, "drop"),
  ...pair("lr_bench", "lr_keys", "jump", mouse, "drop"),
  ...pair("lr_keys", "s:h-living-6", "jump", mouse, "drop"),
  ...pair("lr_chim", "lr_stool", "jump", mouse, "drop"),
  ...pair("lr_stool", "lr_logs", "jump", mouse, "drop"),
  ...pair("lr_logs", "s:h-living-7", "jump", mouse, "drop"),
  ...pair("lr_sp6", "lr_w", "walk", both),
  ...pair("lr_sp6", "lr_c", "walk", both),
  ...pair("lr_sp7", "lr_e", "walk", both),
  ...pair("lr_sp8", "lr_c", "walk", both),
  // Dining room.
  ...pair("dr_dH", "dr_n", "walk", both),
  ...pair("dr_n", "dr_dSR", "walk", both),
  ...pair("dr_s", "dr_dSR", "walk", both),
  ...pair("dr_n", "dr_chair5", "jump", mouse, "drop"),
  ...pair("dr_chair5", "dr_table", "jump", mouse, "drop"),
  ...pair("dr_sp9", "dr_w", "walk", both),
  ...pair("dr_w", "s:h-dining-1", "walk", mouse),
  ...pair("dr_s", "dr_pouffe", "jump", mouse, "drop"),
  ...pair("dr_pouffe", "s:h-dining-2", "jump", mouse, "drop"),
  ...pair("dr_n", "dr_trol", "walk", both),
  ...pair("dr_trol", "s:h-dining-3", "jump", mouse, "drop"),
  ...pair("dr_table", "s:h-dining-4", "walk", mouse),
  ...pair("dr_sp9", "dr_s", "walk", both),
  // Sunroom.
  ...pair("sr_n", "sr_w", "walk", both),
  ...pair("sr_w", "dr_dSR", "walk", both),
  ...pair("sr_c", "holeA", "walk", both),
  ...pair("sr_c", "sr_door", "walk", both),
  ...pair("sr_door", "s:h-sunroom-1", "walk", mouse),
  ...pair("sr_c", "s:h-sunroom-2", "walk", mouse),
  ...pair("sr_c", "s:h-sunroom-3", "walk", mouse),
  ...pair("sr_c", "s:h-sunroom-4", "jump", mouse, "drop"),
  ...pair("sr_sp10", "sr_c", "walk", both),
];
