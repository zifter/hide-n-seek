// The Branch-Line Halt («Полустанок»), the second map (add-halt-s-tier). Tier S: the platform, the
// waiting hall (the mid), the ticket office, the station café, the café kitchen and the staff
// corridor with the parcel belt. Layout and metrics: openspec/changes/add-halt-s-tier (design
// D2-D6, layout/gen-plan.mjs). x east, z south, metres; the ground floor is y 0.
//
// Until tiers M, L and LG are built (add-halt-hazards), they open the same zones as S, as the house
// did before its upper floors: the validator compiles one map for all four and checks it once.
import type { FloorDef, InstanceDef, LampDef, LevelDef, NavMove, NavNode, OpeningDef, PropDef, SpotDef, TierDef, ZoneDef } from "./types";

const FLOORS: FloorDef[] = [{ id: "ground", y: 0, ceiling: 3 }];

const TIERS: TierDef[] = [
  { id: "S", players: [2, 5], opens: ["core"] },
  { id: "M", players: [6, 8], opens: ["core"] },
  { id: "L", players: [9, 10], opens: ["core"] },
  { id: "LG", players: [9, 10], opens: ["core"] },
];

const zone = (id: string, en: string, ru: string, rect: [number, number, number, number], neighbours: string[], mood: string): ZoneDef => ({
  id,
  floor: "ground",
  tier: "core",
  name: { en, ru },
  rect,
  bounds: [{ min: [rect[0], 0, rect[1]], max: [rect[2], 2.94, rect[3]] }],
  neighbours,
  mood,
});

// Neighbours include the zones seen through open doors (rich-house-art D4 drawn check), not only
// the zones that share a door.
const ZONES: ZoneDef[] = [
  zone("platform", "Platform", "Перрон", [3, 0, 24, 4], ["ticket", "hall", "cafe", "kitchen"], "moonlight"),
  zone("ticket", "Ticket office", "Касса", [3, 4, 9, 12], ["platform", "hall", "corridor", "cafe"], "desk-lamp"),
  zone("hall", "Waiting hall", "Зал ожидания", [9, 4, 18, 12], ["platform", "ticket", "cafe", "corridor", "kitchen"], "stove-glow"),
  zone("cafe", "Station café", "Буфет", [18, 4, 24, 11], ["platform", "hall", "kitchen", "corridor", "ticket"], "warm-lamps"),
  zone("corridor", "Staff corridor", "Служебный коридор", [7.5, 12, 18, 14.4], ["ticket", "hall", "kitchen", "cafe"], "work-light"),
  zone("kitchen", "Café kitchen", "Кухня буфета", [18, 11, 24, 18], ["cafe", "corridor", "hall", "platform"], "warm-steam"),
];

type Row = [id: string, artId: string, rect: [number, number, number, number], y: [number, number], shape: InstanceDef["shape"], extra?: Partial<InstanceDef>];

const r3 = (n: number) => Math.round(n * 1000) / 1000;
function instance(zoneId: string, [id, artId, rect, y, shape, extra]: Row): InstanceDef {
  return {
    id,
    zone: zoneId,
    artId,
    variant: "a",
    transform: { pos: [r3((rect[0] + rect[2]) / 2), r3(y[0]), r3((rect[1] + rect[3]) / 2)], yaw: 0, size: [r3(rect[2] - rect[0]), r3(y[1] - y[0]), r3(rect[3] - rect[1])] },
    solid: true,
    colliders: "auto",
    shape,
    rect,
    y,
    ...extra,
  };
}

// Platform: canopy pillars along the track edge (0.3 m from the edge wall: too narrow for a mouse),
// two benches between the doors, the luggage trolley, milk churns, a flower tub, and the crate steps
// up to the timetable shelf (the see-saw of add-halt-hazards adds a faster way).
const PLATFORM_ROWS: Row[] = [
  ["p-pillar-1", "halt/pillar", [7.38, 0.4, 7.62, 0.64], [0, 3], "block", { label: "Canopy pillar" }],
  ["p-pillar-2", "halt/pillar", [11.88, 0.4, 12.12, 0.64], [0, 3], "block", { label: "Canopy pillar" }],
  ["p-pillar-3", "halt/pillar", [16.38, 0.4, 16.62, 0.64], [0, 3], "block", { label: "Canopy pillar" }],
  ["p-pillar-4", "halt/pillar", [20.88, 0.4, 21.12, 0.64], [0, 3], "block", { label: "Canopy pillar" }],
  ["p-bench-w", "halt/bench", [9.2, 2.9, 11, 3.4], [0, 0.45], "table", { label: "Platform bench" }],
  ["p-bench-e", "halt/bench", [16, 2.9, 17.8, 3.4], [0, 0.45], "table", { label: "Platform bench" }],
  ["p-trolley", "halt/trolley", [12.75, 1, 14.25, 1.8], [0, 0.5], "block", { tags: ["landmark"], label: "Luggage trolley with cases" }],
  ["p-churns", "halt/churns", [18.6, 0.5, 19.6, 1.5], [0, 1.2], "block", { label: "Milk churns" }],
  ["p-tub", "halt/tub", [4, 0.6, 5.2, 1.4], [0, 0.5], "block", { label: "Flower tub" }],
  ["p-crates", "halt/crates", [3.4, 3.45, 4.9, 3.9], [0, 0.87], "steps", { levels: [0.29, 0.58, 0.87], ascend: "+x", tags: ["step", "perch"], label: "Crate steps" }],
  ["p-shelf", "halt/timetable-shelf", [4.9, 3.5, 6.4, 3.9], [1.15, 1.2], "hang", { label: "Timetable shelf" }],
];

// Waiting hall: the iron stove (the landmark) with its warming shelf and fender step, two bench
// rows, the newspaper stand with paper bundles as steps, lost-property shelves, a palm and an
// umbrella stand.
const HALL_ROWS: Row[] = [
  ["h-stove", "halt/stove", [13, 7.6, 14, 8.4], [0, 1], "block", { tags: ["landmark"], label: "Iron stove" }],
  // The stove's flue (owner-approved art change): a thin pipe from the stove top to the ceiling.
  ["h-flue", "halt/stove-flue", [13.425, 7.925, 13.575, 8.075], [1, 3], "block", { label: "Stove flue" }],
  ["h-stove-shelf", "halt/stove-shelf", [13, 8.4, 14, 8.9], [0, 0.58], "block", { label: "Warming shelf" }],
  ["h-fender", "halt/fender", [13, 8.9, 14, 9.4], [0, 0.29], "block", { tags: ["step"], label: "Stove fender" }],
  ["h-scuttle", "halt/scuttle", [12.3, 8.2, 12.65, 8.55], [0, 0.45], "block", { label: "Coal scuttle" }],
  ["h-bench-w", "halt/bench", [10.1, 6, 12.4, 6.45], [0, 0.45], "table", { label: "Bench row" }],
  ["h-bench-e", "halt/bench", [14.6, 9.35, 16.9, 9.8], [0, 0.45], "table", { label: "Bench row" }],
  ["h-papers", "halt/papers", [16, 4.1, 17, 4.9], [0, 0.58], "steps", { levels: [0.29, 0.58], ascend: "+x", tags: ["step", "perch"], label: "Paper bundles" }],
  ["h-news", "halt/newsstand", [17, 4.1, 17.8, 4.9], [0, 1], "block", { label: "Newspaper stand" }],
  ["h-lost", "halt/lost-shelves", [9.1, 10.4, 9.9, 11.9], [0, 0.8], "shelves", { levels: [0.3], label: "Lost-property shelves" }],
  ["h-palm", "halt/palm", [17.1, 11.1, 17.8, 11.8], [0, 1.5], "block", { label: "Potted palm" }],
  ["h-umbrella", "halt/umbrella-stand", [9.15, 4.15, 9.55, 4.55], [0, 0.6], "block", { label: "Umbrella stand" }],
];

const TICKET_ROWS: Row[] = [
  ["t-desk", "halt/clerk-desk", [7.9, 5, 8.9, 8], [0, 0.75], "table", { label: "Clerk's desk (the hatch behind it)" }],
  ["t-safe", "halt/safe", [3.2, 4.15, 4.2, 4.95], [0, 1.2], "block", { label: "Safe" }],
  ["t-bin", "halt/waste-basket", [6.5, 4.15, 7, 4.65], [0, 0.5], "block", { label: "Waste-paper basket" }],
  ["t-rack", "halt/ticket-rack", [3.1, 8.8, 3.6, 10.4], [0, 2], "shelves", { levels: [0.3, 0.8], label: "Ticket rack" }],
  ["t-tray", "halt/tray-table", [3.6, 10.7, 4.6, 11.5], [0, 0.75], "table", { label: "Tea table" }],
  ["t-chair", "halt/chair", [4.7, 10.875, 5.15, 11.325], [0, 0.45], "table", { label: "Chair" }],
];

const CAFE_ROWS: Row[] = [
  ["c-counter", "halt/cafe-counter", [20.25, 5, 23.25, 5.8], [0, 0.9], "block", { tags: ["landmark"], label: "Glass counter" }],
  ["c-step", "halt/crate", [20.3, 5.85, 20.75, 6.3], [0, 0.45], "block", { tags: ["step"], label: "Crate by the counter" }],
  ["c-table-1", "halt/cafe-table", [19, 8, 19.9, 8.9], [0, 0.75], "table", { label: "Café table" }],
  ["c-table-2", "halt/cafe-table", [21, 8.6, 21.9, 9.5], [0, 0.75], "table", { label: "Café table" }],
  ["c-coats", "halt/coat-rack", [18.15, 10.15, 18.55, 10.55], [0, 1.7], "block", { label: "Coat rack" }],
];

const KITCHEN_ROWS: Row[] = [
  ["k-range", "halt/range", [19.5, 17.2, 21, 17.9], [0, 1.1], "block", { label: "Kitchen range" }],
  ["k-sink", "halt/sink", [21.2, 11.1, 22.3, 11.7], [0.5, 1.1], "raised", { label: "Sink" }],
  ["k-larder", "halt/larder", [23.4, 13, 23.9, 15], [0, 1.9], "shelves", { levels: [0.3, 0.8], label: "Larder shelves" }],
  ["k-crate", "halt/crate", [22.8, 13.6, 23.3, 14.4], [0, 0.45], "block", { tags: ["step"], label: "Crate by the larder" }],
  ["k-sacks", "halt/flour-sacks", [18.15, 14.4, 18.85, 15.6], [0, 0.5], "block", { label: "Flour sacks" }],
];

// Staff corridor: the parcel belt (a 0.25 m step, 0.8 m/s west; physics in add-halt-s-tier D6),
// 0.8 m walkways on both sides, lockers and a boot rack.
export const BELT_ID = "r-belt";
const CORRIDOR_ROWS: Row[] = [
  [BELT_ID, "halt/belt", [10.5, 12.9, 16.5, 13.5], [0, 0.25], "block", { surface: [-0.8, 0], label: "Parcel belt" }],
  ["r-lockers", "halt/lockers", [8.8, 13.9, 10.2, 14.3], [0, 1.8], "block", { label: "Lockers" }],
  ["r-boots", "halt/boot-rack", [16.8, 13.9, 17.8, 14.3], [0, 0.4], "block", { label: "Boot rack" }],
];

const INSTANCES: InstanceDef[] = [
  ...PLATFORM_ROWS.map((r) => instance("platform", r)),
  ...HALL_ROWS.map((r) => instance("hall", r)),
  ...TICKET_ROWS.map((r) => instance("ticket", r)),
  ...CAFE_ROWS.map((r) => instance("cafe", r)),
  ...KITCHEN_ROWS.map((r) => instance("kitchen", r)),
  ...CORRIDOR_ROWS.map((r) => instance("corridor", r)),
];

const OPENINGS: OpeningDef[] = [
  { id: "d-platform-ticket", kind: "door", floor: "ground", wall: "z", at: 4, span: [7.4, 8.4] },
  { id: "d-platform-hall-w", kind: "door", floor: "ground", wall: "z", at: 4, span: [11.2, 12.2] },
  { id: "d-platform-hall-e", kind: "door", floor: "ground", wall: "z", at: 4, span: [14.8, 15.8] },
  { id: "d-platform-cafe", kind: "door", floor: "ground", wall: "z", at: 4, span: [18.6, 19.6] },
  { id: "d-ticket-hall", kind: "door", floor: "ground", wall: "x", at: 9, span: [9, 10] },
  { id: "g-ticket-hatch", kind: "mouseGap", floor: "ground", wall: "x", at: 9, span: [6.3, 6.7], note: "the ticket hatch behind the clerk's desk" },
  { id: "d-hall-cafe", kind: "door", floor: "ground", wall: "x", at: 18, span: [8.5, 9.5] },
  { id: "d-hall-corridor", kind: "door", floor: "ground", wall: "z", at: 12, span: [13, 14] },
  { id: "d-ticket-corridor", kind: "door", floor: "ground", wall: "z", at: 12, span: [7.75, 8.75] },
  { id: "d-corridor-kitchen", kind: "door", floor: "ground", wall: "x", at: 18, span: [12.5, 13.5] },
  { id: "d-cafe-kitchen", kind: "door", floor: "ground", wall: "z", at: 11, span: [19.75, 20.75] },
  { id: "g-cafe-counter", kind: "mouseGap", floor: "ground", wall: "z", at: 11, span: [22.7, 23.1], note: "under the kitchen pass" },
];

const prop = (id: string, zoneId: string, kind: PropDef["kind"], variant: string, pos: [number, number, number], yaw = 0): PropDef => ({ id, zone: zoneId, kind, artId: `prop/${kind}`, variant, pos, yaw });

// At least 4 of each kind in tier S, each 6 m or more from the seeker spawn, 0.5 m apart.
const PROPS: PropDef[] = [
  prop("platform-cactus-1", "platform", "cactus", "a", [4.3, 0.5, 0.85]),
  prop("platform-cactus-2", "platform", "cactus", "b", [4.9, 0.5, 1.15]),
  prop("platform-cactus-3", "platform", "cactus", "c", [6.15, 1.2, 3.7]),
  prop("cafe-cactus-1", "cafe", "cactus", "a", [23, 0.9, 5.4]),
  prop("kitchen-cactus-1", "kitchen", "cactus", "b", [22.1, 1.1, 11.4]),
  prop("cafe-mug-1", "cafe", "mug", "a", [19.25, 0.75, 8.25], 0.4),
  prop("cafe-mug-2", "cafe", "mug", "b", [19.75, 0.75, 8.75], 1.3),
  prop("cafe-mug-3", "cafe", "mug", "c", [21.25, 0.75, 8.85], 2.1),
  prop("cafe-mug-4", "cafe", "mug", "a", [21.7, 0.75, 9.3], 0.9),
  prop("hall-jar-1", "hall", "jar", "a", [9.5, 0.3, 10.7]),
  prop("hall-jar-2", "hall", "jar", "b", [9.5, 0.3, 11.5]),
  prop("kitchen-jar-1", "kitchen", "jar", "c", [23.65, 0.8, 13.4]),
  prop("kitchen-jar-2", "kitchen", "jar", "a", [23.65, 0.8, 14.6]),
  prop("ticket-book-1", "ticket", "book", "a", [3.35, 0.3, 9.05], 1.57),
  prop("ticket-book-2", "ticket", "book", "b", [3.35, 0.3, 10.15], 1.57),
  prop("ticket-book-3", "ticket", "book", "c", [4.3, 0.75, 10.85]),
  prop("hall-book-1", "hall", "book", "a", [9.5, 0.8, 11.2], 1.57),
  prop("corridor-slipper-1", "corridor", "slipper", "a", [17.05, 0.4, 14.1]),
  prop("corridor-slipper-2", "corridor", "slipper", "b", [17.6, 0.4, 14.1]),
  prop("cafe-slipper-1", "cafe", "slipper", "c", [19.2, 0, 10.6], 0.3),
  prop("cafe-slipper-2", "cafe", "slipper", "a", [19.2, 0, 10.05], -0.2),
];

const LAMPS: LampDef[] = [
  { id: "lamp-platform-w", zone: "platform", pos: [8, 2.6, 2], artId: "lamp/platform" },
  { id: "lamp-platform-e", zone: "platform", pos: [18, 2.6, 2], artId: "lamp/platform" },
  { id: "lamp-hall", zone: "hall", pos: [13.5, 2.6, 6.8], artId: "lamp/halt-hall" },
  { id: "lamp-ticket", zone: "ticket", pos: [6, 2.6, 7.5], artId: "lamp/ticket" },
  { id: "lamp-cafe", zone: "cafe", pos: [21, 2.6, 7.5], artId: "lamp/cafe" },
  { id: "lamp-kitchen", zone: "kitchen", pos: [21, 2.6, 14.5], artId: "lamp/kitchen" },
  { id: "lamp-corridor", zone: "corridor", pos: [13, 2.6, 13.2], artId: "lamp/corridor" },
];

type HideRow = [id: string, zone: string, pos: [number, number, number], quality: SpotDef["quality"], tags: SpotDef["tags"], cover: string[], label: string, exposure?: number];
const hide = ([id, z, pos, quality, tags, cover, label, exposure]: HideRow): SpotDef => ({
  id,
  kind: "hide",
  zone: z,
  pos,
  node: `s:${id}`,
  quality,
  tags,
  exposure: exposure ?? (quality === "obvious" ? 0.5 : quality === "clever" ? 0.3 : 0.8),
  capacity: quality === "risky" ? 1 : 2,
  cover,
  label,
});

const HIDES: HideRow[] = [
  ["h-platform-bench-w", "platform", [10.1, 0, 3.15], "obvious", ["under"], ["p-bench-w"], "Under the west bench"],
  ["h-platform-bench-e", "platform", [16.9, 0, 3.15], "obvious", ["under"], ["p-bench-e"], "Under the east bench"],
  ["h-platform-churns", "platform", [18.25, 0, 1], "clever", ["behind"], ["p-churns"], "By the milk churns"],
  ["h-platform-trolley", "platform", [13.5, 0.5, 1.4], "risky", ["high"], ["p-trolley"], "On the luggage trolley"],
  ["h-platform-tub", "platform", [4.6, 0.5, 1], "clever", ["prop-cluster"], ["p-tub"], "Flower tub (cactus disguise)"],
  ["h-platform-shelf", "platform", [5.6, 1.2, 3.7], "risky", ["high"], ["p-shelf", "p-crates"], "Timetable shelf"],
  ["h-hall-bench-w", "hall", [11.25, 0, 6.22], "obvious", ["under"], ["h-bench-w"], "Under the west bench row"],
  ["h-hall-bench-e", "hall", [15.75, 0, 9.57], "obvious", ["under"], ["h-bench-e"], "Under the east bench row"],
  ["h-hall-stove", "hall", [12.825, 0, 8.4], "clever", ["behind"], ["h-stove", "h-scuttle"], "Between the stove and the coal scuttle"],
  ["h-hall-lost", "hall", [9.5, 0.3, 11], "clever", ["prop-cluster"], ["h-lost"], "Lost-property shelf among the jars"],
  ["h-hall-news", "hall", [17.4, 1, 4.5], "risky", ["high"], ["h-news", "h-papers"], "Top of the newspaper stand"],
  ["h-hall-palm", "hall", [16.8, 0, 11.6], "clever", ["behind"], ["h-palm"], "Behind the potted palm"],
  ["h-hall-umbrella", "hall", [9.4, 0, 4.85], "obvious", ["behind"], ["h-umbrella"], "By the umbrella stand"],
  ["h-ticket-desk", "ticket", [8.4, 0, 7.3], "obvious", ["under"], ["t-desk"], "Under the clerk's desk"],
  ["h-ticket-safe", "ticket", [4.5, 0, 4.5], "clever", ["behind"], ["t-safe"], "Beside the safe"],
  ["h-ticket-rack", "ticket", [3.35, 0.3, 9.6], "clever", ["prop-cluster"], ["t-rack"], "Ticket rack (book disguise)"],
  ["h-ticket-bin", "ticket", [6.75, 0, 4.95], "obvious", ["behind"], ["t-bin"], "By the waste-paper basket"],
  ["h-cafe-table", "cafe", [19.45, 0, 8.45], "obvious", ["under"], ["c-table-1"], "Under a café table"],
  ["h-cafe-counter", "cafe", [22, 0, 4.5], "clever", ["behind"], ["c-counter"], "Behind the counter"],
  ["h-cafe-cake", "cafe", [20.8, 0.9, 5.4], "risky", ["high"], ["c-counter", "c-step"], "Cake stand on the counter"],
  ["h-cafe-coats", "cafe", [18.85, 0, 10.4], "clever", ["prop-cluster"], ["c-coats"], "Under the coats (slipper disguise)"],
  ["h-kitchen-sacks", "kitchen", [19.05, 0, 15], "clever", ["behind"], ["k-sacks"], "By the flour sacks"],
  ["h-kitchen-sink", "kitchen", [21.75, 0, 11.4], "obvious", ["under"], ["k-sink"], "Under the sink"],
  ["h-kitchen-larder", "kitchen", [23.65, 0.8, 14], "risky", ["high", "prop-cluster"], ["k-larder", "k-crate"], "Larder shelf (jar disguise)"],
  ["h-kitchen-range", "kitchen", [21.3, 0, 17.55], "clever", ["behind"], ["k-range"], "Beside the range"],
  ["h-corridor-lockers", "corridor", [10.4, 0, 14.05], "clever", ["behind"], ["r-lockers"], "Beside the lockers"],
  ["h-corridor-boots", "corridor", [16.55, 0, 14.05], "obvious", ["prop-cluster"], ["r-boots"], "By the boot rack (slipper disguise)"],
];

// Twelve distinct hider spawns in two zones (platform and café).
const HIDER_SPAWNS: [string, string, [number, number, number]][] = [
  ["hsp-platform-1", "platform", [6, 0, 2.3]],
  ["hsp-platform-2", "platform", [8.6, 0, 1.6]],
  ["hsp-platform-3", "platform", [9.6, 0, 2.3]],
  ["hsp-platform-4", "platform", [11, 0, 1.4]],
  ["hsp-platform-5", "platform", [15.5, 0, 1.4]],
  ["hsp-platform-6", "platform", [17.3, 0, 2.3]],
  ["hsp-cafe-1", "cafe", [19.3, 0, 6.9]],
  ["hsp-cafe-2", "cafe", [21, 0, 7.1]],
  ["hsp-cafe-3", "cafe", [22.8, 0, 7.9]],
  ["hsp-cafe-4", "cafe", [20.2, 0, 9.6]],
  ["hsp-cafe-5", "cafe", [21.3, 0, 10.4]],
  ["hsp-cafe-6", "cafe", [23.3, 0, 9.4]],
];

const SPOTS: SpotDef[] = [
  ...HIDES.map(hide),
  { id: "c-platform-bench", kind: "cheese", zone: "platform", pos: [16.4, 0.45, 3.15], node: "p_cheese", label: "Lunch box on the east bench" },
  { id: "c-hall-stove", kind: "cheese", zone: "hall", pos: [13.5, 0.58, 8.65], node: "h_cheese", label: "Cheese on the stove's warming shelf (fender 0.29 -> shelf 0.58)" },
  { id: "c-ticket-tray", kind: "cheese", zone: "ticket", pos: [4.1, 0.75, 11.1], node: "t_cheese", label: "Sandwich on the tea table (chair 0.45 -> table 0.75)" },
  { id: "c-cafe-counter", kind: "cheese", zone: "cafe", pos: [21.75, 0.9, 5.4], node: "c_cheese", label: "Cheese board on the counter (crate 0.45 -> counter 0.9)" },
  { id: "hole-west", kind: "hole", zone: "platform", pos: [3.3, 0, 0.6], node: "p_hole", label: "Hole under the timetable post" },
  { id: "hole-east", kind: "hole", zone: "kitchen", pos: [23.8, 0, 17.5], node: "k_hole", label: "Hole behind the range" },
  { id: "spawn-seeker", kind: "seekerSpawn", zone: "hall", pos: [13.5, 0, 4.9], yaw: Math.PI, node: "h_spawn" },
  ...HIDER_SPAWNS.map(([id, z, pos]): SpotDef => ({ id, kind: "hiderSpawn", zone: z, pos, node: `n:${id}` })),
];

const both: NavMove["bodies"] = ["mouse", "seeker"];
const mouse: NavMove["bodies"] = ["mouse"];
const node = (id: string, z: string, pos: [number, number, number]): NavNode => ({ id, zone: z, pos });

const NODES: NavNode[] = [
  // Platform: a spine at z 2.3 between the trolley (z <= 1.8) and the benches (z >= 2.9).
  node("p_hole", "platform", [3.6, 0, 0.9]),
  node("p_hw", "platform", [3.6, 0, 2.3]),
  node("p_w", "platform", [4.6, 0, 2.3]),
  node("p_dt", "platform", [7.9, 0, 2.3]),
  node("p_dt_in", "platform", [7.9, 0, 3.5]),
  node("p_bw", "platform", [10.1, 0, 2.3]),
  node("p_dh", "platform", [11.7, 0, 2.3]),
  node("p_dh_in", "platform", [11.7, 0, 3.5]),
  node("p_m", "platform", [13.5, 0, 2.3]),
  node("p_de", "platform", [15.3, 0, 2.3]),
  node("p_de_in", "platform", [15.3, 0, 3.5]),
  node("p_be", "platform", [16.9, 0, 2.3]),
  node("p_cheese", "platform", [16.4, 0.45, 3.15]),
  node("p_churn", "platform", [18.2, 0, 2.3]),
  node("p_dc", "platform", [19.1, 0, 2.3]),
  node("p_dc_in", "platform", [19.1, 0, 3.5]),
  node("p_e", "platform", [22.5, 0, 2.3]),
  node("p_tub", "platform", [4.6, 0, 1.9]),
  node("p_st1", "platform", [3.65, 0.29, 3.68]),
  node("p_st2", "platform", [4.15, 0.58, 3.68]),
  node("p_st3", "platform", [4.65, 0.87, 3.68]),
  // Hall.
  node("h_spawn", "hall", [13.5, 0, 4.9]),
  node("h_dw", "hall", [11.7, 0, 4.5]),
  node("h_de", "hall", [15.3, 0, 4.5]),
  node("h_nw", "hall", [9.7, 0, 5.3]),
  node("h_bw", "hall", [11.25, 0, 5.5]),
  node("h_c", "hall", [13.5, 0, 6.9]),
  node("h_w", "hall", [9.7, 0, 8.6]),
  node("h_dt", "hall", [9.5, 0, 9.5]),
  node("h_hatch", "hall", [9.45, 0, 6.5]),
  node("h_scuttle", "hall", [12.4, 0, 9.2]),
  node("h_fender", "hall", [13.5, 0.29, 9.15]),
  node("h_cheese", "hall", [13.5, 0.58, 8.65]),
  node("h_s", "hall", [13.5, 0, 10.4]),
  node("h_be", "hall", [15.75, 0, 10.4]),
  node("h_e", "hall", [16.4, 0, 7.4]),
  node("h_dc", "hall", [17.5, 0, 9]),
  node("h_dr", "hall", [13.5, 0, 11.5]),
  node("h_ne", "hall", [16.1, 0, 5.4]),
  node("h_pap1", "hall", [16.25, 0.29, 4.5]),
  node("h_pap2", "hall", [16.75, 0.58, 4.5]),
  node("h_lost", "hall", [10.4, 0, 11]),
  node("h_palm", "hall", [16.3, 0, 11.2]),
  // Ticket office.
  node("t_dp", "ticket", [7.9, 0, 4.5]),
  node("t_c", "ticket", [6.2, 0, 7]),
  node("t_dh", "ticket", [8.5, 0, 9.5]),
  node("t_hatch", "ticket", [8.6, 0, 6.5]),
  node("t_s", "ticket", [6.2, 0, 10]),
  node("t_dr", "ticket", [8.25, 0, 11.5]),
  node("t_rack", "ticket", [4.1, 0, 9.6]),
  node("t_chair_f", "ticket", [5.6, 0, 11.1]),
  node("t_chair", "ticket", [4.925, 0.45, 11.1]),
  node("t_cheese", "ticket", [4.1, 0.75, 11.1]),
  node("t_tray_n", "ticket", [4.1, 0, 10.3]),
  // Café.
  node("c_dp", "cafe", [19.1, 0, 4.5]),
  node("c_back", "cafe", [21.2, 0, 4.5]),
  node("c_c", "cafe", [20.5, 0, 7.1]),
  node("c_dh", "cafe", [18.5, 0, 9]),
  node("c_dk", "cafe", [20.25, 0, 10.5]),
  node("c_ne", "cafe", [23, 0, 7.1]),
  node("c_gap", "cafe", [22.9, 0, 10.5]),
  node("c_stepf", "cafe", [20.525, 0, 6.8]),
  node("c_step", "cafe", [20.525, 0.45, 6.075]),
  node("c_cheese", "cafe", [21.75, 0.9, 5.4]),
  node("c_top_w", "cafe", [20.8, 0.9, 5.4]),
  // Kitchen.
  node("k_dc", "kitchen", [20.25, 0, 11.5]),
  node("k_gap", "kitchen", [22.9, 0, 11.5]),
  node("k_dr", "kitchen", [18.5, 0, 13]),
  node("k_c", "kitchen", [21, 0, 14.5]),
  node("k_s", "kitchen", [21.5, 0, 16.4]),
  node("k_hole", "kitchen", [23.4, 0, 17.3]),
  node("k_cratef", "kitchen", [22.4, 0, 14]),
  node("k_crate", "kitchen", [23.05, 0.45, 14]),
  // Corridor: north walkway z 12.5, south walkway z 13.9, the belt top at 0.25.
  node("r_dt", "corridor", [8.25, 0, 12.5]),
  node("r_w", "corridor", [8.6, 0, 13.2]),
  node("r_nw", "corridor", [10.2, 0, 12.5]),
  node("r_dh", "corridor", [13.5, 0, 12.5]),
  node("r_ne", "corridor", [17, 0, 12.5]),
  node("r_dk", "corridor", [17.5, 0, 13]),
  node("r_sw", "corridor", [11, 0, 13.9]),
  node("r_se", "corridor", [16, 0, 13.9]),
  node("b_w", "corridor", [10.8, 0.25, 13.2]),
  node("b_m", "corridor", [13.5, 0.25, 13.2]),
  node("b_e", "corridor", [16.2, 0.25, 13.2]),
  // Spot nodes.
  ...HIDES.map(([id, z, pos]) => node(`s:${id}`, z, pos)),
  ...HIDER_SPAWNS.map(([id, z, pos]) => node(`n:${id}`, z, pos)),
];

/** Two directed moves. */
const pair = (a: string, b: string, move: NavMove["move"], bodies: NavMove["bodies"], back: NavMove["move"] = move): NavMove[] => [
  { from: a, to: b, move, bodies, carrierOk: move !== "jump" && bodies.includes("mouse") },
  { from: b, to: a, move: back, bodies, carrierOk: back !== "jump" && bodies.includes("mouse") },
];

const MOVES: NavMove[] = [
  // Platform spine and doors.
  ...pair("p_w", "p_dt", "walk", both),
  ...pair("p_dt", "p_bw", "walk", both),
  ...pair("p_bw", "p_dh", "walk", both),
  ...pair("p_dh", "p_m", "walk", both),
  ...pair("p_m", "p_de", "walk", both),
  ...pair("p_de", "p_be", "walk", both),
  ...pair("p_be", "p_churn", "walk", both),
  ...pair("p_churn", "p_dc", "walk", both),
  ...pair("p_dc", "p_e", "walk", both),
  ...pair("p_w", "p_hw", "walk", both),
  ...pair("p_hw", "p_hole", "walk", both),
  ...pair("p_w", "p_tub", "walk", both),
  ...pair("p_dt", "p_dt_in", "walk", both),
  ...pair("p_dh", "p_dh_in", "walk", both),
  ...pair("p_de", "p_de_in", "walk", both),
  ...pair("p_dc", "p_dc_in", "walk", both),
  ...pair("p_dt_in", "t_dp", "walk", both),
  ...pair("p_dh_in", "h_dw", "walk", both),
  ...pair("p_de_in", "h_de", "walk", both),
  ...pair("p_dc_in", "c_dp", "walk", both),
  // Platform spots.
  ...pair("p_bw", "s:h-platform-bench-w", "walk", mouse),
  ...pair("p_be", "s:h-platform-bench-e", "walk", mouse),
  ...pair("p_churn", "s:h-platform-churns", "walk", both),
  ...pair("p_m", "s:h-platform-trolley", "jump", mouse, "drop"),
  ...pair("p_tub", "s:h-platform-tub", "jump", mouse, "drop"),
  ...pair("p_be", "p_cheese", "jump", mouse, "drop"),
  ...pair("p_hw", "p_st1", "walk", mouse),
  ...pair("p_st1", "p_st2", "walk", mouse),
  ...pair("p_st2", "p_st3", "walk", mouse),
  ...pair("p_st3", "s:h-platform-shelf", "jump", mouse, "drop"),
  // Hall.
  ...pair("h_dw", "h_spawn", "walk", both),
  ...pair("h_de", "h_spawn", "walk", both),
  ...pair("h_dw", "h_nw", "walk", both),
  ...pair("h_nw", "h_bw", "walk", both),
  ...pair("h_spawn", "h_c", "walk", both),
  ...pair("h_nw", "h_w", "walk", both),
  ...pair("h_w", "h_dt", "walk", both),
  ...pair("h_w", "h_c", "walk", both),
  ...pair("h_w", "h_scuttle", "walk", both),
  ...pair("h_scuttle", "h_s", "walk", both),
  ...pair("h_s", "h_fender", "walk", mouse),
  ...pair("h_fender", "h_cheese", "jump", mouse, "drop"),
  ...pair("h_s", "h_dr", "walk", both),
  ...pair("h_s", "h_be", "walk", both),
  ...pair("h_c", "h_e", "walk", both),
  ...pair("h_e", "h_dc", "walk", both),
  ...pair("h_e", "h_ne", "walk", both),
  ...pair("h_de", "h_ne", "walk", both),
  ...pair("h_be", "h_palm", "walk", both),
  ...pair("h_dc", "h_palm", "walk", both),
  ...pair("h_w", "h_lost", "walk", both),
  ...pair("h_ne", "h_pap1", "walk", mouse),
  ...pair("h_pap1", "h_pap2", "walk", mouse),
  ...pair("h_pap2", "s:h-hall-news", "jump", mouse, "drop"),
  ...pair("h_bw", "s:h-hall-bench-w", "walk", mouse),
  ...pair("h_be", "s:h-hall-bench-e", "walk", mouse),
  ...pair("h_scuttle", "s:h-hall-stove", "walk", mouse),
  ...pair("h_lost", "s:h-hall-lost", "jump", mouse, "drop"),
  ...pair("h_palm", "s:h-hall-palm", "walk", both),
  ...pair("h_nw", "s:h-hall-umbrella", "walk", both),
  ...pair("h_nw", "h_hatch", "walk", both),
  // Ticket office.
  ...pair("t_dp", "t_c", "walk", both),
  ...pair("t_c", "t_dh", "walk", both),
  ...pair("t_dh", "h_dt", "walk", both),
  ...pair("t_c", "t_hatch", "walk", mouse),
  ...pair("t_hatch", "h_hatch", "walk", mouse),
  ...pair("t_c", "t_s", "walk", both),
  ...pair("t_s", "t_dr", "walk", both),
  ...pair("t_dh", "t_dr", "walk", both),
  ...pair("t_s", "t_rack", "walk", both),
  ...pair("t_rack", "s:h-ticket-rack", "jump", mouse, "drop"),
  ...pair("t_rack", "t_tray_n", "walk", both),
  ...pair("t_s", "t_chair_f", "walk", both),
  ...pair("t_chair_f", "t_chair", "jump", mouse, "drop"),
  ...pair("t_chair", "t_cheese", "jump", mouse, "drop"),
  { from: "t_cheese", to: "t_tray_n", move: "drop", bodies: mouse, carrierOk: true },
  ...pair("t_c", "s:h-ticket-desk", "walk", mouse),
  ...pair("t_c", "s:h-ticket-safe", "walk", mouse),
  ...pair("t_c", "s:h-ticket-bin", "walk", mouse),
  // Café.
  ...pair("c_dp", "c_back", "walk", both),
  ...pair("c_dp", "c_c", "walk", both),
  ...pair("c_c", "c_dh", "walk", both),
  ...pair("c_dh", "h_dc", "walk", both),
  ...pair("c_c", "c_dk", "walk", both),
  ...pair("c_c", "c_ne", "walk", both),
  ...pair("c_ne", "c_gap", "walk", both),
  ...pair("c_c", "c_stepf", "walk", both),
  ...pair("c_stepf", "c_step", "jump", mouse, "drop"),
  ...pair("c_step", "c_top_w", "jump", mouse, "drop"),
  ...pair("c_top_w", "c_cheese", "walk", mouse),
  { from: "c_cheese", to: "c_ne", move: "drop", bodies: mouse, carrierOk: true },
  ...pair("c_back", "s:h-cafe-counter", "walk", both),
  ...pair("c_top_w", "s:h-cafe-cake", "walk", mouse),
  ...pair("c_c", "s:h-cafe-table", "walk", mouse),
  ...pair("c_dh", "s:h-cafe-coats", "walk", both),
  // Kitchen.
  ...pair("c_dk", "k_dc", "walk", both),
  ...pair("c_gap", "k_gap", "walk", mouse),
  ...pair("k_dc", "k_c", "walk", both),
  ...pair("k_gap", "k_c", "walk", both),
  ...pair("k_dr", "k_c", "walk", both),
  ...pair("k_c", "k_s", "walk", both),
  ...pair("k_s", "k_hole", "walk", both),
  ...pair("k_c", "k_cratef", "walk", both),
  ...pair("k_cratef", "k_crate", "jump", mouse, "drop"),
  ...pair("k_crate", "s:h-kitchen-larder", "jump", mouse, "drop"),
  ...pair("k_dc", "s:h-kitchen-sink", "walk", mouse),
  ...pair("k_c", "s:h-kitchen-sacks", "walk", mouse),
  ...pair("k_s", "s:h-kitchen-range", "walk", both),
  // Corridor and belt.
  ...pair("t_dr", "r_dt", "walk", both),
  ...pair("h_dr", "r_dh", "walk", both),
  ...pair("k_dr", "r_dk", "walk", both),
  ...pair("r_dt", "r_w", "walk", both),
  ...pair("r_dt", "r_nw", "walk", both),
  ...pair("r_nw", "r_dh", "walk", both),
  ...pair("r_dh", "r_ne", "walk", both),
  ...pair("r_ne", "r_dk", "walk", both),
  ...pair("r_w", "r_sw", "walk", both),
  ...pair("r_sw", "r_se", "walk", both),
  ...pair("r_se", "r_dk", "walk", both),
  ...pair("r_ne", "b_e", "walk", both),
  ...pair("b_e", "b_m", "walk", both),
  ...pair("b_m", "b_w", "walk", both),
  ...pair("b_w", "r_nw", "walk", both),
  ...pair("r_sw", "s:h-corridor-lockers", "walk", mouse),
  ...pair("r_se", "s:h-corridor-boots", "walk", both),
  // Hider spawns.
  ...pair("p_w", "n:hsp-platform-1", "walk", both),
  ...pair("p_dt", "n:hsp-platform-2", "walk", both),
  ...pair("p_bw", "n:hsp-platform-3", "walk", both),
  ...pair("p_dh", "n:hsp-platform-4", "walk", both),
  ...pair("p_de", "n:hsp-platform-5", "walk", both),
  ...pair("p_be", "n:hsp-platform-6", "walk", both),
  ...pair("c_c", "n:hsp-cafe-1", "walk", both),
  ...pair("c_c", "n:hsp-cafe-2", "walk", both),
  ...pair("c_ne", "n:hsp-cafe-3", "walk", both),
  ...pair("c_dk", "n:hsp-cafe-4", "walk", both),
  ...pair("c_dk", "n:hsp-cafe-5", "walk", both),
  ...pair("c_ne", "n:hsp-cafe-6", "walk", both),
];

export const HALT: LevelDef = {
  id: "halt",
  version: 1,
  formatVersion: 1,
  floors: FLOORS,
  tiers: TIERS,
  zones: ZONES,
  instances: INSTANCES,
  openings: OPENINGS,
  stairs: [],
  props: PROPS,
  lamps: LAMPS,
  spots: SPOTS,
  nav: { nodes: NODES, moves: MOVES },
};
