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

// Ground floor zones end 6 cm below the upper floor (bounds max y 2.94, were 3), so a point on the
// upper floor is in exactly one zone (the upper floor lies over the hall, kitchen and living room).
export const KITCHEN_ZONE: ZoneDef = {
  id: "kitchen",
  floor: "ground",
  tier: "core",
  name: { en: "Kitchen", ru: "Кухня" },
  rect: [-10, -8, -1, -1],
  bounds: [{ min: [-10, 0, -8], max: [-1, 2.94, -1] }],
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
  // S fix (as in the pilot): 0.4 m off the wall line, where the seeker body fits.
  { id: "k_crack", pos: [-1.4, 0, -2.25], zone: "kitchen" },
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
  bounds: [{ min: [-6, 0, -1], max: [-1, 2.94, 6] }],
  neighbours: ["cellar-west", "dining", "garden", "kitchen", "landing", "mudroom"],
  mood: "stained-glass",
};

export const LIVING_ZONE: ZoneDef = {
  id: "living",
  floor: "ground",
  tier: "core",
  name: { en: "Living room", ru: "Гостиная" },
  rect: [-1, -8, 10, -1],
  bounds: [{ min: [-1, 0, -8], max: [10, 2.94, -1] }],
  neighbours: ["bedroom", "dining", "kitchen", "sunroom"],
  mood: "fire-glow",
};

export const DINING_ZONE: ZoneDef = {
  id: "dining",
  floor: "ground",
  tier: "core",
  name: { en: "Dining room", ru: "Столовая" },
  rect: [-1, -1, 5, 6],
  bounds: [{ min: [-1, 0, -1], max: [5, 2.94, 6] }],
  neighbours: ["hall", "living", "sunroom"],
  mood: "lamp-evening",
};

export const SUNROOM_ZONE: ZoneDef = {
  id: "sunroom",
  floor: "ground",
  tier: "core",
  name: { en: "Sunroom", ru: "Веранда" },
  rect: [5, -1, 10, 6],
  bounds: [{ min: [5, 0, -1], max: [10, 2.94, 6] }],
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
  // M fix: 5.55 (was 5.5), clear of the stair-foot gate at the full wall thickness.
  node("h_foot", "hall", [-1.7, 0, 5.55]),
  // M fix: the stair foot is reached along the south wall (the straight line from h_c climbs the
  // first steps of the open main stair in tier M).
  node("h_sw", "hall", [-4, 0, 5.5]),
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
  ...pair("h_c", "h_sw", "walk", both),
  ...pair("h_sw", "h_foot", "walk", both),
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

// ---- Rest of tier S (redesign-house-level 4.1, second part): pantry, mudroom and the cellar, with
// the stairs that the compiler builds (task 2.2). Changes against the layout are marked "S fix".

export const PANTRY_ZONE: ZoneDef = {
  id: "pantry",
  floor: "ground",
  tier: "core",
  name: { en: "Pantry", ru: "Кладовая" },
  rect: [-10, -1, -6, 2.5],
  bounds: [{ min: [-10, 0, -1], max: [-6, 2.94, 2.5] }],
  neighbours: ["cellar-west", "kitchen", "mudroom"],
  mood: "dim-cool",
};

export const MUDROOM_ZONE: ZoneDef = {
  id: "mudroom",
  floor: "ground",
  tier: "core",
  name: { en: "Mudroom", ru: "Прихожая-постирочная" },
  rect: [-10, 2.5, -6, 6],
  bounds: [{ min: [-10, 0, 2.5], max: [-6, 2.94, 6] }],
  neighbours: ["bathroom", "garden", "hall", "pantry"],
  mood: "overcast-utility",
};

// S fix: the cellar bounds end 6 cm below the ground floor (were 0), so a point on the ground floor
// is in exactly one zone (the cellar lies under the whole west half of the house).
export const CELLAR_WEST_ZONE: ZoneDef = {
  id: "cellar-west",
  floor: "cellar",
  tier: "core",
  name: { en: "Boiler cellar", ru: "Котельная" },
  rect: [-10, -1, -1, 6],
  bounds: [
    { min: [-10, -2.6, -1], max: [-1, -0.06, 6] },
    { min: [-9, -2.6, 6], max: [-7.8, -0.06, 9.9] },
  ],
  neighbours: ["cellar-east", "garden", "hall", "pantry"],
  mood: "boiler-glow",
};

export const CELLAR_EAST_ZONE: ZoneDef = {
  id: "cellar-east",
  floor: "cellar",
  tier: "core",
  name: { en: "Jam cellar", ru: "Погреб с вареньем" },
  rect: [-1, -1, 3, 6],
  bounds: [{ min: [-1, -2.6, -1], max: [3, -0.06, 6] }],
  neighbours: ["cellar-west"],
  mood: "dim-candle",
};

const PANTRY_ROWS: InstanceRow[] = [
  // S fix (no crouch): shelves 0.45/0.95 (were 0.45/0.9/1.35, 0.42 m apart): the jar shelf is 0.47 m
  // high, the top shelf is open above and reached from the step ladder, and the unit's top (2.2 m)
  // stays out of reach. The floor slot to the cellar is under the bottom shelf (0.42 m).
  ["p-shelves-w", "pantry/shelves-w", [-9.9, -0.9, -9.3, 2.4], [0, 2.2], "shelves", { levels: [0.45, 0.95], label: "Jar shelves 0.45/0.95" }],
  ["p-shelves-e", "pantry/shelves-e", [-6.6, -0.2, -6.1, 1.4], [0, 2.5], "shelves", { levels: [0.45, 0.9], label: "Shelves" }],
  ["p-safe", "pantry/safe", [-6.9, -0.9, -6.1, -0.3], [0, 2.1], "block", { tags: ["landmark"], label: "Cheese safe" }],
  // S fix: 0.2 m further from the shelf (was x -9.2..-8.3), so the strip under the shelf beside the slot
  // is within reach of an open edge (clearance rule).
  ["p-sacks", "pantry/sacks", [-9, 1.6, -8.1, 2.4], [0, 0.5], "block", { label: "Flour sacks" }],
  ["p-barrel", "pantry/barrel", [-8.6, 0.4, -8, 1], [0, 0.8], "block", { label: "Pickle barrel" }],
  // S fix: a 0.5 m step ladder, 0.45 m square: a seeker perch (hops of at most 0.5 m) for the shelves
  // and a mouse step to the top shelf.
  ["p-ladder", "pantry/ladder", [-8.95, -0.65, -8.5, -0.2], [0, 0.5], "table", { tags: ["perch", "step"], label: "Step ladder 0.5" }],
];

const MUDROOM_ROWS: InstanceRow[] = [
  ["m-washer", "mudroom/washer", [-9.9, 2.6, -9.2, 3.3], [0, 0.85], "block", { tags: ["landmark"], label: "Washer and mangle" }],
  ["m-tub", "mudroom/tub", [-9.9, 3.4, -9.2, 4.2], [0, 0.45], "block", { tags: ["step", "perch"], label: "Wash tub" }],
  ["m-heap", "mudroom/heap", [-9.7, 4.9, -8.9, 5.7], [0, 0.3], "block", { tags: ["step"], label: "Laundry heap" }],
  ["m-bench", "mudroom/bench", [-6.6, 2.7, -6.1, 3.8], [0, 0.45], "table", { label: "Boot bench" }],
  ["m-coats", "mudroom/coats", [-8.8, 5.6, -7.6, 5.9], [0.5, 1.6], "hang", { label: "Hanging coats" }],
  ["m-bucket", "mudroom/bucket", [-8.6, 2.7, -8.2, 3.1], [0, 0.4], "block", { label: "Bucket" }],
  ["m-wellies", "mudroom/wellies", [-8.6, 3.6, -7.8, 4], [0, 0.35], "block", { label: "Wellies" }],
];

const CELLAR_WEST_ROWS: InstanceRow[] = [
  ["c-boiler", "cellar/boiler", [-6.5, -0.9, -5.3, 0.3], [0, 1.8], "block", { tags: ["landmark"], label: "Boiler" }],
  ["c-coal", "cellar/coal", [-9.9, -0.9, -8.7, 0], [0, 0.6], "block", { label: "Coal bin" }],
  ["c-potatoes", "cellar/potatoes", [-7.7, 4.4, -6.6, 5.6], [0, 0.5], "block", { label: "Potato bins" }],
  ["c-mangle", "cellar/mangle", [-6.5, 5, -5.7, 5.8], [0, 0.6], "block", { label: "Old mangle" }],
  // S fix: 0.4 m deep (was 0.6 m), leaving 0.5 m to the crate stair: the corner between the coal bin,
  // the sacks and the tall end of the crates was a pen a carrier could drop into and never leave.
  ["c-sacks", "cellar/sacks", [-9.4, 0.1, -8.7, 0.5], [0, 0.35], "block", { tags: ["step"], label: "Coal sacks" }],
  ["c-pillar", "cellar/pillar", [-4.6, 2.4, -4.4, 2.6], [0, 2.4], "block", { label: "Pillar" }],
];

const CELLAR_EAST_ROWS: InstanceRow[] = [
  // S fix (no crouch): shelves 0.28/0.8 (were 0.45/0.9, 0.42 m apart, a slot a jumping mouse cannot
  // enter): the jar shelf is a step (under 0.3 m) into a 0.49 m space; under it 0.25 m (closed).
  ["c-jam", "cellar/jam", [-0.6, -0.95, 2, -0.5], [0, 2.4], "shelves", { levels: [0.28, 0.8], tags: ["landmark"], label: "Jam shelves" }],
  // S fix: to 2.3 m (was 1.6 m): its top was a jump from the bicycle that no seeker position nets;
  // now there is no room on it under the 2.4 m cellar ceiling.
  ["c-wine", "cellar/wine", [2.5, 0.5, 2.95, 3.5], [0, 2.3], "block", { label: "Wine rack" }],
  ["c-bench", "cellar/bench", [-0.6, 5.3, 1.9, 5.9], [0, 0.85], "table", { label: "Workbench" }],
  ["c-crate", "cellar/crate", [2, 5.3, 2.4, 5.7], [0, 0.4], "block", { tags: ["step", "perch"], label: "Crate" }],
  ["c-paint", "cellar/paint", [0.2, 5.4, 0.8, 5.8], [0, 0.3], "block", { label: "Paint cans" }],
  ["c-bike", "cellar/bike", [0.3, 2.6, 2.2, 2.75], [0.1, 0.9], "raised", { label: "Bicycle" }],
];

const CELLAR_Y = -2.6;
export const PANTRY_INSTANCES: InstanceDef[] = PANTRY_ROWS.map((r) => instance("pantry", r));
export const MUDROOM_INSTANCES: InstanceDef[] = MUDROOM_ROWS.map((r) => instance("mudroom", r));
export const CELLAR_INSTANCES: InstanceDef[] = [...CELLAR_WEST_ROWS.map((r) => instance("cellar-west", r, CELLAR_Y)), ...CELLAR_EAST_ROWS.map((r) => instance("cellar-east", r, CELLAR_Y))];
/** S fix: a 1.1 m rail across the foot end of the cellar stairwell on the hall floor. */
export const HALL_STAIR_RAIL: InstanceDef = instance("hall", ["h-rail-cellar", "hall/banister", [-3.55, 4.5, -2.4, 4.55], [0, 1.1], "block", { label: "Stairwell rail" }]);

export const WEST_OPENINGS: OpeningDef[] = [
  { id: "d-pantry-mudroom", kind: "door", floor: "ground", wall: "z", at: 2.5, span: [-7.8, -6.8] },
  { id: "d-back", kind: "door", floor: "ground", wall: "z", at: 6, span: [-7.2, -6.2], gate: "garden", note: "cat flap in the door" },
  // S fix: the slot is the whole floor under the bottom shelf from z 1 to the shelf's end (was
  // 0.42 x 1.2 m): lips of floor left around the hole under the 0.42 m shelf were standable pockets
  // deeper than the clearance rule allows.
  { id: "s-pantry-slot", kind: "floorSlot", floor: "ground", rect: [-9.9, 1, -9.3, 2.4], note: "0.6 x 1.4 m slot under the bottom pantry shelf, two-way mouse route to the cellar crate stair" },
  { id: "a-cellar-north", kind: "arch", floor: "cellar", wall: "x", at: -1, span: [-0.8, 0.4] },
  { id: "a-cellar-south", kind: "arch", floor: "cellar", wall: "x", at: -1, span: [2.6, 4] },
  { id: "d-bulkhead", kind: "door", floor: "cellar", wall: "z", at: 6, span: [-9, -7.8], gate: "garden" },
  win("w-pantry-w", "x", -10, [0, 1], 1.6, 2.2),
  win("w-mudroom-w", "x", -10, [4.3, 5.3], 1, 2),
  { id: "w-cellar-w", kind: "window", floor: "cellar", wall: "x", at: -10, span: [2.5, 3.5], sill: 1.9, top: 2.3, note: "art opening; collision stays solid and glass blocks the net" },
];

export const WEST_STAIRS: StairDef[] = [
  // S fix: the top crate is 0.15 m under the pantry floor (was 0.3 m): a flat disguise (slipper,
  // book) on it was too low for the net from the pantry and too high from the last crate a seeker
  // can stand on.
  { id: "st-crates", floor: "cellar", rect: [-9.9, 1, -9.2, 4.6], up: "N", from: -2.6, to: -0.15, steps: 9 },
  { id: "st-bulkhead", floor: "ground", rect: [-9, 6, -7.8, 9.9], up: "S", from: -2.6, to: 0, steps: 13 },
];

export const WEST_PROPS: PropDef[] = [
  // pc-pantry-jar-6: jars on the west shelves, 6 m from the seeker spawn (4 fit outside the circle).
  prop("pantry-jar-1", "pantry", "jar", "a", [-9.62, 0.45, -0.82]),
  prop("pantry-jar-2", "pantry", "jar", "b", [-9.62, 0.45, -0.32]),
  prop("pantry-jar-3", "pantry", "jar", "c", [-9.62, 0.95, -0.82]),
  prop("pantry-jar-4", "pantry", "jar", "a", [-9.62, 0.95, -0.32]),
  // pc-cellar-east-jar-17: 6 jam jars on the jam shelves beside the hide spot.
  prop("cellar-jar-1", "cellar-east", "jar", "a", [0.2, -2.32, -0.72]),
  prop("cellar-jar-2", "cellar-east", "jar", "b", [1.2, -2.32, -0.72]),
  prop("cellar-jar-3", "cellar-east", "jar", "c", [1.7, -2.32, -0.72]),
  prop("cellar-jar-4", "cellar-east", "jar", "b", [0.45, -1.8, -0.72]),
  prop("cellar-jar-5", "cellar-east", "jar", "a", [0.95, -1.8, -0.72]),
  prop("cellar-jar-6", "cellar-east", "jar", "c", [1.45, -1.8, -0.72]),
];

export const WEST_LAMPS = [
  { id: "lamp-pantry", zone: "pantry", pos: [-8, 2.6, 0.8] as [number, number, number], artId: "lamp/pantry" },
  { id: "lamp-cellar-w", zone: "cellar-west", pos: [-6, -0.4, 2.5] as [number, number, number], artId: "lamp/cellar-w" },
  { id: "lamp-cellar-e", zone: "cellar-east", pos: [1, -0.4, 2.5] as [number, number, number], artId: "lamp/cellar-e" },
];

/** Top of crate k of the crate stair (9 crates from -2.6 to -0.15). */
const crateTop = (k: number) => Math.round((-2.6 + (2.45 * k) / 9) * 10_000) / 10_000;

export const WEST_SPOTS: SpotDef[] = [
  hide("h-pantry-1", "pantry", [-8.3, 0, 1.3], "obvious", ["behind"], ["p-sacks", "p-barrel"], "Behind the barrel"),
  hide("h-pantry-2", "pantry", [-9.62, 0.45, 0.15], "clever", ["prop-cluster"], ["p-shelves-w"], "Bottom shelf among jars"),
  // S fix: beside the slot, not in it (the slot is a hole down to the crate stair).
  hide("h-pantry-3", "pantry", [-9.64, 0, 0.6], "clever", ["dark", "under"], ["p-shelves-w", "p-sacks"], "Under the shelf by the slot (escape hatch)"),
  hide("h-pantry-4", "pantry", [-9.62, 0.95, 0.3], "risky", ["high"], ["p-shelves-w"], "Top shelf"),
  hide("h-mudroom-1", "mudroom", [-6.35, 0, 3.2], "obvious", ["dark", "under"], ["m-bench"], "Under the boot bench"),
  hide("h-mudroom-2", "mudroom", [-9.3, 0.3, 5.3], "clever", ["inside"], ["m-heap", "m-coats"], "In the laundry heap"),
  hide("h-mudroom-3", "mudroom", [-8.2, 0, 5.72], "clever", ["behind"], ["m-coats"], "Behind the hanging coats"),
  hide("h-mudroom-4", "mudroom", [-9.55, 0.85, 2.95], "risky", ["high"], ["m-washer", "m-tub"], "On the washing machine"),
  hide("h-cellar-west-1", "cellar-west", [-5.9, -2.6, 0.6], "obvious", ["behind", "dark"], ["c-boiler"], "Behind the boiler"),
  hide("h-cellar-west-2", "cellar-west", [-7.15, -2.1, 5], "obvious", ["dark", "inside"], ["c-potatoes"], "In the potato bins"),
  // S fix: on crate 8, under the slot (the cellar ceiling leaves no room beside it).
  hide("h-cellar-west-3", "cellar-west", [-9.64, crateTop(8), 1.6], "clever", ["dark", "high", "under"], [], "Crate stair under the slot"),
  hide("h-cellar-west-4", "cellar-west", [-9.3, -2, -0.45], "risky", ["dark"], ["c-coal", "c-sacks"], "On the coal bin"),
  hide("h-cellar-east-1", "cellar-east", [0.7, -2.32, -0.72], "clever", ["dark", "prop-cluster"], ["c-jam"], "Jam shelves (jar disguise)"),
  hide("h-cellar-east-2", "cellar-east", [1.2, -2.6, 5.6], "clever", ["dark", "under"], ["c-bench", "c-paint"], "Under the workbench by the paint cans"),
  hide("h-cellar-east-3", "cellar-east", [1.6, -1.75, 5.6], "risky", ["dark", "high"], ["c-bench", "c-crate"], "On the workbench"),
  { id: "c-pantry-sacks", kind: "cheese", zone: "pantry", pos: [-8.55, 0.5, 2], node: "p_sacks", label: "on the flour sacks, 0.5 m; the slot to the cellar is 1 m away" },
  { id: "c-cellar-coal", kind: "cheese", zone: "cellar-west", pos: [-9.6, -2, -0.5], node: "c_coal", label: "top of the coal bin in the far west corner of the boiler cellar" },
  { id: "hole-cellar", kind: "hole", zone: "cellar-east", pos: [2.6, -2.6, -0.6], node: "holeB", label: "behind the end of the jam shelves" },
  { id: "spawn-hider-4", kind: "hiderSpawn", zone: "pantry", pos: [-7.6, 0, 0], node: "p_c" },
  { id: "spawn-hider-5", kind: "hiderSpawn", zone: "mudroom", pos: [-7.6, 0, 4.6], node: "m_c" },
  { id: "spawn-hider-11", kind: "hiderSpawn", zone: "cellar-west", pos: [-6, -2.6, 3], node: "c_sp11" },
  { id: "spawn-hider-12", kind: "hiderSpawn", zone: "cellar-east", pos: [1, -2.6, 1.8], node: "c_e" },
];

export const WEST_NODES: NavNode[] = [
  node("p_c", "pantry", [-7.5, 0, 0.1]),
  node("p_m", "pantry", [-7.6, 0, 1.3]),
  node("p_s", "pantry", [-8.55, 0, 1.3]),
  node("p_sacks", "pantry", [-8.55, 0.5, 2]),
  node("p_dM", "pantry", [-7.3, 0, 2.25]),
  node("p_wf", "pantry", [-9, 0, 0.15]),
  node("p_ladder", "pantry", [-8.72, 0.5, -0.42]),
  node("p_shelf", "pantry", [-9.5, 0, 0.1]),
  node("m_c", "mudroom", [-7.4, 0, 4.6]),
  node("m_w", "mudroom", [-8.9, 0, 4.3]),
  node("m_tub", "mudroom", [-9.55, 0.45, 3.8]),
  node("m_heap", "mudroom", [-9.3, 0.3, 5.3]),
  node("m_dH", "mudroom", [-6.25, 0, 4.5]),
  node("m_back", "mudroom", [-6.7, 0, 5.55]),
  node("h_cellar", "hall", [-2.9, 0, 0.45]),
  node("c_foot", "cellar-west", [-2.9, -2.6, 5.1]),
  node("c_se", "cellar-west", [-1.6, -2.6, 5]),
  node("c_sp11", "cellar-west", [-6, -2.6, 3]),
  node("c_w", "cellar-west", [-8.2, -2.6, 3.6]),
  node("c_nw", "cellar-west", [-8.3, -2.6, 1]),
  node("c_csacks", "cellar-west", [-9.05, -2.25, 0.3]),
  node("c_coal", "cellar-west", [-9.3, -2, -0.45]),
  node("c_mid", "cellar-west", [-4.8, -2.6, 0.8]),
  node("c_n", "cellar-west", [-3.9, -2.6, 0]),
  node("c_crate_bot", "cellar-west", [-9.55, -2.6, 5]),
  node("c_crate_top", "cellar-west", [-9.64, crateTop(9), 1.2]),
  node("c_bulk", "cellar-west", [-8.4, -2.6, 5.55]),
  node("c_archN", "cellar-west", [-1.25, -2.6, -0.2]),
  node("c_archS", "cellar-west", [-1.25, -2.6, 3.3]),
  node("c_sw", "cellar-east", [-0.2, -2.6, 2.3]),
  node("c_e", "cellar-east", [1, -2.6, 2]),
  node("c_jam", "cellar-east", [0.7, -2.6, -0.15]),
  node("holeB", "cellar-east", [2.6, -2.6, -0.2]),
  node("c_s", "cellar-east", [0.5, -2.6, 4.5]),
  node("c_crate", "cellar-east", [2.2, -2.2, 5.5]),
  ...WEST_SPOTS.filter((s) => s.kind === "hide").map((s) => node(s.node!, s.zone, s.pos)),
];

export const WEST_MOVES: NavMove[] = [
  // Doors and the stair.
  ...pair("k_dP", "p_c", "walk", both),
  ...pair("p_dM", "m_c", "walk", both),
  ...pair("m_dH", "h_c", "walk", both),
  ...pair("h_vest", "h_cellar", "walk", both),
  ...pair("h_cellar", "c_foot", "walk", both),
  // Pantry.
  ...pair("p_c", "p_dM", "walk", both),
  ...pair("p_c", "p_m", "walk", both),
  ...pair("p_m", "p_s", "walk", both),
  ...pair("p_s", "p_sacks", "jump", mouse, "drop"),
  ...pair("p_c", "p_wf", "walk", both),
  ...pair("p_wf", "p_ladder", "jump", mouse, "drop"),
  ...pair("p_c", "p_shelf", "walk", mouse),
  ...pair("p_shelf", "c_crate_top", "walk", mouse),
  ...pair("p_m", "s:h-pantry-1", "walk", mouse),
  ...pair("p_wf", "s:h-pantry-2", "jump", mouse, "drop"),
  ...pair("p_shelf", "s:h-pantry-3", "walk", mouse),
  ...pair("p_ladder", "s:h-pantry-4", "jump", mouse, "drop"),
  // Mudroom.
  ...pair("m_c", "m_dH", "walk", both),
  ...pair("m_c", "m_back", "walk", both),
  ...pair("m_c", "m_heap", "walk", both),
  ...pair("m_c", "m_w", "walk", both),
  ...pair("m_w", "m_tub", "jump", mouse, "drop"),
  ...pair("m_dH", "s:h-mudroom-1", "walk", mouse),
  ...pair("m_heap", "s:h-mudroom-2", "walk", mouse),
  ...pair("m_c", "s:h-mudroom-3", "walk", mouse),
  ...pair("m_tub", "s:h-mudroom-4", "jump", mouse, "drop"),
  // Boiler cellar.
  ...pair("c_foot", "c_sp11", "walk", both),
  ...pair("c_foot", "c_se", "walk", both),
  ...pair("c_se", "c_archS", "walk", both),
  ...pair("c_sp11", "c_w", "walk", both),
  ...pair("c_w", "c_nw", "walk", both),
  ...pair("c_w", "c_bulk", "walk", both),
  ...pair("c_w", "c_crate_bot", "walk", both),
  ...pair("c_crate_bot", "c_crate_top", "walk", mouse),
  ...pair("c_nw", "c_csacks", "jump", mouse, "drop"),
  ...pair("c_csacks", "c_coal", "jump", mouse, "drop"),
  ...pair("c_nw", "c_mid", "walk", both),
  ...pair("c_mid", "c_n", "walk", both),
  ...pair("c_n", "c_archN", "walk", both),
  ...pair("c_nw", "s:h-cellar-west-1", "walk", mouse),
  ...pair("c_bulk", "s:h-cellar-west-2", "jump", mouse, "drop"),
  ...pair("c_crate_top", "s:h-cellar-west-3", "walk", mouse),
  ...pair("c_coal", "s:h-cellar-west-4", "walk", mouse),
  // Jam cellar.
  ...pair("c_archN", "c_jam", "walk", both),
  ...pair("c_jam", "holeB", "walk", both),
  ...pair("c_jam", "c_e", "walk", both),
  ...pair("c_archS", "c_sw", "walk", both),
  ...pair("c_sw", "c_e", "walk", both),
  ...pair("c_archS", "c_s", "walk", both),
  ...pair("c_s", "c_crate", "jump", mouse, "drop"),
  ...pair("c_jam", "s:h-cellar-east-1", "walk", mouse),
  ...pair("c_s", "s:h-cellar-east-2", "walk", mouse),
  ...pair("c_crate", "s:h-cellar-east-3", "jump", mouse, "drop"),
];

// ---- Upper floor, tier M (redesign-house-level 4.2): landing, bedroom and spare room, with the main
// stair from the hall (open in M) and the chimney chase from the bedroom to the living room. Changes
// against the layout are marked "M fix".

const UPPER_Y = 3;

export const LANDING_ZONE: ZoneDef = {
  id: "landing",
  floor: "upper",
  tier: "upper",
  name: { en: "Landing", ru: "Лестничная площадка" },
  rect: [-6, -1, -1, 6],
  bounds: [{ min: [-6, 3, -1], max: [-1, 6, 6] }],
  neighbours: ["attic", "bathroom", "bedroom", "hall", "sewing", "spare"],
  mood: "skylight",
};

export const BEDROOM_ZONE: ZoneDef = {
  id: "bedroom",
  floor: "upper",
  tier: "upper",
  name: { en: "Bedroom", ru: "Спальня" },
  rect: [-4, -8, 4, -1],
  bounds: [{ min: [-4, 3, -8], max: [4, 6, -1] }],
  neighbours: ["attic", "landing", "living", "sewing", "spare"],
  mood: "night-lamp",
};

export const SPARE_ZONE: ZoneDef = {
  id: "spare",
  floor: "upper",
  tier: "upper",
  name: { en: "Spare room", ru: "Детская" },
  rect: [-1, -1, 4, 6],
  bounds: [{ min: [-1, 3, -1], max: [4, 6, 6] }],
  neighbours: ["bedroom", "landing"],
  mood: "nursery-soft",
};

const LANDING_ROWS: InstanceRow[] = [
  ["u-linen", "landing/linen", [-4.7, 5.4, -3.7, 5.9], [0, 0.5], "block", { label: "Linen chest" }],
  ["u-fern", "landing/fern", [-4.55, -0.95, -3.95, -0.55], [0, 0.6], "table", { label: "Fern stand" }],
  ["u-chair", "landing/chair", [-4.7, 3, -4.2, 3.5], [0, 0.45], "block", { tags: ["perch", "step"], label: "Hall chair" }],
  ["u-photos", "landing/photos", [-4.7, 3.6, -4.2, 4.4], [0, 0.7], "table", { label: "Photo table" }],
  ["u-rail-main", "landing/rail-main", [-2.35, 0.6, -2.3, 5.1], [0, 1.1], "block", { tags: ["landmark"], label: "Banister over the stairwell" }],
  // M fix: a rail across the south end of the stairwell, so the landing walkway past it is no drop
  // into the stair foot.
  ["u-rail-main-s", "landing/rail-main", [-2.3, 5.1, -1.1, 5.15], [0, 1.1], "block", { label: "Stairwell rail (south)" }],
  ["u-atticwall", "landing/atticwall", [-4.85, 0.2, -4.75, 4.7], [0, 2.6], "block", { label: "Attic stair wall" }],
];

const BEDROOM_ROWS: InstanceRow[] = [
  ["br-bed", "bedroom/bed", [-1.8, -7.85, 0.2, -5.6], [0.45, 0.75], "raised", { tags: ["landmark"], label: "Brass bed" }],
  ["br-bedbench", "bedroom/bedbench", [-1.8, -5.55, 0.2, -5.2], [0, 0.45], "table", { tags: ["step", "perch"], label: "Bed bench" }],
  ["br-head", "bedroom/head", [-1.8, -7.95, 0.2, -7.85], [0, 1.2], "block", { label: "Headboard" }],
  ["br-night-1", "bedroom/night", [-2.4, -7.9, -1.9, -7.4], [0, 0.6], "table", { label: "Nightstand" }],
  ["br-books", "bedroom/books", [-2.4, -7.35, -2, -7], [0, 0.3], "block", { tags: ["step"], label: "Book pile" }],
  ["br-night-2", "bedroom/night", [0.3, -7.9, 0.8, -7.4], [0, 0.6], "table", { label: "Nightstand" }],
  ["br-wardrobe", "bedroom/wardrobe", [-3.9, -4.6, -2.9, -3.4], [0, 2.1], "block", { label: "Wardrobe" }],
  ["br-chest", "bedroom/chest", [3.4, -5.5, 3.9, -4], [0, 0.9], "block", { label: "Chest of drawers" }],
  ["br-rocker", "bedroom/rocker", [1.8, -4, 2.6, -3.2], [0, 0.45], "block", { label: "Rocker" }],
  ["br-vanity", "bedroom/vanity", [-3.9, -7, -3.4, -5.8], [0, 0.75], "table", { label: "Vanity" }],
  // M fix: 0.45 m square (was 0.4 m: exactly the mouse's width between the legs).
  ["br-vstool", "bedroom/vstool", [-3.325, -6.625, -2.875, -6.175], [0, 0.45], "table", { tags: ["perch"], label: "Vanity stool" }],
  // M fix: boxes of 0.29 m (were 0.3: a rise of exactly the 0.3 m step-up failed by rounding).
  ["br-hatboxes", "bedroom/hatboxes", [-1, -2.5, -0.4, -1.3], [0, 0.87], "steps", { levels: [0.29, 0.58, 0.87], ascend: "+z", label: "Hat-box stack" }],
  ["br-chimney", "bedroom/chimney", [2.3, -8, 3.3, -7.4], [0, 2.6], "block", { label: "Chimney breast" }],
];

const SPARE_ROWS: InstanceRow[] = [
  ["sp-bed", "spare/bed", [2.8, 2.5, 3.9, 4.6], [0.45, 0.65], "raised", { label: "Narrow bed" }],
  // M fix (no crouch): levels 0.3/0.8 (were 0.4/0.8: 0.37 m rooms a jumping mouse cannot enter); the
  // ground floor of the dollhouse is a step into a 0.47 m room, under it 0.27 m (closed).
  ["sp-dollhouse", "spare/dollhouse", [0, 5, 1.6, 5.9], [0, 1.85], "shelves", { levels: [0.3, 0.8], tags: ["landmark"], label: "Dollhouse" }],
  // M fix: in front of the dollhouse (was beside it, x 1.7..2.1): the seeker's perch that sees into
  // the upper room (from the floor the 0.8 m floor board hides a flat disguise at the back).
  ["sp-toybox", "spare/toybox", [0.6, 4.3, 1.05, 4.75], [0, 0.4], "block", { tags: ["step", "perch"], label: "Toy box" }],
  ["sp-toychest", "spare/toychest", [-0.9, 2, -0.1, 2.6], [0, 0.5], "block", { label: "Toy chest" }],
  ["sp-horse", "spare/horse", [2, 0.2, 2.9, 0.6], [0, 0.7], "block", { label: "Rocking horse" }],
  ["sp-blocks", "spare/blocks", [2, 0.65, 2.4, 1], [0, 0.35], "block", { tags: ["step"], label: "Blocks" }],
  // M fix: by the east wall south of the bed (was x -0.8..0 z 2.8..4, where it closed the west side
  // of the room to the seeker).
  ["sp-pram", "spare/pram", [3, 4.8, 3.8, 5.9], [0.45, 1], "raised", { label: "Old pram" }],
  // M fix: a footstool beside the pram, the seeker's perch for its 1.0 m top (a mouse gets up there
  // from the bed; from the floor the net cannot see over the edge).
  ["sp-stool", "spare/stool", [2.3, 5.3, 2.75, 5.75], [0, 0.45], "block", { tags: ["perch", "step"], label: "Footstool" }],
  ["sp-shelf", "spare/shelf", [3.5, 0, 3.9, 1.8], [0, 2], "shelves", { levels: [0.45, 0.9], label: "Toy shelf" }],
];

export const UPPER_INSTANCES: InstanceDef[] = [
  ...LANDING_ROWS.map((r) => instance("landing", r, UPPER_Y)),
  ...BEDROOM_ROWS.map((r) => instance("bedroom", r, UPPER_Y)),
  ...SPARE_ROWS.map((r) => instance("spare", r, UPPER_Y)),
];

const upperWin = (id: string, wall: "x" | "z", at: number, span: [number, number], sill: number, top: number): OpeningDef => ({ ...win(id, wall, at, span, sill, top), floor: "upper" });

export const UPPER_OPENINGS: OpeningDef[] = [
  { id: "d-landing-bathroom", kind: "door", floor: "upper", wall: "x", at: -6, span: [5, 5.9], gate: "upper-west" },
  { id: "d-landing-sewing", kind: "door", floor: "upper", wall: "z", at: -1, span: [-5.7, -4.7], gate: "upper-west" },
  { id: "d-landing-bedroom", kind: "door", floor: "upper", wall: "z", at: -1, span: [-3.6, -2.6] },
  { id: "d-landing-spare", kind: "door", floor: "upper", wall: "x", at: -1, span: [-0.8, 0.4] },
  { id: "d-landing-spare-s", kind: "door", floor: "upper", wall: "x", at: -1, span: [5.2, 5.9], note: "second door from the south end of the landing to the spare room (D16 tours)" },
  { id: "d-sewing-bedroom", kind: "door", floor: "upper", wall: "x", at: -4, span: [-3.2, -2.2], gate: "upper-west" },
  { id: "d-bedroom-spare", kind: "door", floor: "upper", wall: "z", at: -1, span: [2, 3] },
  { id: "h-attic-hatch", kind: "gate", floor: "upper", wall: "z", at: 4.75, span: [-6, -4.8], gate: "attic", note: "attic stair foot, closed below tier L" },
  { id: "s-bedroom-chimney-gap", kind: "floorSlot", floor: "upper", rect: [3.4, -6.8, 3.84, -6.3], note: "chimney chase, lower part: one-way mouse drop into the living room beside the hearth" },
  upperWin("w-bedroom-n", "z", -8, [-1, 1], 0.9, 2.2),
  upperWin("w-spare-s", "z", 6, [1.8, 3.2], 0.9, 2.1),
];

export const UPPER_STAIRS: StairDef[] = [{ id: "st-attic", floor: "upper", rect: [-6, 0.2, -4.8, 4.7], up: "N", from: 3, to: 6, steps: 10 }];

export const UPPER_PROPS: PropDef[] = [
  // pc-bedroom-slipper-22: 3 slippers by the bed bench, beside the hide spot.
  prop("bedroom-slipper-1", "bedroom", "slipper", "a", [1.1, UPPER_Y, -5.3], 0.2),
  prop("bedroom-slipper-2", "bedroom", "slipper", "b", [0.6, UPPER_Y, -4.8], 1.4),
  prop("bedroom-slipper-3", "bedroom", "slipper", "c", [1.1, UPPER_Y, -4.8], -0.3),
  // pc-bedroom-book-23: a book on the bedside table and one on the quilt.
  prop("bedroom-book-1", "bedroom", "book", "a", [0.45, UPPER_Y + 0.6, -7.5], 0.4),
  prop("bedroom-book-2", "bedroom", "book", "b", [-0.2, UPPER_Y + 0.75, -6.2], 1.1),
  // pc-bedroom-mug-24: a mug on the vanity.
  prop("bedroom-mug-1", "bedroom", "mug", "b", [-3.65, UPPER_Y + 0.75, -6.2], 0.6),
  // pc-spare-book-25: 2 books on the toy shelf.
  prop("spare-book-1", "spare", "book", "c", [3.68, UPPER_Y + 0.9, 0.5], 1.57),
  prop("spare-book-2", "spare", "book", "a", [3.68, UPPER_Y + 0.9, 1.2], 1.57),
];

export const UPPER_LAMPS = [
  { id: "lamp-landing", zone: "landing", pos: [-3.5, 5.4, 2.5] as [number, number, number], artId: "lamp/landing" },
  { id: "lamp-bedside", zone: "bedroom", pos: [0.55, 3.75, -7.65] as [number, number, number], artId: "lamp/bedside" },
  { id: "lamp-spare", zone: "spare", pos: [1, 3.6, 1] as [number, number, number], artId: "lamp/spare" },
];

export const UPPER_SPOTS: SpotDef[] = [
  hide("h-landing-1", "landing", [-3.45, UPPER_Y, 5.65], "obvious", ["behind"], ["u-linen"], "Behind the linen chest"),
  hide("h-landing-2", "landing", [-4.45, UPPER_Y + 0.7, 4], "risky", ["high"], ["u-chair", "u-photos", "u-atticwall"], "Photo table"),
  // M fix: under the fern stand in the corner (the layout's spot was in front of it).
  hide("h-landing-3", "landing", [-4.25, UPPER_Y, -0.72], "clever", ["behind"], ["u-fern"], "Behind the fern stand in the corner"),
  hide("h-bedroom-1", "bedroom", [-0.8, UPPER_Y, -6.7], "obvious", ["dark", "under"], ["br-bed"], "Under the bed"),
  hide("h-bedroom-2", "bedroom", [0.6, UPPER_Y, -5.3], "clever", ["prop-cluster"], ["br-bed", "br-bedbench"], "Slippers by the bed (slipper disguise)"),
  hide("h-bedroom-3", "bedroom", [-0.7, UPPER_Y + 0.87, -1.5], "clever", ["high"], ["br-hatboxes"], "Hat-box stack"),
  hide("h-bedroom-4", "bedroom", [-0.8, UPPER_Y + 0.75, -7.5], "risky", ["high"], ["br-bed", "br-head"], "Among the pillows"),
  hide("h-spare-1", "spare", [3.35, UPPER_Y, 3.5], "obvious", ["dark", "under"], ["sp-bed"], "Under the narrow bed"),
  hide("h-spare-2", "spare", [0.8, UPPER_Y + 0.3, 5.45], "clever", ["inside"], ["sp-dollhouse"], "Inside the dollhouse"),
  hide("h-spare-3", "spare", [2.45, UPPER_Y + 0.7, 0.4], "risky", ["high"], ["sp-horse", "sp-blocks"], "Rocking horse saddle"),
  { id: "c-bedroom-night", kind: "cheese", zone: "bedroom", pos: [-2.15, UPPER_Y + 0.6, -7.65], node: "br_ns", label: "nightstand 0.6 beside the bed (tier M+)" },
];

export const UPPER_NODES: NavNode[] = [
  node("u_top", "landing", [-1.7, UPPER_Y, 0.2]),
  // M fix: waypoints around the stairwell rail and the attic stair wall (straight lines ran into them).
  node("u_n", "landing", [-2.8, UPPER_Y, 0.2]),
  node("u_c", "landing", [-3.5, UPPER_Y, 2.5]),
  node("u_s", "landing", [-3.9, UPPER_Y, 5.12]),
  node("u_afoot", "landing", [-5.4, UPPER_Y, 5.12]),
  node("u_dBA", "landing", [-5.5, UPPER_Y, 5.45]),
  node("u_dSW", "landing", [-5.3, UPPER_Y, -0.3]),
  node("u_dBR", "landing", [-3.1, UPPER_Y, -0.75]),
  node("u_dSP", "landing", [-1.25, UPPER_Y, -0.2]),
  node("u_sw", "landing", [-3, UPPER_Y, 5.5]),
  node("u_dSPs", "landing", [-1.6, UPPER_Y, 5.5]),
  node("u_chair", "landing", [-4.45, UPPER_Y + 0.45, 3.25]),
  node("br_c", "bedroom", [0.5, UPPER_Y, -4]),
  node("br_w", "bedroom", [-2.4, UPPER_Y, -5]),
  node("br_night", "bedroom", [-2.15, UPPER_Y, -6.7]),
  node("br_books", "bedroom", [-2.2, UPPER_Y + 0.3, -7.17]),
  node("br_ns", "bedroom", [-2.15, UPPER_Y + 0.6, -7.65]),
  node("br_hb", "bedroom", [-0.7, UPPER_Y, -2.8]),
  node("br_drop", "bedroom", [3.62, UPPER_Y, -7.2]),
  // M fix: beside the chimney gap, not over it (a mouse standing on the node fell through).
  node("br_gap", "bedroom", [3.62, UPPER_Y, -6.05]),
  node("br_dSP", "bedroom", [2.5, UPPER_Y, -1.25]),
  node("sp_c", "spare", [1.5, UPPER_Y, 2.5]),
  node("sp_w", "spare", [-0.4, UPPER_Y, 4.4]),
  node("sp_sw", "spare", [-0.5, UPPER_Y, 5.5]),
  node("sp_blocks", "spare", [2.2, UPPER_Y + 0.35, 0.82]),
  node("sp_doll", "spare", [1.4, UPPER_Y, 4.6]),
  ...UPPER_SPOTS.filter((s) => s.kind === "hide").map((s) => node(s.node!, s.zone, s.pos)),
];

export const UPPER_MOVES: NavMove[] = [
  // The main stair (its foot gate is the `upper` gate) and the chimney chase down (one-way).
  { from: "h_foot", to: "u_top", move: "walk", bodies: both, carrierOk: true, gate: "upper" },
  { from: "u_top", to: "h_foot", move: "walk", bodies: both, carrierOk: true, gate: "upper" },
  { from: "br_gap", to: "lr_chim", move: "drop", bodies: mouse, carrierOk: true },
  // Landing.
  ...pair("u_top", "u_dSP", "walk", both),
  ...pair("u_top", "u_dBR", "walk", both),
  ...pair("u_top", "u_n", "walk", both),
  ...pair("u_n", "u_c", "walk", both),
  ...pair("u_n", "u_dSW", "walk", both),
  ...pair("u_c", "u_s", "walk", both),
  ...pair("u_s", "u_afoot", "walk", both),
  ...pair("u_afoot", "u_dBA", "walk", both),
  ...pair("u_c", "u_sw", "walk", both),
  ...pair("u_sw", "u_dSPs", "walk", both),
  ...pair("u_dSPs", "sp_sw", "walk", both),
  ...pair("u_dBR", "br_c", "walk", both),
  ...pair("u_dSP", "sp_c", "walk", both),
  ...pair("u_c", "u_chair", "jump", mouse, "drop"),
  ...pair("u_sw", "s:h-landing-1", "walk", mouse),
  ...pair("u_chair", "s:h-landing-2", "jump", mouse, "drop"),
  ...pair("u_dSW", "s:h-landing-3", "walk", mouse),
  // Bedroom.
  ...pair("br_c", "br_w", "walk", both),
  ...pair("br_w", "br_night", "walk", both),
  ...pair("br_night", "br_books", "jump", mouse, "drop"),
  ...pair("br_books", "br_ns", "jump", mouse, "drop"),
  ...pair("br_c", "br_hb", "walk", both),
  ...pair("br_c", "br_drop", "walk", both),
  ...pair("br_c", "br_gap", "walk", both),
  ...pair("br_c", "br_dSP", "walk", both),
  ...pair("br_dSP", "sp_c", "walk", both),
  ...pair("br_night", "s:h-bedroom-1", "walk", mouse),
  ...pair("br_c", "s:h-bedroom-2", "walk", mouse),
  ...pair("br_hb", "s:h-bedroom-3", "walk", mouse),
  ...pair("br_ns", "s:h-bedroom-4", "jump", mouse, "drop"),
  // Spare room.
  ...pair("sp_sw", "sp_w", "walk", both),
  ...pair("sp_w", "sp_c", "walk", both),
  ...pair("sp_c", "s:h-spare-1", "walk", mouse),
  ...pair("sp_c", "sp_doll", "walk", both),
  ...pair("sp_doll", "s:h-spare-2", "walk", mouse),
  ...pair("sp_c", "sp_blocks", "jump", mouse, "drop"),
  ...pair("sp_blocks", "s:h-spare-3", "jump", mouse, "drop"),
];
