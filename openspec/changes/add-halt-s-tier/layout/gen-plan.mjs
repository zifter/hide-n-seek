// Planning sketches and metrics for the Branch-Line Halt (plan only; no game code).
//
//   node openspec/changes/add-halt-s-tier/layout/gen-plan.mjs [--png <dir>]
//
// Writes the known SVGs into ../maps/ and ./metrics.md. It never touches other files. With --png
// it also renders those SVGs to PNG in <dir> through Playwright (Chromium), for the media folder.
// It exits non-zero when a geometry assertion, a seeker-spare target or a carry rule fails.
//
// The model is a sketch, not the level format. Zones are rectangles in metres (x east, z south).
// Doors and gaps are points on the shared wall of two zones. Every other passage (stairs, lifts,
// drops, chutes, the trapdoor, see-saws) has an explicit endpoint in each zone and its own length
// or ride time. A route is a shortest path over passage points and spot points: straight legs
// inside one zone, times a 1.15 detour factor for furniture.
//
// Phases: each mechanism names the OpenSpec change that builds it.
//   2 add-halt-s-tier (the belt), 3 add-mechanism-lift (ground-upper), 4 add-halt-hazards,
//   5 explore-lg-motion (experimental; the yard is also measured without it).
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mapsDir = join(here, "..", "maps");
mkdirSync(mapsDir, { recursive: true });

const TIERS = ["S", "M", "L", "LG"];
// X = opened in both 9-10 player rounds (L and LG).
const OPENS = { S: ["S"], M: ["S", "M"], L: ["S", "M", "L", "X"], LG: ["S", "M", "LG", "X"] };
const SEEK = { S: 120, M: 150, L: 200, LG: 200 };
const PLAYERS = { S: "2-5", M: "6-8", L: "9-10", LG: "9-10" };
const SPARE_TARGET = 0.25;
const WORLD = { x0: 0, x1: 27, z0: -3 };

// ---- Zones ---------------------------------------------------------------------------------------
// floor: cellar (y -3.0), track (y -0.9), ground (y 0), upper (y 3.6).
const zones = [
  { id: "plat", name: "Platform", floor: "ground", gate: "S", rect: [3, 0, 24, 4], lane: "north" },
  { id: "plat-w", name: "W end", floor: "ground", gate: "M", rect: [0, 0, 3, 4], lane: "north" },
  { id: "plat-e", name: "E end", floor: "ground", gate: "M", rect: [24, 0, 27, 4], lane: "north" },
  { id: "track", name: "Track bed (sunken 0.9 m)", floor: "track", gate: "M", rect: [0, -3, 27, 0], lane: "flank" },
  { id: "ticket", name: "Ticket office", floor: "ground", gate: "S", rect: [3, 4, 9, 12], lane: "west" },
  { id: "hall", name: "Waiting hall", floor: "ground", gate: "S", rect: [9, 4, 18, 12], lane: "mid" },
  { id: "cafe", name: "Station café", floor: "ground", gate: "S", rect: [18, 4, 24, 11], lane: "east" },
  { id: "corr", name: "Staff corridor (belt)", floor: "ground", gate: "S", rect: [7.5, 12, 18, 14.4], lane: "south" },
  { id: "kitchen", name: "Café kitchen", floor: "ground", gate: "S", rect: [18, 11, 24, 18], lane: "south" },
  { id: "luggage", name: "Luggage room", floor: "ground", gate: "M", rect: [3, 12, 7.5, 18], lane: "south" },
  { id: "post", name: "Parcels room", floor: "ground", gate: "M", rect: [7.5, 14.4, 18, 18], lane: "south" },
  { id: "coal", name: "Coal store", floor: "cellar", gate: "LG", rect: [3, 12, 7.5, 18], lane: "cellar" },
  { id: "sit", name: "Parlour", floor: "upper", gate: "L", rect: [3, 4, 9, 12], lane: "upper" },
  { id: "bed", name: "Bedroom", floor: "upper", gate: "L", rect: [3, 12, 9, 18], lane: "upper" },
  { id: "gallery", name: "Clock gallery", floor: "upper", gate: "L", rect: [9, 4, 18, 6.5], lane: "upper" },
  { id: "flatk", name: "Flat kitchen", floor: "upper", gate: "L", rect: [18, 4, 24, 11], lane: "upper" },
  { id: "yard", name: "Goods yard", floor: "ground", gate: "LG", rect: [0, 18, 19.5, 28], lane: "yard" },
  { id: "shed", name: "Goods shed", floor: "ground", gate: "LG", rect: [19.5, 18, 27, 28], lane: "yard" },
];
const Z = Object.fromEntries(zones.map((z) => [z.id, z]));

// ---- Passages ------------------------------------------------------------------------------------
// Wall passages: { id, a, b, at: [x, z], kind: "door" | "gap" | "open" }. door = both bodies, a
// choke point; gap = mouse only; open = no wall (platform segments).
// Linked passages: { id, a, b, from: [x, z], to: [x, z], kind, ... }:
//   stair (both ways, both bodies, walk: metres), ramp (both ways, both bodies, walk),
//   drop (one way a -> b, both bodies), chute (one way, mouse and carrier),
//   trapdoor (one way, only while open: never a route), seesaw (both ways, both bodies, seconds),
//   lift / dumbwaiter (both ways, ride: seconds of average wait plus travel; dumbwaiter mouse only),
//   turntable (both ways, both bodies, ride).
// phase: the change that builds it (wall passages are part of the blockout of their tier).
const passages = [
  // S
  { id: "d-plat-ticket", a: "plat", b: "ticket", at: [7.9, 4], kind: "door" },
  { id: "d-plat-hall-w", a: "plat", b: "hall", at: [10.9, 4], kind: "door" },
  { id: "d-plat-hall-e", a: "plat", b: "hall", at: [16.1, 4], kind: "door" },
  { id: "d-plat-cafe", a: "plat", b: "cafe", at: [19.1, 4], kind: "door" },
  { id: "d-ticket-hall", a: "ticket", b: "hall", at: [9, 9.5], kind: "door" },
  { id: "g-ticket-hatch", a: "ticket", b: "hall", at: [9, 6.5], kind: "gap" },
  { id: "d-hall-cafe", a: "hall", b: "cafe", at: [18, 9], kind: "door" },
  { id: "d-hall-corr", a: "hall", b: "corr", at: [13.5, 12], kind: "door" },
  { id: "d-ticket-corr", a: "ticket", b: "corr", at: [8.25, 12], kind: "door" },
  { id: "d-corr-kitchen", a: "corr", b: "kitchen", at: [18, 13], kind: "door" },
  { id: "d-cafe-kitchen", a: "cafe", b: "kitchen", at: [20.25, 11], kind: "door" },
  { id: "g-cafe-counter", a: "cafe", b: "kitchen", at: [22.9, 11], kind: "gap" },
  { id: "x-seesaw-plat", a: "plat", b: "plat", from: [4.4, 3.15], to: [6.9, 3.6], kind: "seesaw", secs: 3, phase: 4, high: true },
  // M
  { id: "o-plat-w", a: "plat", b: "plat-w", at: [3, 2], kind: "open" },
  { id: "o-plat-e", a: "plat", b: "plat-e", at: [24, 2], kind: "open" },
  { id: "r-track-w", a: "plat-w", b: "track", from: [0.75, 0.8], to: [0.75, -1.2], kind: "ramp", walk: 2.2 },
  { id: "r-track-e", a: "plat-e", b: "track", from: [26.25, 0.8], to: [26.25, -1.2], kind: "ramp", walk: 2.2 },
  { id: "x-drop-w", a: "plat", b: "track", from: [6.75, 0.2], to: [6.75, -0.6], kind: "drop" },
  { id: "x-drop-e", a: "plat", b: "track", from: [20.25, 0.2], to: [20.25, -0.6], kind: "drop" },
  { id: "x-seesaw-track", a: "track", b: "plat", from: [12.25, -2.4], to: [12.25, 0.3], kind: "seesaw", secs: 3, phase: 4 },
  { id: "d-ticket-luggage", a: "ticket", b: "luggage", at: [5.25, 12], kind: "door" },
  { id: "d-corr-luggage", a: "corr", b: "luggage", at: [7.5, 13], kind: "door" },
  { id: "d-corr-post", a: "corr", b: "post", at: [11.25, 14.4], kind: "door" },
  { id: "d-luggage-post", a: "luggage", b: "post", at: [7.5, 16.5], kind: "door" },
  { id: "d-post-kitchen", a: "post", b: "kitchen", at: [18, 16], kind: "door" },
  { id: "m-lift-gc", a: "luggage", b: "coal", from: [6.7, 12.9], to: [6.7, 12.9], kind: "lift", ride: 8.5, phase: 4 },
  { id: "m-trap", a: "luggage", b: "coal", from: [4, 16.8], to: [4, 16.8], kind: "trapdoor", phase: 4 },
  { id: "s-coal-yard", a: "coal", b: "yard", from: [6.5, 15], to: [6.5, 19.5], kind: "stair", walk: 6 },
  { id: "s-coal-luggage", a: "coal", b: "luggage", from: [7.1, 17.5], to: [7.1, 14.2], kind: "stair", walk: 6 },
  // L
  { id: "s-flat", a: "ticket", b: "sit", from: [3.6, 10.6], to: [3.6, 5.6], kind: "stair", walk: 6 },
  { id: "d-sit-bed", a: "sit", b: "bed", at: [6, 12], kind: "door" },
  { id: "d-sit-gallery", a: "sit", b: "gallery", at: [9, 5.25], kind: "door" },
  { id: "d-gallery-flatk", a: "gallery", b: "flatk", at: [18, 5.25], kind: "door" },
  { id: "m-lift-gu", a: "luggage", b: "bed", from: [6.7, 12.9], to: [6.7, 12.9], kind: "lift", ride: 8.5, phase: 3 },
  { id: "m-dumb-gu", a: "cafe", b: "flatk", from: [23.5, 10.5], to: [23.5, 10.5], kind: "dumbwaiter", ride: 7.5, phase: 4 },
  { id: "m-chute", a: "sit", b: "ticket", from: [8.4, 9.5], to: [8.4, 11.1], kind: "chute", phase: 4 },
  { id: "x-gallery-drop", a: "gallery", b: "hall", from: [17, 6.3], to: [17, 7], kind: "drop" },
  // LG
  { id: "d-luggage-yard", a: "luggage", b: "yard", at: [5.25, 18], kind: "door" },
  { id: "d-post-yard", a: "post", b: "yard", at: [13.5, 18], kind: "door" },
  { id: "g-kitchen-shed", a: "kitchen", b: "shed", at: [23.25, 18], kind: "gap" },
  { id: "d-yard-shed", a: "yard", b: "shed", at: [19.5, 25], kind: "door" },
];

// ---- Mechanisms (sketch markers, swept areas and phases) ----------------------------------------
// rect: the area the moving part sweeps in plan; floor: where the marker is drawn.
const mechanisms = [
  { id: "belt", kind: "conveyor", phase: 2, gate: "S", floor: "ground", rect: [10.5, 12.9, 16.5, 13.5], label: "Parcel belt: 6 x 0.6 m, 0.8 m/s west, top 0.25 m" },
  { id: "lift", kind: "lift", phase: 3, gate: "X", floor: "ground", rect: [6, 12.2, 7.4, 13.6], label: "Luggage lift: ground-upper in L (phase 3), ground-cellar in LG (phase 4)" },
  { id: "seesaw-plat", kind: "seesaw", phase: 4, gate: "S", floor: "ground", rect: [4.2, 2.9, 6.6, 3.4], label: "Platform see-saw to the timetable shelf" },
  { id: "seesaw-track", kind: "seesaw", phase: 4, gate: "M", floor: "track", rect: [12, -2.6, 12.5, -0.2], label: "Track see-saw to the platform lip" },
  { id: "trapdoor", kind: "trapdoor", phase: 4, gate: "LG", floor: "ground", rect: [3.4, 16.2, 4.6, 17.4], label: "Trapdoor over the coal heap" },
  { id: "dumbwaiter", kind: "dumbwaiter", phase: 4, gate: "L", floor: "ground", rect: [23.2, 10.2, 23.8, 10.8], label: "Dumbwaiter: café to the flat kitchen (L)" },
  { id: "chute", kind: "chute", phase: 4, gate: "L", floor: "upper", rect: [8.1, 9.3, 8.7, 11.2], label: "Mail chute: parlour to the ticket office" },
  { id: "turntable", kind: "turntable", phase: 5, gate: "LG", floor: "ground", rect: [8.3, 20.3, 13.7, 25.7], label: "Turntable (experimental): 5.4 m pit, 4.8 x 1.2 m deck" },
  { id: "hoist", kind: "hoist", phase: 5, gate: "LG", floor: "ground", rect: [23.5, 20, 25.5, 22], label: "Crate hoist (experimental)" },
];
const LEVERS = [{ id: "lever-trap", zone: "luggage", at: [5.6, 17.6] }];
const BELT = { rect: [10.5, 12.9, 16.5, 13.5], speed: 0.8, dir: -1 }; // westward
// compile.ts builds every zone wall 0.1 m into the zone (WALL_HALF); the cat is 0.25 m in radius.
const WALL_IN = 0.1;
const CAT_R = 0.25;
const WALKWAY_MARGIN = 0.15; // steering margin left after the cat body on each walkway

// ---- Spots ---------------------------------------------------------------------------------------
// [id, zone, x, z, kind, quality, note, extra]. extra: seconds the seeker needs on top of walking
// to check the spot (a perch climb, a see-saw tip, a wait for the turntable).
const RISKY_CLIMB = 1;
const spots = [
  ["spawn-seeker", "hall", 13.5, 4.9, "spawn", null, "Seeker spawn inside the platform doors"],
  // Hider spawns: two spawn zones (platform and café), twelve distinct points (game-map: at least
  // ten, a distinct point per hider up to nine hiders).
  ["hsp-plat-1", "plat", 5.5, 1.2, "hspawn"],
  ["hsp-plat-2", "plat", 7.5, 1.4, "hspawn"],
  ["hsp-plat-3", "plat", 9.5, 2.2, "hspawn"],
  ["hsp-plat-4", "plat", 11.5, 1.4, "hspawn"],
  ["hsp-plat-5", "plat", 15.5, 1.4, "hspawn"],
  ["hsp-plat-6", "plat", 17.5, 2.2, "hspawn"],
  ["hsp-cafe-1", "cafe", 19.5, 6.6, "hspawn"],
  ["hsp-cafe-2", "cafe", 21, 7.4, "hspawn"],
  ["hsp-cafe-3", "cafe", 22.5, 8.2, "hspawn"],
  ["hsp-cafe-4", "cafe", 19.5, 9.6, "hspawn"],
  ["hsp-cafe-5", "cafe", 21, 10.2, "hspawn"],
  ["hsp-cafe-6", "cafe", 23.4, 7.6, "hspawn"],
  // S: platform
  ["h-plat-bench-w", "plat", 10.5, 3.1, "hide", "obvious", "Under the west bench"],
  ["h-plat-bench-e", "plat", 16.5, 3.1, "hide", "obvious", "Under the east bench"],
  ["h-plat-churns", "plat", 19.1, 1, "hide", "clever", "Among the milk churns"],
  ["h-plat-trolley", "plat", 13.5, 1.4, "hide", "risky", "On the luggage trolley"],
  ["h-plat-tub", "plat", 4.5, 1, "hide", "clever", "Flower tub (cactus disguise)"],
  ["c-plat-bench", "plat", 12.75, 3, "cheese", null, "Lunch box on the bench"],
  ["hole-west", "plat", 3.3, 0.6, "hole", null, "Hole under the timetable post"],
  // S: hall
  ["h-hall-bench-w", "hall", 11.25, 6.6, "hide", "obvious", "Under the west bench row"],
  ["h-hall-bench-e", "hall", 15.75, 9.8, "hide", "obvious", "Under the east bench row"],
  ["h-hall-stove", "hall", 13.5, 8.9, "hide", "clever", "Behind the stove fender"],
  ["h-hall-lost", "hall", 9.45, 11, "hide", "clever", "Lost-property shelf among the jars"],
  ["h-hall-news", "hall", 17.4, 5, "hide", "risky", "Top of the newspaper stand"],
  ["h-hall-palm", "hall", 17.25, 11, "hide", "clever", "Potted palm by the café door"],
  ["h-hall-umbrella", "hall", 9.75, 4.8, "hide", "obvious", "Umbrella stand"],
  ["c-hall-stove", "hall", 13.5, 7.2, "cheese", null, "Cheese warming on the stove shelf"],
  // S: ticket office
  ["h-ticket-desk", "ticket", 8.25, 6.5, "hide", "obvious", "Under the clerk's desk"],
  ["h-ticket-safe", "ticket", 4.65, 5.2, "hide", "clever", "Behind the safe"],
  ["h-ticket-rack", "ticket", 5.25, 9.5, "hide", "clever", "Ticket rack shelf (book disguise)"],
  ["h-ticket-bin", "ticket", 6.75, 5, "hide", "obvious", "Behind the waste-paper basket"],
  ["c-ticket-desk", "ticket", 4.9, 7.5, "cheese", null, "Cheese sandwich on the clerk's tray"],
  // S: café
  ["h-cafe-table", "cafe", 19.5, 8.5, "hide", "obvious", "Under a café table"],
  ["h-cafe-counter", "cafe", 22.5, 6.8, "hide", "clever", "Behind the counter"],
  ["h-cafe-cake", "cafe", 21, 5.4, "hide", "risky", "Cake stand on the counter"],
  ["h-cafe-coats", "cafe", 18.75, 10.5, "hide", "clever", "Coat rack (slipper disguise)"],
  ["c-cafe-counter", "cafe", 21.75, 6, "cheese", null, "Cheese board under the glass"],
  // S: kitchen
  ["h-kit-sacks", "kitchen", 18.75, 15, "hide", "clever", "Among the flour sacks"],
  ["h-kit-sink", "kitchen", 21.75, 12, "hide", "obvious", "Under the sink"],
  ["h-kit-larder", "kitchen", 23.6, 14, "hide", "risky", "Larder top shelf (jar disguise)"],
  ["h-kit-range", "kitchen", 20.25, 17, "hide", "clever", "Beside the range"],
  ["hole-east", "kitchen", 23.8, 17.5, "hole", null, "Hole behind the range"],
  // S: corridor
  ["h-corr-lockers", "corr", 9.5, 14.1, "hide", "clever", "Behind the lockers"],
  ["h-corr-boots", "corr", 17.2, 14.1, "hide", "obvious", "Boot rack (slipper disguise)"],
  // Phase 4 in S: the see-saw shelf.
  ["h-plat-shelf", "plat", 7.2, 3.8, "hide", "risky", "Timetable shelf (crate steps; the see-saw from phase 4)", 2],
  // M
  ["h-platw-fence", "plat-w", 0.75, 3.5, "hide", "obvious", "Behind the fence planter"],
  ["h-track-under", "track", 9, -0.4, "hide", "clever", "Under the platform lip"],
  ["h-track-buffer", "track", 26.25, -2, "hide", "clever", "Behind the buffer stop"],
  ["hole-track", "track", 0.4, -2.5, "hole", null, "Drain hole at the west end"],
  ["h-lug-trunks", "luggage", 6.2, 17.3, "hide", "risky", "On the trunk stack"],
  ["h-lug-cage", "luggage", 6.5, 15.5, "hide", "obvious", "Under the luggage cage"],
  ["h-lug-cases", "luggage", 3.6, 12.6, "hide", "clever", "Among the suitcases (book disguise)"],
  ["c-lug-hamper", "luggage", 3.6, 14.4, "cheese", null, "Picnic hamper on the trunks"],
  ["h-post-sacks", "post", 12, 17, "hide", "clever", "Among the mail sacks"],
  ["h-post-holes", "post", 17.6, 15, "hide", "risky", "Sorting pigeonholes"],
  ["h-post-table", "post", 14.25, 16, "hide", "obvious", "Under the sorting table"],
  ["c-post-parcel", "post", 13.8, 15, "cheese", null, "Cheese parcel on the scale"],
  ["h-coal-heap", "coal", 4.6, 16.6, "hide", "obvious", "In the coal heap's shadow"],
  ["h-coal-scuttle", "coal", 7, 17.4, "hide", "clever", "Coal scuttles"],
  ["hole-cellar", "coal", 3.3, 17.6, "hole", null, "Hole in the coal-store wall"],
  // X
  // L
  ["h-sit-armchair", "sit", 6, 8, "hide", "obvious", "Under the armchair"],
  ["h-bed-under", "bed", 5, 15, "hide", "obvious", "Under the bed"],
  ["h-bed-wardrobe", "bed", 3.75, 17.2, "hide", "risky", "Wardrobe top"],
  ["h-bed-slippers", "bed", 7.8, 16.8, "hide", "clever", "Slipper rack (slipper disguise)"],
  ["h-flatk-dresser", "flatk", 19.5, 6, "hide", "clever", "Kitchen dresser (jar disguise)"],
  ["h-gal-clock", "gallery", 13.5, 4.5, "hide", "clever", "Inside the clock case"],
  ["h-gal-planter", "gallery", 15, 6.2, "hide", "risky", "Rail planter (cactus disguise)"],
  ["c-flatk-dresser", "flatk", 18.75, 5, "cheese", null, "Cheese on the dresser"],
  ["c-gal-clock", "gallery", 15.4, 5, "cheese", null, "Cheese by the clock works"],
  ["hole-upper", "sit", 3.3, 4.4, "hole", null, "Skirting hole in the parlour"],
  // LG
  ["h-yard-wagon", "yard", 6, 23, "hide", "clever", "Under the wagon"],
  ["h-yard-coal", "yard", 17.25, 26.3, "hide", "obvious", "Behind the coal heap"],
  ["h-yard-crates", "yard", 17.25, 20, "hide", "risky", "Top of the crate stack"],
  ["h-yard-table", "yard", 11, 23, "hide", "risky", "On the turntable bridge (or the fixed bridge)", 6],
  ["h-shed-loft", "shed", 24.75, 21.5, "hide", "risky", "Shed loft (ladder; hoist for mice)", 4],
  ["h-shed-bench", "shed", 23.25, 25, "hide", "obvious", "Under the workbench"],
  ["c-shed-bench", "shed", 25.9, 27.3, "cheese", null, "Cheese crate on the potting bench"],
  ["c-yard-coal", "yard", 15.75, 27.3, "cheese", null, "Cheese on the coal scuttle"],
  ["hole-yard", "yard", 1.1, 27.3, "hole", null, "Hole under the signal box steps"],
];

// ---- Assertions on the sketch geometry ------------------------------------------------------------
const problems = [];
const inRect = (r, [x, z], eps = 1e-9) => x >= r[0] - eps && x <= r[2] + eps && z >= r[1] - eps && z <= r[3] + eps;
const rectGap = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const onSharedWall = (a, b, [x, z]) => {
  const ra = Z[a].rect, rb = Z[b].rect;
  const vert = (Math.abs(ra[2] - rb[0]) < 1e-9 || Math.abs(ra[0] - rb[2]) < 1e-9) && Math.abs(x - (Math.abs(ra[2] - rb[0]) < 1e-9 ? ra[2] : ra[0])) < 1e-9 && z > Math.max(ra[1], rb[1]) && z < Math.min(ra[3], rb[3]);
  const horiz = (Math.abs(ra[3] - rb[1]) < 1e-9 || Math.abs(ra[1] - rb[3]) < 1e-9) && Math.abs(z - (Math.abs(ra[3] - rb[1]) < 1e-9 ? ra[3] : ra[1])) < 1e-9 && x > Math.max(ra[0], rb[0]) && x < Math.min(ra[2], rb[2]);
  return vert || horiz;
};
for (const p of passages) {
  if (!Z[p.a] || !Z[p.b]) problems.push(`${p.id}: unknown zone`);
  else if (p.at) {
    if (Z[p.a].floor !== Z[p.b].floor) problems.push(`${p.id}: a wall passage joins two floors`);
    if (!onSharedWall(p.a, p.b, p.at)) problems.push(`${p.id}: (${p.at}) is not on a wall shared by ${p.a} and ${p.b}`);
  } else {
    if (!inRect(Z[p.a].rect, p.from)) problems.push(`${p.id}: start (${p.from}) is outside ${p.a}`);
    if (!inRect(Z[p.b].rect, p.to)) problems.push(`${p.id}: end (${p.to}) is outside ${p.b}`);
    const run = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]);
    if (p.kind === "stair" && run > p.walk) problems.push(`${p.id}: the stair run ${run.toFixed(1)} m is longer than its walk ${p.walk} m`);
    if (p.kind === "chute" && run > 2.5) problems.push(`${p.id}: a chute runs at most 2.5 m sideways (${run.toFixed(1)} m)`);
    if (["lift", "dumbwaiter", "trapdoor"].includes(p.kind) && run > 1e-9) problems.push(`${p.id}: a vertical part has both stops above each other`);
    if ((p.kind === "lift" || p.kind === "dumbwaiter") && Z[p.a].floor === Z[p.b].floor) problems.push(`${p.id}: a lift on one floor`);
  }
}
for (const s of spots) if (!inRect(Z[s[1]].rect, [s[2], s[3]])) problems.push(`${s[0]} is outside ${s[1]}`);
for (let i = 0; i < mechanisms.length; i++) {
  for (let j = i + 1; j < mechanisms.length; j++) {
    const a = mechanisms[i], b = mechanisms[j];
    const sameStack = (a.id === "lift" && b.id === "trapdoor") || (a.id === "trapdoor" && b.id === "lift");
    const g = rectGap(a.rect, b.rect);
    if (g < 2 && (a.floor === b.floor || sameStack)) problems.push(`mechanisms ${a.id} and ${b.id} are ${g.toFixed(2)} m apart (2 m or more)`);
  }
}
const spawn = spots.find((s) => s[4] === "spawn");
{
  // Distinct hider spawns: exactly twelve (six per spawn zone), 0.8 m apart, clear of hide spots,
  // cheese and mechanisms.
  const hs = spots.filter((x) => x[4] === "hspawn");
  if (hs.length !== 12) problems.push(`${hs.length} hider spawns (exactly 12 are planned)`);
  for (const zone of ["plat", "cafe"]) if (hs.filter((x) => x[1] === zone).length !== 6) problems.push(`hider spawns in ${zone}: ${hs.filter((x) => x[1] === zone).length} (6 planned)`);
  for (let i = 0; i < hs.length; i++) {
    for (let j = i + 1; j < hs.length; j++) if (Math.hypot(hs[i][2] - hs[j][2], hs[i][3] - hs[j][3]) < 0.8) problems.push(`hider spawns ${hs[i][0]} and ${hs[j][0]} are closer than 0.8 m`);
    for (const o of spots.filter((x) => ["hide", "cheese", "hole", "spawn"].includes(x[4]) && x[1] === hs[i][1])) if (Math.hypot(hs[i][2] - o[2], hs[i][3] - o[3]) < 0.6) problems.push(`hider spawn ${hs[i][0]} is within 0.6 m of ${o[0]}`);
    for (const m of mechanisms) if (m.floor === "ground" && rectGap(m.rect, [hs[i][2], hs[i][3], hs[i][2], hs[i][3]]) < 1) problems.push(`hider spawn ${hs[i][0]} is within 1 m of ${m.id}`);
  }
}
for (const m of mechanisms) if (m.floor === "ground" && rectGap(m.rect, [spawn[2], spawn[3], spawn[2], spawn[3]]) < 3) problems.push(`the seeker spawn is within 3 m of ${m.id}`);
for (const p of passages) if (p.kind === "stair") for (const e of [p.from, p.to]) if (inRect(BELT.rect, e, 0.3)) problems.push(`${p.id}: a stair end is on the belt`);
{
  // Walkways beside the belt, after the walls compile.ts builds inside the zone.
  const c = Z.corr.rect;
  const north = BELT.rect[1] - (c[1] + WALL_IN);
  const south = c[3] - WALL_IN - BELT.rect[3];
  for (const [side, w] of [["north", north], ["south", south]]) if (w - 2 * CAT_R < WALKWAY_MARGIN - 1e-9) problems.push(`the ${side} walkway is ${w.toFixed(2)} m: ${(w - 2 * CAT_R).toFixed(2)} m of margin for the cat (${WALKWAY_MARGIN} m or more)`);
}
for (const p of passages) if (p.at && p.kind === "door" && inRect(BELT.rect, p.at, 0.2)) problems.push(`${p.id}: a door opens onto the belt`);

// ---- Routing -------------------------------------------------------------------------------------
const DETOUR = 1.15;
const WALK = 3.0;
const CARRY = WALK * 0.75;
const REACH = 1.0; // a spot is checked from 1.0 m away
const INSPECT = { obvious: 1, clever: 1.5, risky: 1 };
const RIDE_CAP = 15; // seconds of riding per carry
const open = (tier, phaseMax = 5) => new Set(zones.filter((z) => OPENS[tier].includes(z.gate)).map((z) => z.id));
const passageOpen = (p, oz, phaseMax) => oz.has(p.a) && oz.has(p.b) && (p.phase ?? 0) <= phaseMax;

// Time for a straight leg inside one zone: the belt speeds westward legs over its length; eastward
// walkers use the 0.6 m walkways beside it at their normal speed.
function legTime(zone, a, b, speed) {
  const d = Math.hypot(a.x - b.x, a.z - b.z) * DETOUR;
  if (zone !== "corr" || d === 0) return d / speed;
  const lo = Math.max(Math.min(a.x, b.x), BELT.rect[0]);
  const hi = Math.min(Math.max(a.x, b.x), BELT.rect[2]);
  const along = Math.max(0, hi - lo) * DETOUR;
  const west = b.x < a.x;
  return west ? along / (speed + BELT.speed) + (d - along) / speed : d / speed;
}

// body: "seeker" | "mouse" | "carrier".
function graph(tier, body, phaseMax) {
  const oz = open(tier);
  const speed = body === "carrier" ? CARRY : WALK;
  const nodes = new Map();
  const edges = new Map();
  const add = (a, b, t, walked, ride) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push({ to: b, t, walked, ride });
  };
  for (const s of spots) if (oz.has(s[1]) && (s[8] ?? 0) <= phaseMax) nodes.set(s[0], { x: s[2], z: s[3], zones: [s[1]], extra: s[4] === "hide" && body === "seeker" ? (s[7] ?? 0) + (s[5] === "risky" ? RISKY_CLIMB : 0) : 0 });
  for (const p of passages) {
    if (!passageOpen(p, oz, phaseMax)) continue;
    const mouseOnly = p.kind === "gap" || p.kind === "chute" || p.kind === "dumbwaiter";
    if (mouseOnly && body === "seeker") continue;
    if (p.kind === "trapdoor") continue; // needs the lever: never part of a route
    if (p.at) {
      nodes.set(p.id, { x: p.at[0], z: p.at[1], zones: [p.a, p.b] });
      continue;
    }
    const ia = p.id + ":a", ib = p.id + ":b";
    nodes.set(ia, { x: p.from[0], z: p.from[1], zones: [p.a] });
    nodes.set(ib, { x: p.to[0], z: p.to[1], zones: [p.b] });
    const oneWay = p.kind === "drop" || p.kind === "chute";
    if (p.kind === "stair" || p.kind === "ramp") {
      add(ia, ib, (p.walk * DETOUR) / speed, p.walk, 0);
      add(ib, ia, (p.walk * DETOUR) / speed, p.walk, 0);
    } else if (p.kind === "lift" || p.kind === "dumbwaiter" || p.kind === "turntable") {
      add(ia, ib, p.ride, 0, p.ride);
      add(ib, ia, p.ride, 0, p.ride);
    } else if (p.kind === "seesaw") {
      if (body === "carrier" && p.high) continue; // the shelf is a hide spot, not a carry route
      add(ia, ib, p.secs, 0, 0);
      add(ib, ia, p.secs, 0, 0);
    } else {
      add(ia, ib, 1, 0, 0); // drops and the chute: about a second
      if (!oneWay) add(ib, ia, 1, 0, 0);
    }
  }
  const list = [...nodes.entries()];
  for (const [ia, na] of list) {
    for (const [ib, nb] of list) {
      if (ia === ib) continue;
      const share = na.zones.find((zz) => nb.zones.includes(zz));
      if (!share) continue;
      const d = Math.hypot(na.x - nb.x, na.z - nb.z) * DETOUR;
      add(ia, ib, legTime(share, na, nb, speed) + (nb.extra ?? 0), d, 0);
    }
  }
  return { nodes, edges };
}

// Shortest paths by a key: "t" (time) or "walked" (walked metres, then time).
function dijkstra(g, from, key = "t") {
  const best = new Map([[from, { t: 0, walked: 0, ride: 0 }]]);
  const prev = new Map();
  const done = new Set();
  const better = (a, b) => (key === "t" ? a.t < b.t - 1e-12 : a.walked < b.walked - 1e-12 || (Math.abs(a.walked - b.walked) <= 1e-12 && a.t < b.t - 1e-12));
  for (;;) {
    let cur = null;
    for (const [n, v] of best) if (!done.has(n) && (cur === null || better(v, best.get(cur)))) cur = n;
    if (cur === null) return { best, prev };
    done.add(cur);
    const c = best.get(cur);
    for (const e of g.edges.get(cur) ?? []) {
      const nv = { t: c.t + e.t, walked: c.walked + e.walked, ride: c.ride + e.ride };
      const ov = best.get(e.to);
      if (!ov || better(nv, ov)) {
        best.set(e.to, nv);
        prev.set(e.to, cur);
      }
    }
  }
}
// Carries: a label-setting search keeping every label not dominated in (walked metres, ride
// seconds), so a route over the ride cap never hides a longer walk within it.
function paretoCarry(g, from) {
  const labels = new Map([[from, [{ walked: 0, ride: 0, t: 0, path: [from] }]]]);
  const queue = [{ node: from, walked: 0, ride: 0, t: 0, path: [from] }];
  const dominated = (list, l) => list.some((o) => o.walked <= l.walked + 1e-9 && o.ride <= l.ride + 1e-9 && (o.walked < l.walked - 1e-9 || o.ride < l.ride - 1e-9 || o !== l));
  while (queue.length) {
    queue.sort((a, b) => a.walked - b.walked || a.ride - b.ride);
    const cur = queue.shift();
    const list = labels.get(cur.node) ?? [];
    if (!list.includes(cur)) {
      const same = list.find((o) => Math.abs(o.walked - cur.walked) < 1e-9 && Math.abs(o.ride - cur.ride) < 1e-9);
      if (!same) continue;
    }
    for (const e of g.edges.get(cur.node) ?? []) {
      if (cur.path.includes(e.to)) continue;
      const nl = { node: e.to, walked: cur.walked + e.walked, ride: cur.ride + e.ride, t: cur.t + e.t, path: [...cur.path, e.to] };
      if (nl.ride > RIDE_CAP) continue;
      const ex = labels.get(e.to) ?? [];
      if (ex.some((o) => o.walked <= nl.walked + 1e-9 && o.ride <= nl.ride + 1e-9)) continue;
      labels.set(e.to, [...ex.filter((o) => !(nl.walked <= o.walked + 1e-9 && nl.ride <= o.ride + 1e-9)), nl]);
      queue.push(nl);
    }
  }
  return labels;
}
const pathOf = (res, to) => {
  const out = [];
  for (let n = to; n !== undefined; n = res.prev.get(n)) out.push(n);
  return out.reverse();
};

// The tour objective is the seeker's time: walking (with the belt), climbs, waits and rides, plus
// checks. Nearest neighbour from the spawn, improved by 2-opt until no swap helps.
function tierMetrics(tier, phaseMax) {
  const oz = open(tier);
  const gs = graph(tier, "seeker", phaseMax);
  const gc = graph(tier, "carrier", phaseMax);
  const gm = graph(tier, "mouse", phaseMax);
  const hides = spots.filter((s) => s[4] === "hide" && oz.has(s[1]) && (s[8] ?? 0) <= phaseMax).map((s) => s[0]);
  const holes = spots.filter((s) => s[4] === "hole" && oz.has(s[1])).map((s) => s[0]);
  const cheese = spots.filter((s) => s[4] === "cheese" && oz.has(s[1])).map((s) => s[0]);
  const pts = ["spawn-seeker", ...hides];
  const D = new Map(pts.map((p) => [p, dijkstra(gs, p, "t")]));
  const leg = (a, b) => {
    const v = D.get(a).best.get(b);
    if (!v) throw new Error(`${tier}: the seeker cannot reach ${b}`);
    return { t: Math.max(0, v.t - REACH / WALK), walked: Math.max(0, v.walked - REACH), ride: v.ride };
  };
  let order = ["spawn-seeker"];
  const left = new Set(hides);
  while (left.size) {
    const at = order[order.length - 1];
    let bestH = null;
    for (const h of left) if (bestH === null || leg(at, h).t < leg(at, bestH).t) bestH = h;
    order.push(bestH);
    left.delete(bestH);
  }
  const total = (o) => o.slice(1).reduce((a, p, i) => a + leg(o[i], p).t, 0);
  for (let improved = true; improved; ) {
    improved = false;
    for (let i = 1; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const o2 = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (total(o2) < total(order) - 1e-9) {
          order = o2;
          improved = true;
        }
      }
    }
  }
  const legs = order.slice(1).map((p, i) => leg(order[i], p));
  const moveS = legs.reduce((a, l) => a + l.t, 0);
  const checkS = hides.reduce((a, h) => a + INSPECT[spots.find((s) => s[0] === h)[5]], 0);
  const tourS = moveS + checkS;
  const tourM = legs.reduce((a, l) => a + l.walked, 0);
  const rideS = legs.reduce((a, l) => a + l.ride, 0);
  // Every hide spot is reachable by a mouse from each hider spawn, and every hide spot has a way
  // to a hole (an exit that needs no mechanism in the static fallback).
  const hspawns = spots.filter((s) => s[4] === "hspawn" && oz.has(s[1])).map((s) => s[0]);
  const mouseUnreachable = [];
  for (const hs of hspawns) {
    const dm = dijkstra(gm, hs, "t");
    for (const h of hides) if (!dm.best.has(h)) mouseUnreachable.push(`${h} from ${hs}`);
  }
  for (const h of hides) {
    const d = dijkstra(gm, h, "t");
    if (!holes.some((x) => d.best.has(x))) mouseUnreachable.push(`${h}: no way to a hole`);
  }
  const carries = cheese.map((c) => {
    const lab = paretoCarry(gc, c);
    const per = holes.map((h) => {
      const best = (lab.get(h) ?? []).filter((l) => l.ride <= RIDE_CAP).sort((a, b) => a.walked - b.walked)[0];
      return best ? { hole: h, walked: best.walked, ride: best.ride, t: best.t, rides: [...new Set(best.path.filter((n) => n.startsWith("m-")).map((n) => n.split(":")[0]))], path: best.path } : { hole: h, walked: Infinity, ride: 0, t: Infinity, rides: [], path: [] };
    }).sort((a, b) => a.walked - b.walked);
    const nearest = per[0];
    return { cheese: c, nearest, per, path: nearest.path.map((n) => gc.nodes.get(n)) };
  });
  const q = { obvious: 0, clever: 0, risky: 0 };
  for (const h of hides) q[spots.find((s) => s[0] === h)[5]]++;
  const area = zones.filter((z) => oz.has(z.id)).reduce((a, z) => a + (z.rect[2] - z.rect[0]) * (z.rect[3] - z.rect[1]), 0);
  const mechs = mechanisms.filter((m) => OPENS[tier].includes(m.gate) && m.phase <= phaseMax).map((m) => m.id);
  return { tier, phaseMax, zones: [...oz], hides: hides.length, q, holes, cheese, carries, tourM, tourS, moveS, checkS, rideS, spare: 1 - tourS / SEEK[tier], area, mechs, mouseUnreachable };
}

// Measured for the full plan (phase 5) and for the static fallback (no mechanisms but the belt):
// every tier must hold its targets both ways, so no mechanism is ever required.
const metrics = TIERS.map((t) => tierMetrics(t, 5));
const fallback = TIERS.map((t) => tierMetrics(t, 2));
for (const m of [...metrics, ...fallback]) {
  const tag = `${m.tier}${m.phaseMax === 2 ? " (static fallback)" : ""}`;
  if (m.spare < SPARE_TARGET) problems.push(`${tag}: seeker spare ${(m.spare * 100).toFixed(3)}% is below ${SPARE_TARGET * 100}%`);
  for (const c of m.carries) {
    if (!(c.nearest.walked >= 10 && c.nearest.walked <= 40)) problems.push(`${tag}: carry ${c.cheese} -> ${c.nearest.hole} is ${c.nearest.walked.toFixed(1)} m walked (10-40)`);
    if (c.nearest.ride > RIDE_CAP) problems.push(`${tag}: carry ${c.cheese} rides ${c.nearest.ride} s (at most ${RIDE_CAP})`);
  }
  if (m.mouseUnreachable.length) problems.push(`${tag}: a mouse cannot reach ${m.mouseUnreachable.join(", ")}`);
}

// ---- SVG -----------------------------------------------------------------------------------------
const S = 26; // px per metre
const PAD = 36;
const laneColor = { north: "#d9ecff", mid: "#ffe9c7", west: "#e8f5e1", east: "#f6e3f3", south: "#e6e3f7", flank: "#e4e1dc", upper: "#fff6cf", yard: "#e1f0da", cellar: "#dcdcdc" };
const qColor = { obvious: "#2f9e44", clever: "#1971c2", risky: "#e8590c" };
const phaseColor = { 2: "#d6336c", 3: "#1864ab", 4: "#e8590c", 5: "#5c940d" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const DEFS = `<defs><marker id="ar" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="#495057" opacity="0.7"/></marker><marker id="arm" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#d6336c"/></marker><pattern id="st" width="12" height="4" patternUnits="userSpaceOnUse"><rect width="12" height="4" fill="#dee2e6"/><line x1="0" y1="4" x2="12" y2="4" stroke="#343a40"/></pattern><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#ffe3e3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#c92a2a" stroke-width="2"/></pattern></defs>`;

function panelFloors(tier) {
  const f = [{ id: "ground", label: "Ground y 0 and track bed y -0.9", zf: ["ground", "track"] }];
  if (tier === "LG") f.push({ id: "cellar", label: "Cellar y -3.0", zf: ["cellar"] });
  if (tier === "L") f.push({ id: "upper", label: "Upper floor y 3.6", zf: ["upper"] });
  return f;
}

function mechMarker(out, X, Y, m, faded) {
  const [x0, z0, x1, z1] = m.rect;
  const w = (x1 - x0) * S, d = (z1 - z0) * S;
  const col = phaseColor[m.phase];
  const g = (s) => out.push(`<g opacity="${faded ? 0.25 : 1}">${s}<text x="${X(x0)}" y="${Y(z0) - 3}" font-size="9" font-weight="bold" fill="${col}">P${m.phase}</text></g>`);
  if (m.kind === "conveyor") {
    let s = `<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="#ffc9de" stroke="${col}"/>`;
    for (let i = x1 - 0.4; i > x0 + 0.6; i -= 1.2) s += `<line x1="${X(i)}" y1="${Y((z0 + z1) / 2)}" x2="${X(i - 0.6)}" y2="${Y((z0 + z1) / 2)}" stroke="#d6336c" stroke-width="2" marker-end="url(#arm)"/>`;
    g(s);
  } else if (m.kind === "seesaw") g(`<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="#ffd8a8" stroke="${col}" stroke-width="1.5"/>`);
  else if (m.kind === "lift" || m.kind === "dumbwaiter") g(`<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="#d0ebff" stroke="${col}" stroke-width="2"/><text x="${X((x0 + x1) / 2)}" y="${Y((z0 + z1) / 2) + 5}" text-anchor="middle" font-size="${m.kind === "lift" ? 16 : 11}" fill="#1864ab">⇅</text>`);
  else if (m.kind === "trapdoor") g(`<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="url(#hatch)" stroke="${col}" stroke-width="1.5"/>`);
  else if (m.kind === "chute") g(`<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="#e5dbff" stroke="${col}" stroke-width="1.5"/><text x="${X((x0 + x1) / 2)}" y="${Y(z1) - 3}" text-anchor="middle" font-size="11" fill="#7048e8">↓</text>`);
  else if (m.kind === "turntable") {
    const cx = X((x0 + x1) / 2), cy = Y((z0 + z1) / 2), r = w / 2;
    g(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e9ecef" stroke="${col}" stroke-width="2"/><rect x="${cx - r}" y="${cy - 0.6 * S}" width="${2 * r}" height="${1.2 * S}" fill="#adb5bd" stroke="#343a40" transform="rotate(30 ${cx} ${cy})"/>`);
  } else if (m.kind === "hoist") g(`<rect x="${X(x0)}" y="${Y(z0)}" width="${w}" height="${d}" fill="none" stroke="${col}" stroke-dasharray="4 3"/><rect x="${X(x0) + 4}" y="${Y(z1) - 18}" width="16" height="14" fill="#94d82d" stroke="#5c940d"/>`);
}

function svgTier(m) {
  const tier = m.tier;
  const oz = new Set(m.zones);
  const floors = panelFloors(tier);
  const maxZ = tier === "LG" ? 28 : 18;
  // Each panel spans its floor's rooms (the ground panel the whole site).
  for (const fl of floors) {
    const zs = zones.filter((z) => fl.zf.includes(z.floor) && (z.gate !== "LG" || tier === "LG"));
    fl.x0 = fl.id === "ground" ? WORLD.x0 : Math.min(...zs.map((z) => z.rect[0])) - 0.5;
    fl.x1 = fl.id === "ground" ? WORLD.x1 : Math.max(...zs.map((z) => z.rect[2])) + 0.5;
  }
  const panelH = (maxZ - WORLD.z0) * S;
  const panelsW = floors.reduce((a, f) => a + (f.x1 - f.x0) * S + 30, -30);
  const W = PAD * 2 + panelsW + 330;
  const H = Math.max(PAD * 2 + panelH + 60, PAD + 60 + (38 + m.carries.length) * 15);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="${PAD}" y="24" font-size="17" font-weight="bold">Branch-Line Halt, tier ${tier}: ${PLAYERS[tier]} players, ${SEEK[tier]} s of seeking (sketch, not geometry; P = phase change)</text>`);
  let cursor = PAD;
  floors.forEach((fl) => {
    const ox = cursor - fl.x0 * S;
    cursor += (fl.x1 - fl.x0) * S + 30;
    const oy = PAD + 26 - WORLD.z0 * S;
    const X = (x) => ox + x * S;
    const Y = (z) => oy + z * S;
    out.push(`<text x="${X(fl.x0)}" y="${PAD + 18}" font-size="12" fill="#555">${fl.label}</text>`);
    for (const z of zones) {
      if (!fl.zf.includes(z.floor)) continue;
      if (z.gate === "LG" && tier !== "LG") continue;
      const [x0, z0, x1, z1] = z.rect;
      const isOpen = oz.has(z.id);
      out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="${isOpen ? laneColor[z.lane] : "#f3f3f3"}" stroke="${isOpen ? "#444" : "#ccc"}" stroke-width="${isOpen ? 1.6 : 1}" ${isOpen ? "" : 'stroke-dasharray="4 3"'}/>`);
      out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 13}" fill="${isOpen ? "#222" : "#aaa"}" font-weight="bold">${esc(z.name)}${isOpen ? "" : ` (${z.gate === "M" ? "M+" : z.gate === "X" ? "L, LG" : z.gate})`}</text>`);
    }
    if (fl.id === "ground") {
      const lm = (x0, z0, x1, z1, label, fill = "#b08968") => {
        out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="${fill}" opacity="0.45"/>`);
        if (label) out.push(`<text x="${X(x0)}" y="${Y(z1) + 10}" font-size="9" fill="#6b4f3a">${label}</text>`);
      };
      lm(13, 7.6, 14, 8.6, "stove");
      lm(10.1, 6, 12.4, 6.4, "");
      lm(14.6, 9.4, 16.9, 9.8, "benches");
      for (const x of [7.5, 12, 16.5, 21]) lm(x - 0.12, 3.4, x + 0.12, 3.64, "");
      lm(12.75, 1, 14.25, 1.8, "trolley");
      lm(18.6, 0.5, 19.6, 1.5, "churns");
      lm(7.9, 5, 9, 8, "desk");
      lm(20.25, 5, 23.25, 5.8, "counter");
      if (oz.has("track")) for (let x = 0.5; x < WORLD.x1; x += 1.0) out.push(`<line x1="${X(x)}" y1="${Y(-2.6)}" x2="${X(x)}" y2="${Y(-0.4)}" stroke="#9a8c7a" stroke-width="2" opacity="0.5"/>`);
      if (oz.has("yard")) {
        lm(3, 22, 9, 24, "wagon (mice pass underneath)", "#7f5539");
        lm(15.75, 26.6, 18.75, 27.9, "coal heap", "#495057");
        lm(0, 25, 2.25, 28, "signal box", "#868e96");
      }
      const arrow = (x0, z0, x1, z1, label) => {
        out.push(`<line x1="${X(x0)}" y1="${Y(z0)}" x2="${X(x1)}" y2="${Y(z1)}" stroke="#495057" stroke-width="2.5" opacity="0.25" marker-end="url(#ar)" marker-start="url(#ar)"/>`);
        out.push(`<text x="${X((x0 + x1) / 2)}" y="${Y((z0 + z1) / 2) + 14}" text-anchor="middle" fill="#495057" opacity="0.8" font-style="italic">${label}</text>`);
      };
      arrow(3.5, 2.2, 23.5, 2.2, "north lane: the platform");
      arrow(9.5, 10.8, 17.5, 10.8, "mid: the waiting hall");
      if (oz.has("track")) arrow(1, -1.8, 26, -1.8, "flank: the track bed");
    }
    if (fl.id === "upper") {
      out.push(`<rect x="${X(9)}" y="${Y(6.5)}" width="${9 * S}" height="${5.5 * S}" fill="none" stroke="#bbb" stroke-dasharray="2 4"/>`);
      out.push(`<text x="${X(9.3)}" y="${Y(9.5)}" fill="#999">open to the hall below</text>`);
    }
    for (const mm of mechanisms) {
      const zf = mm.floor;
      if (!fl.zf.includes(zf)) continue;
      if (mm.gate === "LG" && tier !== "LG") continue;
      mechMarker(out, X, Y, mm, !OPENS[tier].includes(mm.gate));
    }
    for (const lv of LEVERS) if (oz.has(lv.zone) && fl.zf.includes(Z[lv.zone].floor)) out.push(`<line x1="${X(lv.at[0])}" y1="${Y(lv.at[1]) + 6}" x2="${X(lv.at[0]) + 6}" y2="${Y(lv.at[1]) - 6}" stroke="#343a40" stroke-width="3"/><text x="${X(lv.at[0]) + 8}" y="${Y(lv.at[1])}" font-size="9">lever</text>`);
    // Linked passages: draw both ends on their own floors.
    for (const p of passages) {
      if (p.at || !oz.has(p.a) || !oz.has(p.b)) continue;
      const fa = Z[p.a].floor, fb = Z[p.b].floor;
      const col = { stair: "#343a40", ramp: "#868e96", drop: "#e03131", chute: "#7048e8", trapdoor: "#c92a2a", lift: "#1864ab", dumbwaiter: "#1864ab", seesaw: "#d9480f", turntable: "#495057" }[p.kind];
      if (p.kind === "stair" || p.kind === "ramp") {
        if (fl.zf.includes(fa) || fl.zf.includes(fb)) {
          const [ax, az] = p.from, [bx, bz] = p.to;
          out.push(`<line x1="${X(ax)}" y1="${Y(az)}" x2="${X(bx)}" y2="${Y(bz)}" stroke="${col}" stroke-width="9" opacity="0.35"/><text x="${X(ax) + 7}" y="${Y((az + bz) / 2)}" font-size="9">${p.kind}${fa !== fb ? ` ${fa}↔${fb}` : ""}</text>`);
        }
      } else if (p.kind === "drop" || p.kind === "chute") {
        if (fl.zf.includes(fa)) out.push(`<path d="M${X(p.from[0]) - 5},${Y(p.from[1]) - 4} L${X(p.from[0]) + 5},${Y(p.from[1]) - 4} L${X(p.from[0])},${Y(p.from[1]) + 5} Z" fill="${col}"/>`);
        if (fl.zf.includes(fb) && fa !== fb) out.push(`<circle cx="${X(p.to[0])}" cy="${Y(p.to[1])}" r="4" fill="none" stroke="${col}" stroke-width="2"/><text x="${X(p.to[0]) + 6}" y="${Y(p.to[1]) + 3}" font-size="9" fill="${col}">${p.kind} landing</text>`);
      } else if (["lift", "dumbwaiter", "trapdoor"].includes(p.kind)) {
        if (fl.zf.includes(fb) && !fl.zf.includes(fa)) out.push(`<rect x="${X(p.to[0]) - 9}" y="${Y(p.to[1]) - 9}" width="18" height="18" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 2"/><text x="${X(p.to[0]) + 11}" y="${Y(p.to[1]) + 3}" font-size="9" fill="${col}">${p.kind} ${p.kind === "trapdoor" ? "landing" : "stop"}</text>`);
      }
    }
    for (const c of m.carries) {
      for (let i = 1; i < c.path.length; i++) {
        const a = c.path[i - 1], b = c.path[i];
        const share = a.zones.find((zz) => b.zones.includes(zz));
        if (!share || !fl.zf.includes(Z[share].floor)) continue;
        out.push(`<line x1="${X(a.x)}" y1="${Y(a.z)}" x2="${X(b.x)}" y2="${Y(b.z)}" stroke="#f08c00" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.8"/>`);
      }
    }
    for (const p of passages) {
      if (!p.at || !oz.has(p.a) || !oz.has(p.b) || !fl.zf.includes(Z[p.a].floor)) continue;
      const [x, z] = p.at;
      if (p.kind === "door") out.push(`<rect x="${X(x) - 6}" y="${Y(z) - 6}" width="12" height="12" fill="#fff" stroke="#222" stroke-width="1.4"/>`);
      else if (p.kind === "gap") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="5" fill="#ae3ec9"/>`);
    }
    for (const s of spots) {
      if (!oz.has(s[1]) || !fl.zf.includes(Z[s[1]].floor)) continue;
      const [id, , x, z, kind, q] = s;
      if (kind === "hide") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="5.5" fill="${qColor[q]}" stroke="#fff" stroke-width="1.2"><title>${esc(id)}</title></circle>`);
      if (kind === "cheese") out.push(`<polygon points="${X(x)},${Y(z) - 8} ${X(x) + 8},${Y(z) + 6} ${X(x) - 8},${Y(z) + 6}" fill="#ffd43b" stroke="#a07800"><title>${esc(id)}</title></polygon>`);
      if (kind === "hole") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="7" fill="#212529"/><circle cx="${X(x)}" cy="${Y(z)}" r="3" fill="#868e96"/>`);
      if (kind === "hspawn") out.push(`<rect x="${X(x) - 6}" y="${Y(z) - 6}" width="12" height="12" fill="#2b8a3e" transform="rotate(45 ${X(x)} ${Y(z)})"/>`);
      if (kind === "spawn") out.push(`<rect x="${X(x) - 7}" y="${Y(z) - 7}" width="14" height="14" fill="#c92a2a" transform="rotate(45 ${X(x)} ${Y(z)})"/>`);
    }
  });
  const lx = W - 290;
  let ly = PAD + 30;
  const line = (t, extra = "") => {
    out.push(`<text x="${lx}" y="${ly}" ${extra}>${esc(t)}</text>`);
    ly += 15;
  };
  const sym = (svg, text) => {
    out.push(svg.replaceAll("LX", String(lx)).replaceAll("LY", String(ly - 5)));
    out.push(`<text x="${lx + 20}" y="${ly}">${esc(text)}</text>`);
    ly += 15;
  };
  line("Legend", 'font-weight="bold"');
  sym(`<circle cx="${lx + 5}" cy="LY" r="5" fill="${qColor.obvious}"/>`, "obvious hide spot");
  sym(`<circle cx="${lx + 5}" cy="LY" r="5" fill="${qColor.clever}"/>`, "clever hide spot");
  sym(`<circle cx="${lx + 5}" cy="LY" r="5" fill="${qColor.risky}"/>`, "risky hide spot");
  sym(`<polygon points="${lx + 5},${ly - 12} ${lx + 11},${ly} ${lx - 1},${ly}" fill="#ffd43b" stroke="#a07800"/>`, "cheese");
  sym(`<circle cx="${lx + 5}" cy="LY" r="6" fill="#212529"/>`, "mouse hole");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="10" fill="#fff" stroke="#222"/>`, "door (choke point)");
  sym(`<circle cx="${lx + 5}" cy="LY" r="5" fill="#ae3ec9"/>`, "mouse-only gap");
  sym(`<path d="M${lx},${ly - 10} L${lx + 10},${ly - 10} L${lx + 5},${ly} Z" fill="#e03131"/>`, "one-way drop (circle: landing)");
  sym(`<rect x="LX" y="${ly - 8}" width="14" height="6" fill="#343a40" opacity="0.35"/>`, "stair / ramp (both ends drawn)");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="10" fill="#c92a2a" transform="rotate(45 ${lx + 5} ${ly - 5})"/>`, "seeker spawn");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="10" fill="#2b8a3e" transform="rotate(45 ${lx + 5} ${ly - 5})"/>`, "hider spawn");
  line("Mechanisms, by the change that builds them:", 'font-weight="bold"');
  line("P2 add-halt-s-tier: belt", `fill="${phaseColor[2]}"`);
  line("P3 add-mechanism-lift: the lift, proved on a", `fill="${phaseColor[3]}"`);
  line("   fixture; installed in L and LG by P4", `fill="${phaseColor[3]}"`);
  line("P4 add-halt-hazards: see-saws, trapdoor,", `fill="${phaseColor[4]}"`);
  line("   dumbwaiter, chute, lift cellar stop (LG)", `fill="${phaseColor[4]}"`);
  line("P5 explore-lg-motion: turntable, hoist", `fill="${phaseColor[5]}"`);
  line("- - -  carry to the nearest hole (walked)", 'fill="#f08c00"');
  ly += 6;
  const fb = fallback.find((f) => f.tier === tier);
  line(`Tier ${tier}`, 'font-weight="bold"');
  line(`floor area ${m.area} m² (all floors)`);
  line(`hide spots ${m.hides}: ${m.q.obvious} obvious, ${m.q.clever} clever, ${m.q.risky} risky`);
  line(`hider spawns: ${spots.filter((x) => x[4] === "hspawn").length} distinct (platform, café)`);
  line("mechanisms:");
  for (let i = 0; i < Math.max(1, m.mechs.length); i += 3) line(`  ${m.mechs.slice(i, i + 3).join(", ") || "none"}`);
  line(`seeker tour ${m.tourS.toFixed(1)} s of ${SEEK[tier]} s: spare ${(m.spare * 100).toFixed(2)}%`);
  line(`  (move ${m.moveS.toFixed(1)} s incl. ${m.rideS.toFixed(1)} s riding, checks ${m.checkS.toFixed(1)} s)`);
  line(`static fallback (belt only): spare ${(fb.spare * 100).toFixed(2)}%`);
  line("carry to the nearest hole (walked, riding):");
  for (const c of m.carries) line(`  ${c.cheese.replace("c-", "")}: ${c.nearest.walked.toFixed(1)} m${c.nearest.ride ? `, ${c.nearest.ride} s ${c.nearest.rides.join("+")}` : ""}`);
  out.push("</svg>");
  return out.join("\n");
}

// The mechanisms sheet and the two alternatives live in their own modules.
const { svgMechanisms } = await import("./sheet-mechanisms.mjs");
const { svgAlternatives } = await import("./sheet-alternatives.mjs");

const files = {
  "halt-tier-S.svg": svgTier(metrics[0]),
  "halt-tier-M.svg": svgTier(metrics[1]),
  "halt-tier-L.svg": svgTier(metrics[2]),
  "halt-tier-LG.svg": svgTier(metrics[3]),
  "halt-mechanisms.svg": svgMechanisms(),
  ...svgAlternatives(),
};
for (const [f, svg] of Object.entries(files)) writeFileSync(join(mapsDir, f), svg);

const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : "none");
const row = (m, fb) => `| ${m.tier} | ${PLAYERS[m.tier]} | ${SEEK[m.tier]} s | ${m.area} m² | ${m.hides} (${m.q.obvious}/${m.q.clever}/${m.q.risky}) | ${m.mechs.join(", ") || "-"} | ${m.moveS.toFixed(1)} + ${m.checkS.toFixed(1)} s (riding ${m.rideS.toFixed(1)} s) | ${(m.spare * 100).toFixed(2)}% | ${(fb.spare * 100).toFixed(2)}% | ${Math.min(...m.carries.map((c) => c.nearest.walked)).toFixed(1)}-${Math.max(...m.carries.map((c) => c.nearest.walked)).toFixed(1)} m |`;
const md = [
  "# Branch-Line Halt: sketch metrics",
  "",
  "Generated by `layout/gen-plan.mjs` from the sketch model: zones as rectangles, doors on shared",
  "walls, every vertical or one-way passage with explicit ends, a 1.15 detour factor.",
  "",
  "- **Seeker tour.** Its objective is time. It visits every open hide spot from the spawn at 3 m/s",
  "  (the belt adds 0.8 m/s to westward legs along it; eastward legs use the walkways at normal speed).",
  `  Each spot is checked from ${REACH} m away plus 1 / 1.5 / 1 s per obvious / clever / risky spot,`,
  `  with ${RISKY_CLIMB} s to climb to a risky perch and the stated waits for spots reached by a mechanism.`,
  "  The order is nearest neighbour improved by 2-opt. Rides count as their average wait plus travel.",
  "- **Carries.** Mouse routes at 75% speed with no jump and no trapdoor. The nearest hole is the one",
  `  with the fewest walked metres among routes that ride ${RIDE_CAP} s or less.`,
  "- **Static fallback.** The same tiers with no mechanism but the belt. Every tier must meet its",
  "  targets this way too, so no mechanism is ever needed to play.",
  `- **Thresholds.** The generator fails below a ${SPARE_TARGET * 100}% spare (unrounded), outside`,
  "  10-40 m walked per carry, or on any geometry assertion.",
  "",
  "| tier | players | seek | floor area | hide spots (obv/clev/risky) | mechanisms | tour (move + checks) | spare | spare, static fallback | carry to the nearest hole |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...metrics.map((m, i) => row(m, fallback[i])),
  "",
  "## Carries per tier (full plan)",
  "",
  ...metrics.flatMap((m) => [
    `### ${m.tier}`,
    "",
    "| cheese | nearest hole | walked | riding | rides | other holes (walked m) |",
    "|---|---|---|---|---|---|",
    ...m.carries.map((c) => `| ${c.cheese} | ${c.nearest.hole} | ${fmt(c.nearest.walked)} m | ${c.nearest.ride} s | ${c.nearest.rides.join(", ") || "-"} | ${c.per.filter((x) => x.hole !== c.nearest.hole).map((x) => `${x.hole} ${fmt(x.walked)}`).join(", ")} |`),
    "",
  ]),
  problems.length ? "## Problems\n\n" + problems.map((p) => `- ${p}`).join("\n") + "\n" : "## Problems\n\nNone.\n",
];
writeFileSync(join(here, "metrics.md"), md.join("\n") + "\n");
for (let i = 0; i < metrics.length; i++) {
  const m = metrics[i], f = fallback[i];
  console.log(m.tier, `hides ${m.hides}`, `spare ${(m.spare * 100).toFixed(3)}%`, `fallback ${(f.spare * 100).toFixed(3)}%`, "carries", m.carries.map((c) => `${c.cheese.replace("c-", "")} ${c.nearest.walked.toFixed(1)}${c.nearest.ride ? "/" + c.nearest.ride + "s" : ""}`).join(", "));
}

const pngIdx = process.argv.indexOf("--png");
if (pngIdx > 0) {
  const outDir = process.argv[pngIdx + 1];
  mkdirSync(outDir, { recursive: true });
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  for (const f of Object.keys(files)) {
    const svg = readFileSync(join(mapsDir, f), "utf8");
    const w = Number(/width="(\d+(?:\.\d+)?)"/.exec(svg)[1]);
    const h = Number(/height="(\d+(?:\.\d+)?)"/.exec(svg)[1]);
    await page.setViewportSize({ width: Math.ceil(w), height: Math.ceil(h) });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await page.screenshot({ path: join(outDir, f.replace(/\.svg$/, ".png")), clip: { x: 0, y: 0, width: w, height: h } });
  }
  await browser.close();
  console.log(`PNGs in ${outDir}`);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n` + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
