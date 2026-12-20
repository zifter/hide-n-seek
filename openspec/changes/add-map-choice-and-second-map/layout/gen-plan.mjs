// Planning sketches and metrics for add-map-choice-and-second-map (plan only; no game code).
//
//   node openspec/changes/add-map-choice-and-second-map/layout/gen-plan.mjs [--png <dir>]
//
// Writes ../maps/*.svg and ./metrics.md next to this file. With --png it also renders every SVG to
// PNG in <dir> through Playwright (Chromium), for the media folder.
//
// The model is a sketch, not the level format: zones are rectangles, passages are points shared by
// two zones, and a route is a shortest path over passage points and spot points (straight legs
// inside a zone, times a 1.15 detour factor for furniture). Rides on mechanisms are edges with a
// cost in seconds (average wait plus travel). It is the same kind of model as the
// redesign-house-level layout router: enough to size tiers and carries before blocking out.
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mapsDir = join(here, "..", "maps");
mkdirSync(mapsDir, { recursive: true });

// ---- The recommended map: the Branch-Line Halt ----------------------------------------------------
// x east, z south, metres. Floors: cellar y -3.0, track bed y -0.9, ground y 0, upper y 3.6.
// Tier gates: S core (ground: platform, hall, ticket office, café, kitchen, staff corridor);
// M adds the platform ends, track bed, luggage and parcels rooms and the cellar; L adds the upper
// floor; LG adds the goods yard and shed (L and LG alternate for 9-10 players, as in grandma-house).
const TIERS = ["S", "M", "L", "LG"];
const OPENS = { S: ["S"], M: ["S", "M"], L: ["S", "M", "L", "X"], LG: ["S", "M", "LG", "X"] }; // X: both 9-10 player rounds
const SEEK = { S: 120, M: 150, L: 200, LG: 200 };
const PLAYERS = { S: "2-5", M: "6-8", L: "9-10", LG: "9-10" };
const FLOOR_Y = { cellar: -3, track: -0.9, ground: 0, upper: 3.6 };

const zones = [
  { id: "plat", name: "Platform", floor: "ground", gate: "S", rect: [4, 0, 32, 4], lane: "north" },
  { id: "plat-w", name: "W end", floor: "ground", gate: "M", rect: [0, 0, 4, 4], lane: "north" },
  { id: "plat-e", name: "E end", floor: "ground", gate: "M", rect: [32, 0, 36, 4], lane: "north" },
  { id: "track", name: "Track bed (sunken 0.9 m)", floor: "track", gate: "M", rect: [0, -3, 36, 0], lane: "flank" },
  { id: "ticket", name: "Ticket office", floor: "ground", gate: "S", rect: [4, 4, 12, 11], lane: "west" },
  { id: "hall", name: "Waiting hall", floor: "ground", gate: "S", rect: [12, 4, 24, 12], lane: "mid" },
  { id: "cafe", name: "Station café", floor: "ground", gate: "S", rect: [24, 4, 32, 11], lane: "east" },
  { id: "corr", name: "Staff corridor (conveyor)", floor: "ground", gate: "S", rect: [12, 12, 24, 14], lane: "south" },
  { id: "kitchen", name: "Café kitchen", floor: "ground", gate: "S", rect: [24, 11, 32, 18], lane: "south" },
  { id: "luggage", name: "Luggage room", floor: "ground", gate: "M", rect: [4, 11, 12, 18], lane: "south" },
  { id: "post", name: "Parcels room", floor: "ground", gate: "M", rect: [12, 14, 24, 18], lane: "south" },
  { id: "boiler", name: "Boiler room", floor: "cellar", gate: "M", rect: [12, 4, 24, 14], lane: "cellar" },
  { id: "coal", name: "Coal store", floor: "cellar", gate: "M", rect: [4, 11, 12, 18], lane: "cellar" },
  { id: "cold", name: "Cold store", floor: "cellar", gate: "X", rect: [24, 4, 32, 18], lane: "cellar" },
  { id: "sit", name: "Stationmaster's parlour", floor: "upper", gate: "L", rect: [4, 4, 12, 11], lane: "upper" },
  { id: "bed", name: "Stationmaster's bedroom", floor: "upper", gate: "L", rect: [4, 11, 12, 18], lane: "upper" },
  { id: "gallery", name: "Clock gallery (over the hall)", floor: "upper", gate: "L", rect: [12, 4, 24, 7], lane: "upper" },
  { id: "flatk", name: "Flat kitchen", floor: "upper", gate: "L", rect: [24, 4, 32, 11], lane: "upper" },
  { id: "yard", name: "Goods yard", floor: "ground", gate: "LG", rect: [0, 18, 26, 28], lane: "yard" },
  { id: "shed", name: "Goods shed", floor: "ground", gate: "LG", rect: [26, 18, 36, 28], lane: "yard" },
];
const Z = Object.fromEntries(zones.map((z) => [z.id, z]));

// Passages: [id, zoneA, zoneB, x, z, kind, rideSeconds?]
// kind: door (both bodies, a choke point), gap (mouse only), ramp (both; 0.29 m steps), stair (both),
// drop (one-way A -> B, both bodies), chute (one-way A -> B, mouse only), lift (both, ride),
// dumbwaiter (mouse only, ride), seesaw (both: the raised end reaches B), trapdoor (one-way A -> B,
// both, only while open).
const passages = [
  ["d-plat-ticket", "plat", "ticket", 10.5, 4, "door"],
  ["d-plat-hall-w", "plat", "hall", 14.5, 4, "door"],
  ["d-plat-hall-e", "plat", "hall", 21.5, 4, "door"],
  ["d-plat-cafe", "plat", "cafe", 25.5, 4, "door"],
  ["d-ticket-hall", "ticket", "hall", 12, 9.5, "door"],
  ["g-ticket-hatch", "ticket", "hall", 12, 6.5, "gap"],
  ["d-hall-cafe", "hall", "cafe", 24, 9, "door"],
  ["d-hall-corr", "hall", "corr", 18, 12, "door"],
  ["d-ticket-corr", "ticket", "corr", 11.5, 11, "door"],
  ["d-corr-kitchen", "corr", "kitchen", 24, 13, "door"],
  ["d-cafe-kitchen", "cafe", "kitchen", 27, 11, "door"],
  ["g-cafe-counter", "cafe", "kitchen", 30.5, 11, "gap"],
  // M
  ["o-plat-w", "plat", "plat-w", 4, 2, "door"],
  ["o-plat-e", "plat", "plat-e", 32, 2, "door"],
  ["r-track-w", "plat-w", "track", 1, 0, "ramp"],
  ["r-track-e", "plat-e", "track", 35, 0, "ramp"],
  ["x-drop-1", "plat", "track", 9, 0, "drop"],
  ["x-drop-2", "plat", "track", 27, 0, "drop"],
  ["d-ticket-luggage", "ticket", "luggage", 8, 11, "door"],
  ["d-corr-post", "corr", "post", 15, 14, "door"],
  ["d-luggage-post", "luggage", "post", 12, 16.5, "door"],
  ["d-post-kitchen", "post", "kitchen", 24, 16, "door"],
  ["s-boiler", "corr", "boiler", 22.8, 13, "stair"],
  ["d-boiler-coal", "boiler", "coal", 12, 12.5, "door"],
  ["d-boiler-cold", "boiler", "cold", 24, 9, "door"],
  ["m-lift-gc", "luggage", "coal", 11.2, 11.8, "lift", 9],
  ["m-dumb-gc", "cafe", "cold", 31.2, 10.4, "dumbwaiter", 8],
  ["m-trap", "luggage", "coal", 6.8, 13.8, "trapdoor"],
  ["m-seesaw-track", "track", "plat", 22.5, -0.5, "seesaw"],
  // L
  ["s-flat", "ticket", "sit", 4.6, 7.5, "stair"],
  ["d-sit-bed", "sit", "bed", 8, 11, "door"],
  ["d-sit-gallery", "sit", "gallery", 12, 5.5, "door"],
  ["d-gallery-flatk", "gallery", "flatk", 24, 5.5, "door"],
  ["m-lift-gu", "luggage", "bed", 11.2, 11.8, "lift", 10],
  ["m-dumb-gu", "cafe", "flatk", 31.2, 10.4, "dumbwaiter", 8],
  ["m-chute", "gallery", "post", 16, 6.6, "chute"],
  ["x-gallery-drop", "gallery", "hall", 22.6, 6.8, "drop"],
  // LG
  ["d-luggage-yard", "luggage", "yard", 8, 18, "door"],
  ["d-post-yard", "post", "yard", 18, 18, "door"],
  ["g-kitchen-yard", "kitchen", "shed", 31, 18, "gap"],
  ["d-yard-shed", "yard", "shed", 26, 25, "door"],
  ["m-turntable", "yard", "shed", 26, 26.5, "turntable", 10],
];

// Mechanisms (sketch markers and the design table): [id, kind, tier, zone, x, z, w, d, label]
const mechanisms = [
  ["conveyor", "conveyor", "S", "corr", 12.4, 12.6, 11.2, 0.9, "Parcel conveyor, 8.4 m, 0.8 m/s west (always on)"],
  ["seesaw-plat", "seesaw", "S", "plat", 7.6, 1.6, 2.4, 0.5, "Luggage see-saw: the far end lifts to the canopy beam"],
  ["lift", "lift", "M", "luggage", 10.5, 11.1, 1.4, 1.4, "Luggage lift: cellar, ground (M); upper (L)"],
  ["dumbwaiter", "dumbwaiter", "X", "cafe", 30.9, 10.1, 0.6, 0.6, "Dumbwaiter (mice): cold store, café (L, LG); flat kitchen (L)"],
  ["trapdoor", "trapdoor", "M", "luggage", 6.2, 13.2, 1.2, 1.2, "Trapdoor over the coal heap (lever on the wall)"],
  ["seesaw-track", "seesaw", "M", "track", 21.3, -1.0, 2.4, 0.5, "Track-bed plank: the raised end meets the platform lip"],
  ["chute", "chute", "L", "gallery", 15.7, 6.3, 0.6, 0.6, "Mail chute (mice, one way): gallery to the parcels sacks"],
  ["turntable", "turntable", "LG", "yard", 19, 22.5, 7, 7, "Turntable: the bridge turns 90° every 12 s"],
  ["hoist", "hoist", "LG", "shed", 29, 22, 1, 1, "Swinging crate hoist: shed floor to the shed loft"],
];

// Spots: [id, zone, x, z, kind, quality|null, note]. kind: hide, cheese, hole, spawn.
const spots = [
  ["spawn-seeker", "hall", 18, 10.8, "spawn", null, "Seeker spawn by the hall's south door"],
  // Platform (S)
  ["h-plat-bench-w", "plat", 14, 3.1, "hide", "obvious", "Under the west bench"],
  ["h-plat-bench-e", "plat", 22, 3.1, "hide", "obvious", "Under the east bench"],
  ["h-plat-churns", "plat", 25.5, 1, "hide", "clever", "Among the milk churns"],
  ["h-plat-trolley", "plat", 18, 1.4, "hide", "risky", "On the luggage trolley among the cases"],
  ["h-plat-tub", "plat", 6, 3.2, "hide", "clever", "Flower tub (cactus disguise)"],
  ["h-plat-canopy", "plat", 9, 0.6, "hide", "risky", "Canopy beam (reached by the see-saw)"],
  ["c-plat-bench", "plat", 17, 3, "cheese", null, "Lunch box on the bench"],
  ["hole-west", "plat", 4.3, 0.6, "hole", null, "Hole under the timetable board"],
  // Hall (S, the mid)
  ["h-hall-bench-w", "hall", 15, 6.3, "hide", "obvious", "Under the west bench row"],
  ["h-hall-bench-e", "hall", 21, 9.8, "hide", "obvious", "Under the east bench row"],
  ["h-hall-stove", "hall", 18, 7.2, "hide", "clever", "Behind the stove fender"],
  ["h-hall-lost", "hall", 12.6, 11, "hide", "clever", "Lost-property shelf among the jars"],
  ["h-hall-news", "hall", 23.2, 5, "hide", "risky", "Top of the newspaper stand"],
  ["c-hall-stove", "hall", 18, 8.8, "cheese", null, "Cheese warming on the stove shelf"],
  ["h-hall-palm", "hall", 23, 11, "hide", "clever", "Potted palm by the café door"],
  ["h-hall-umbrella", "hall", 13, 4.8, "hide", "obvious", "Umbrella stand by the platform door"],
  // Ticket office (S)
  ["h-ticket-desk", "ticket", 11, 6.5, "hide", "obvious", "Under the clerk's desk"],
  ["h-ticket-safe", "ticket", 6.2, 5.2, "hide", "clever", "Behind the safe"],
  ["h-ticket-rack", "ticket", 7, 10.5, "hide", "clever", "Ticket rack shelf (book disguise)"],
  ["h-ticket-bin", "ticket", 9, 5, "hide", "obvious", "Behind the waste-paper basket"],
  ["c-ticket-desk", "ticket", 6.5, 7.5, "cheese", null, "Cheese sandwich on the clerk's tray"],
  // Café (S)
  ["h-cafe-table", "cafe", 26, 8.5, "hide", "obvious", "Under a café table"],
  ["h-cafe-counter", "cafe", 30, 6.8, "hide", "clever", "Behind the counter"],
  ["h-cafe-cake", "cafe", 28, 5.4, "hide", "risky", "Cake stand on the counter"],
  ["h-cafe-coats", "cafe", 25, 10.5, "hide", "clever", "Coat rack (slipper disguise under the coats)"],
  ["c-cafe-counter", "cafe", 29, 6, "cheese", null, "Cheese board under the glass"],
  // Café kitchen (S)
  ["h-kit-sacks", "kitchen", 25, 15, "hide", "clever", "Among the flour sacks"],
  ["h-kit-sink", "kitchen", 29, 12, "hide", "obvious", "Under the sink"],
  ["h-kit-larder", "kitchen", 31.5, 14, "hide", "risky", "Larder top shelf (jar disguise)"],
  ["h-kit-range", "kitchen", 27, 17, "hide", "clever", "Beside the range"],
  ["hole-east", "kitchen", 31.7, 17.5, "hole", null, "Hole behind the range"],
  // Staff corridor (S)
  ["h-corr-lockers", "corr", 13, 13.6, "hide", "clever", "Behind the lockers"],
  ["h-corr-boots", "corr", 21.5, 13.6, "hide", "obvious", "Boot rack (slipper disguise)"],
  // M: platform ends, track bed, luggage, parcels, cellar
  ["h-platw-fence", "plat-w", 1, 3.5, "hide", "obvious", "Behind the fence planter"],
  ["h-track-under", "track", 12, -0.4, "hide", "clever", "Under the platform lip"],
  ["h-track-buffer", "track", 35, -2, "hide", "clever", "Behind the buffer stop"],
  ["hole-track", "track", 0.5, -2.5, "hole", null, "Drain hole at the west end of the track bed"],
  ["h-lug-trunks", "luggage", 6, 16.8, "hide", "risky", "On the trunk stack"],
  ["h-lug-cage", "luggage", 9, 16.5, "hide", "obvious", "Under the luggage cage"],
  ["h-lug-cases", "luggage", 4.8, 12, "hide", "clever", "Among the suitcases (book disguise)"],
  ["c-lug-hamper", "luggage", 9, 14.5, "cheese", null, "Picnic hamper on the trunks"],
  ["h-post-sacks", "post", 16, 17, "hide", "clever", "Among the mail sacks (chute landing)"],
  ["h-post-holes", "post", 23.5, 15, "hide", "risky", "Sorting pigeonholes"],
  ["h-post-table", "post", 19, 16, "hide", "obvious", "Under the sorting table"],
  ["c-post-parcel", "post", 20, 15, "cheese", null, "Cheese parcel on the scale"],
  ["h-boil-pipes", "boiler", 14, 6, "hide", "clever", "Behind the boiler pipes"],
  ["h-boil-bin", "boiler", 20, 10, "hide", "obvious", "Behind the coal bin"],
  ["h-boil-gauge", "boiler", 23, 5, "hide", "risky", "Gauge shelf"],
  ["h-coal-heap", "coal", 6.5, 13.8, "hide", "obvious", "In the coal heap's shadow (trapdoor landing)"],
  ["h-coal-scuttle", "coal", 5, 17, "hide", "clever", "Coal scuttles"],
  ["hole-cellar", "coal", 4.4, 17.6, "hole", null, "Hole in the coal-store wall"],
  ["h-cold-crates", "cold", 27, 15, "hide", "clever", "Among the milk crates"],
  ["h-cold-shelf", "cold", 31.5, 7, "hide", "risky", "Cheese-rack top (jar disguise)"],
  ["c-cold-wheel", "cold", 29, 16, "cheese", null, "Cheese wheel on the rack"],
  // L: the stationmaster's flat and the clock gallery
  ["h-sit-armchair", "sit", 8, 8, "hide", "obvious", "Under the armchair"],
  ["h-bed-under", "bed", 7, 14, "hide", "obvious", "Under the bed"],
  ["h-bed-wardrobe", "bed", 5, 16.8, "hide", "risky", "Wardrobe top"],
  ["h-bed-slippers", "bed", 9.5, 16.5, "hide", "clever", "Slipper rack (slipper disguise)"],
  ["h-flatk-dresser", "flatk", 26, 6, "hide", "clever", "Kitchen dresser (jar disguise)"],
  ["h-gal-clock", "gallery", 18, 4.5, "hide", "clever", "Inside the clock case"],
  ["h-gal-planter", "gallery", 20, 6.7, "hide", "risky", "Rail planter (cactus disguise)"],
  ["c-flatk-dresser", "flatk", 25, 5, "cheese", null, "Cheese on the dresser"],
  ["c-gal-clock", "gallery", 20.5, 5, "cheese", null, "Cheese by the clock works"],
  ["hole-upper", "bed", 4.3, 17.5, "hole", null, "Skirting hole in the bedroom"],
  // LG: the goods yard and shed
  ["h-yard-wagon", "yard", 8, 23.7, "hide", "clever", "Under the wagon"],
  ["h-yard-coal", "yard", 23, 26, "hide", "obvious", "Behind the coal heap"],
  ["h-yard-crates", "yard", 23, 20, "hide", "risky", "Top of the crate stack"],
  ["h-yard-table", "yard", 19, 22.5, "hide", "risky", "On the turntable bridge"],
  ["h-shed-loft", "shed", 33, 22, "hide", "risky", "Shed loft (hoist landing)"],
  ["h-shed-bench", "shed", 31, 24, "hide", "obvious", "Under the workbench"],
  ["c-shed-bench", "shed", 34.5, 27, "cheese", null, "Cheese crate on the potting bench"],
  ["c-yard-coal", "yard", 21, 27.4, "cheese", null, "Cheese on the coal scuttle"],
  ["hole-yard", "yard", 1.5, 27.3, "hole", null, "Hole under the signal box steps"],
];

// The halt is drawn on a 36 m grid and compressed east-west to 27 m (SX), which keeps the lanes
// readable and the floors as dense as grandma-house (20 x 14 m per floor).
const SX = 0.75;
for (const z of zones) z.rect = [z.rect[0] * SX, z.rect[1], z.rect[2] * SX, z.rect[3]];
for (const p of passages) p[3] *= SX;
for (const s of spots) s[2] *= SX;
for (const m of mechanisms) {
  m[4] *= SX;
  if (m[1] !== "turntable" && m[1] !== "lift" && m[1] !== "dumbwaiter" && m[1] !== "trapdoor" && m[1] !== "chute") m[6] *= SX;
}
const WORLD_X = 36 * SX;

// ---- Routing ------------------------------------------------------------------------------------
const DETOUR = 1.15;
const WALK = 3.0; // m/s, both bodies
const CARRY = WALK * 0.75;
// As in the redesign-house-level router: a spot is checked from 1.0 m away, plus 1 / 1.5 / 1 s per
// obvious / clever / risky spot.
const REACH = 1.0;
const INSPECT = { obvious: 1, clever: 1.5, risky: 1 };
const open = (tier) => new Set(zones.filter((z) => OPENS[tier].includes(z.gate)).map((z) => z.id));

// body: "seeker" | "mouse" | "carrier". Edge weights are seconds.
function graph(tier, body) {
  const oz = open(tier);
  const speed = body === "carrier" ? CARRY : WALK;
  const nodes = new Map();
  const edges = new Map();
  const add = (a, b, w, walked) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push([b, w, walked]);
  };
  for (const s of spots) if (oz.has(s[1])) nodes.set(s[0], { x: s[2], z: s[3], zones: [s[1]] });
  for (const [id, a, b, x, z, kind, ride] of passages) {
    if (!oz.has(a) || !oz.has(b)) continue;
    const mouseOnly = kind === "gap" || kind === "chute" || kind === "dumbwaiter";
    if (mouseOnly && body === "seeker") continue;
    if (kind === "trapdoor" && body === "carrier") continue; // needs the lever pulled: not a carry route
    const pa = id + ":a", pb = id + ":b";
    const oneWay = kind === "drop" || kind === "chute" || kind === "trapdoor";
    if (["door", "gap", "ramp"].includes(kind)) {
      nodes.set(id, { x, z, zones: [a, b] });
      continue;
    }
    nodes.set(pa, { x, z, zones: [a] });
    nodes.set(pb, { x, z, zones: [b] });
    // Seconds for the transition itself.
    const t = kind === "stair" ? 6 / speed : kind === "seesaw" ? 3 : ride ? ride : 1;
    add(pa, pb, t, kind === "stair" ? 6 : 0);
    if (!oneWay) add(pb, pa, t, kind === "stair" ? 6 : 0);
  }
  const list = [...nodes.entries()];
  for (let i = 0; i < list.length; i++) {
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      const [ia, na] = list[i];
      const [ib, nb] = list[j];
      if (!na.zones.some((zz) => nb.zones.includes(zz))) continue;
      const d = Math.hypot(na.x - nb.x, na.z - nb.z) * DETOUR;
      add(ia, ib, d / speed, d);
    }
  }
  return { nodes, edges };
}

function dijkstra(g, from) {
  const time = new Map([[from, 0]]);
  const walked = new Map([[from, 0]]);
  const prev = new Map();
  const done = new Set();
  for (;;) {
    let best = null;
    for (const [n, d] of time) if (!done.has(n) && (best === null || d < time.get(best))) best = n;
    if (best === null) return { time, walked, prev };
    done.add(best);
    for (const [m, w, wd] of g.edges.get(best) ?? []) {
      const nd = time.get(best) + w;
      if (nd < (time.get(m) ?? Infinity)) {
        time.set(m, nd);
        walked.set(m, walked.get(best) + wd);
        prev.set(m, best);
      }
    }
  }
}

function pathVia(res, to) {
  const out = [];
  for (let n = to; n !== undefined; n = res.prev.get(n)) out.push(n);
  return out.reverse();
}

function tierMetrics(tier) {
  const oz = open(tier);
  const gs = graph(tier, "seeker");
  const gc = graph(tier, "carrier");
  const gm = graph(tier, "mouse");
  const hides = spots.filter((s) => s[4] === "hide" && oz.has(s[1])).map((s) => s[0]);
  const holes = spots.filter((s) => s[4] === "hole" && oz.has(s[1])).map((s) => s[0]);
  const cheese = spots.filter((s) => s[4] === "cheese" && oz.has(s[1])).map((s) => s[0]);
  // Seeker tour: every open hide spot from the spawn; nearest neighbour by time, improved by 2-opt.
  // A leg ends 1.0 m short of the spot (checked from there), so each leg loses REACH metres.
  const pts = ["spawn-seeker", ...hides];
  const D = new Map(pts.map((p) => [p, dijkstra(gs, p)]));
  const legT = (a, b) => {
    const r = D.get(a);
    const t = r.time.get(b);
    if (!Number.isFinite(t)) throw new Error(`${tier}: seeker cannot reach ${b}`);
    return Math.max(0, t - REACH / WALK);
  };
  const legM = (a, b) => Math.max(0, D.get(a).walked.get(b) - REACH);
  let order = ["spawn-seeker"];
  const left = new Set(hides);
  while (left.size) {
    const at = order[order.length - 1];
    let best = null;
    for (const h of left) if (best === null || legT(at, h) < legT(at, best)) best = h;
    order.push(best);
    left.delete(best);
  }
  const total = (o) => o.slice(1).reduce((a, p, i) => a + legT(o[i], p), 0);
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
  let tourS = total(order);
  const tourM = order.slice(1).reduce((a, p, i) => a + legM(order[i], p), 0);
  tourS += hides.reduce((a, h) => a + INSPECT[spots.find((s) => s[0] === h)[5]], 0);
  // Every hide spot must be reachable by a mouse from the hider spawn (the hall) too.
  const dm = dijkstra(gm, "spawn-seeker");
  const mouseUnreachable = hides.filter((h) => !Number.isFinite(dm.time.get(h)));
  const carries = cheese.map((c) => {
    const d = dijkstra(gc, c);
    const per = holes.map((h) => [h, d.walked.get(h) ?? Infinity, d.time.get(h) ?? Infinity, [...new Set(pathVia(d, h).filter((n) => n.startsWith("m-") || n.startsWith("s-")).map((n) => n.split(":")[0]))]]).sort((a, b) => a[2] - b[2]);
    const path = pathVia(d, per[0][0]).map((n) => ({ ...gc.nodes.get(n) }));
    return { cheese: c, nearest: per[0], per, path };
  });
  const q = { obvious: 0, clever: 0, risky: 0 };
  for (const h of hides) q[spots.find((s) => s[0] === h)[5]]++;
  const area = zones.filter((z) => oz.has(z.id)).reduce((a, z) => a + (z.rect[2] - z.rect[0]) * (z.rect[3] - z.rect[1]), 0);
  const mechs = mechanisms.filter((m) => OPENS[tier].includes(m[2])).map((m) => m[0]);
  return { tier, zones: [...oz], hides: hides.length, q, holes, cheese, carries, tourM, tourS, spare: 1 - tourS / SEEK[tier], area, mechs, mouseUnreachable };
}

// ---- SVG: tier sheets -----------------------------------------------------------------------------
const S = 20; // px per metre
const PAD = 36;
const laneColor = { north: "#d9ecff", mid: "#ffe9c7", west: "#e8f5e1", east: "#f6e3f3", south: "#e6e3f7", flank: "#e4e1dc", upper: "#fff6cf", yard: "#e1f0da", cellar: "#dcdcdc" };
const qColor = { obvious: "#2f9e44", clever: "#1971c2", risky: "#e8590c" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const DEFS = `<defs><marker id="ar" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="#495057" opacity="0.7"/></marker><marker id="arm" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#d6336c"/></marker><pattern id="st" width="12" height="4" patternUnits="userSpaceOnUse"><rect width="12" height="4" fill="#dee2e6"/><line x1="0" y1="4" x2="12" y2="4" stroke="#343a40"/></pattern><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#ffe3e3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#c92a2a" stroke-width="2"/></pattern></defs>`;

function panelFloors(tier) {
  const f = [{ id: "ground", label: "Ground floor y 0, with the track bed y -0.9", zf: ["ground", "track"] }];
  if (tier !== "S") f.push({ id: "cellar", label: "Cellar y -3.0", zf: ["cellar"] });
  if (tier === "L") f.push({ id: "upper", label: "Upper floor y 3.6", zf: ["upper"] });
  return f;
}

function mechMarker(out, X, Y, m, faded) {
  const [id, kind, , , x, z, w, d, label] = m;
  const op = faded ? 0.25 : 1;
  const g = (s) => out.push(`<g opacity="${op}">${s}</g>`);
  if (kind === "conveyor") {
    let s = `<rect x="${X(x)}" y="${Y(z)}" width="${w * S}" height="${d * S}" fill="#ffc9de" stroke="#d6336c"/>`;
    for (let i = x + w - 0.6; i > x + 0.4; i -= 1.4) s += `<line x1="${X(i)}" y1="${Y(z + d / 2)}" x2="${X(i - 0.8)}" y2="${Y(z + d / 2)}" stroke="#d6336c" stroke-width="2" marker-end="url(#arm)"/>`;
    g(s);
  } else if (kind === "seesaw") {
    g(`<rect x="${X(x)}" y="${Y(z)}" width="${w * S}" height="${d * S}" fill="#ffd8a8" stroke="#d9480f"/><path d="M${X(x + w / 2) - 6},${Y(z + d) + 2} L${X(x + w / 2) + 6},${Y(z + d) + 2} L${X(x + w / 2)},${Y(z)} Z" fill="#d9480f"/>`);
  } else if (kind === "lift" || kind === "dumbwaiter") {
    g(`<rect x="${X(x)}" y="${Y(z)}" width="${w * S}" height="${d * S}" fill="#d0ebff" stroke="#1864ab" stroke-width="2"/><text x="${X(x + w / 2)}" y="${Y(z + d / 2) + 5}" text-anchor="middle" font-size="${kind === "lift" ? 16 : 11}" fill="#1864ab">⇅</text>`);
  } else if (kind === "trapdoor") {
    g(`<rect x="${X(x)}" y="${Y(z)}" width="${w * S}" height="${d * S}" fill="url(#hatch)" stroke="#c92a2a" stroke-width="1.5"/>`);
  } else if (kind === "chute") {
    g(`<circle cx="${X(x + w / 2)}" cy="${Y(z + d / 2)}" r="7" fill="#e5dbff" stroke="#7048e8" stroke-width="2"/><text x="${X(x + w / 2)}" y="${Y(z + d / 2) + 4}" text-anchor="middle" font-size="10" fill="#7048e8">↓</text>`);
  } else if (kind === "turntable") {
    const cx = X(x), cy = Y(z), r = (w / 2) * S;
    g(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e9ecef" stroke="#495057" stroke-width="2"/><rect x="${cx - r}" y="${cy - 0.75 * S}" width="${2 * r}" height="${1.5 * S}" fill="#adb5bd" stroke="#343a40" transform="rotate(30 ${cx} ${cy})"/><path d="M${cx + r + 6},${cy - 10} A ${r + 6} ${r + 6} 0 0 1 ${cx + r - 2},${cy + 22}" fill="none" stroke="#495057" stroke-width="2" marker-end="url(#ar)"/>`);
  } else if (kind === "hoist") {
    g(`<path d="M${X(x) - 30},${Y(z) + 10} Q ${X(x)},${Y(z) + 40} ${X(x) + 60},${Y(z)}" fill="none" stroke="#5c940d" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#ar)"/><rect x="${X(x) - 8}" y="${Y(z) + 18}" width="16" height="14" fill="#94d82d" stroke="#5c940d"/>`);
  }
}

function svgTier(tier, m) {
  const oz = new Set(m.zones);
  const floors = panelFloors(tier);
  const minX = 0, maxX = WORLD_X, minZ = -3, maxZ = tier === "LG" ? 28 : 18;
  const panelW = (maxX - minX) * S;
  const panelH = (maxZ - minZ) * S;
  const cols = floors.length;
  const W = PAD * 2 + panelW * cols + (cols - 1) * 30 + 280;
  const legendLines = 30 + m.carries.length;
  const H = Math.max(PAD * 2 + panelH + 70, PAD + 40 + legendLines * 15);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="${PAD}" y="24" font-size="17" font-weight="bold">Branch-Line Halt, tier ${tier}: ${PLAYERS[tier]} players, ${SEEK[tier]} s of seeking (sketch, not geometry)</text>`);
  floors.forEach((fl, fi) => {
    const ox = PAD + fi * (panelW + 30) - minX * S;
    const oy = PAD + 26 - minZ * S;
    const X = (x) => ox + x * S;
    const Y = (z) => oy + z * S;
    out.push(`<text x="${X(minX)}" y="${PAD + 18}" font-size="12" fill="#555">${fl.label}</text>`);
    for (const z of zones) {
      if (!fl.zf.includes(z.floor)) continue;
      if (z.gate === "LG" && tier !== "LG") continue;
      const [x0, z0, x1, z1] = z.rect;
      const isOpen = oz.has(z.id);
      out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="${isOpen ? laneColor[z.lane] : "#f3f3f3"}" stroke="${isOpen ? "#444" : "#ccc"}" stroke-width="${isOpen ? 1.6 : 1}" ${isOpen ? "" : 'stroke-dasharray="4 3"'}/>`);
      out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 13}" fill="${isOpen ? "#222" : "#aaa"}" font-weight="bold">${esc(z.name)}${isOpen ? "" : ` (tier ${z.gate === "M" ? "M+" : z.gate === "X" ? "L and LG" : z.gate})`}</text>`);
    }
    if (fl.id === "ground") {
      const lm = (x0, z0, x1, z1, label, fill = "#b08968") => {
        x0 *= SX;
        x1 *= SX;
        out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="${fill}" opacity="0.5"/>`);
        if (label) out.push(`<text x="${X(x0)}" y="${Y(z1) + 10}" font-size="9" fill="#6b4f3a">${label}</text>`);
      };
      lm(17.4, 7.4, 18.6, 8.6, "stove");
      lm(13.5, 6, 16.5, 6.5, "");
      lm(13.5, 9.5, 16.5, 10, "");
      lm(19.5, 6, 22.5, 6.5, "");
      lm(19.5, 9.5, 22.5, 10, "benches");
      for (const x of [10, 16, 22, 28]) lm(x - 0.15, 3.35, x + 0.15, 3.65, "");
      lm(17, 1, 19, 2, "trolley");
      lm(25, 0.5, 26.2, 1.5, "churns");
      lm(10.5, 5, 12, 8, "desk");
      lm(27, 5, 31, 6, "counter");
      if (oz.has("track")) for (let x = 0.5; x < WORLD_X; x += 1.0) out.push(`<line x1="${X(x)}" y1="${Y(-2.6)}" x2="${X(x)}" y2="${Y(-0.4)}" stroke="#9a8c7a" stroke-width="2" opacity="0.6"/>`);
      if (oz.has("yard")) {
        lm(4, 22.5, 13, 25, "wagon (mice pass underneath)", "#7f5539");
        lm(21, 26.2, 25, 27.9, "coal heap", "#495057");
        lm(0, 25, 3, 28, "signal box", "#868e96");
      }
      const arrow = (x0, z0, x1, z1, label) => {
        x0 *= SX;
        x1 *= SX;
        out.push(`<line x1="${X(x0)}" y1="${Y(z0)}" x2="${X(x1)}" y2="${Y(z1)}" stroke="#495057" stroke-width="2.5" opacity="0.3" marker-end="url(#ar)" marker-start="url(#ar)"/>`);
        out.push(`<text x="${X((x0 + x1) / 2)}" y="${Y((z0 + z1) / 2) + 14}" text-anchor="middle" fill="#495057" font-style="italic">${label}</text>`);
      };
      arrow(5, 2.2, 31, 2.2, "north lane: the platform (long, exposed)");
      arrow(12.5, 8, 23.5, 8, "mid: the waiting hall");
      arrow(12.5, 12.4, 23.5, 12.4, "south lane: the staff corridor");
      if (oz.has("track")) arrow(1, -1.6, 35, -1.6, "flank: the track bed");
    }
    if (fl.id === "upper") {
      out.push(`<rect x="${X(12 * SX)}" y="${Y(7)}" width="${12 * SX * S}" height="${5 * S}" fill="none" stroke="#bbb" stroke-dasharray="2 4"/>`);
      out.push(`<text x="${X(12.3 * SX)}" y="${Y(9.6)}" fill="#999">open to the hall below</text>`);
    }
    // Mechanisms on this floor (faded when their tier is not open).
    for (const mm of mechanisms) {
      const zf = Z[mm[3]].floor;
      if (!fl.zf.includes(zf)) continue;
      if (mm[2] === "LG" && tier !== "LG") continue;
      mechMarker(out, X, Y, mm, !OPENS[tier].includes(mm[2]));
    }
    // Lift and dumbwaiter shafts and the trapdoor landing on lower or upper floors.
    for (const [id, a, b, x, z, kind] of passages) {
      if (!oz.has(a) || !oz.has(b)) continue;
      if (!["lift", "dumbwaiter", "trapdoor", "chute"].includes(kind)) continue;
      if (fl.zf.includes(Z[b].floor) && !fl.zf.includes(Z[a].floor)) {
        const sz = kind === "lift" ? 1.4 : kind === "trapdoor" ? 1.2 : 0.6;
        out.push(`<rect x="${X(x) - (sz / 2) * S}" y="${Y(z) - (sz / 2) * S}" width="${sz * S}" height="${sz * S}" fill="none" stroke="${kind === "trapdoor" ? "#c92a2a" : kind === "chute" ? "#7048e8" : "#1864ab"}" stroke-width="2" stroke-dasharray="3 2"/>`);
        out.push(`<text x="${X(x) + (sz / 2) * S + 3}" y="${Y(z) + 4}" font-size="9" fill="#555">${kind} ${kind === "trapdoor" || kind === "chute" ? "landing" : "stop"}</text>`);
      }
    }
    // Carry routes: dashed lines from each cheese to its nearest hole when both are on this panel.
    for (const c of m.carries) {
      for (let i = 1; i < c.path.length; i++) {
        const a = c.path[i - 1], b = c.path[i];
        const share = a.zones.find((zz) => b.zones.includes(zz));
        if (!share || !fl.zf.includes(Z[share].floor)) continue;
        out.push(`<line x1="${X(a.x)}" y1="${Y(a.z)}" x2="${X(b.x)}" y2="${Y(b.z)}" stroke="#f08c00" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.9"/>`);
      }
    }
    for (const [id, a, b, x, z, kind] of passages) {
      if (!oz.has(a) || !oz.has(b)) continue;
      const fa = Z[a].floor, fb = Z[b].floor;
      if (!(fl.zf.includes(fa) && fl.zf.includes(fb))) {
        if (kind === "stair" && fl.zf.includes(fa)) out.push(`<rect x="${X(x) - 6}" y="${Y(z) - 1.5 * S}" width="12" height="${3 * S}" fill="url(#st)" stroke="#343a40"/><text x="${X(x) + 8}" y="${Y(z)}" font-size="9">stair to ${Z[b].floor}</text>`);
        continue;
      }
      if (kind === "door") out.push(`<rect x="${X(x) - 6}" y="${Y(z) - 6}" width="12" height="12" fill="#fff" stroke="#222" stroke-width="1.4"/>`);
      else if (kind === "gap") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="5" fill="#ae3ec9"/>`);
      else if (kind === "ramp") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="5" fill="#868e96"/>`);
      else if (kind === "drop") out.push(`<path d="M${X(x) - 5},${Y(z) - 4} L${X(x) + 5},${Y(z) - 4} L${X(x)},${Y(z) + 5} Z" fill="#e03131"/>`);
    }
    for (const s of spots) {
      if (!oz.has(s[1])) continue;
      if (!fl.zf.includes(Z[s[1]].floor)) continue;
      const [id, , x, z, kind, q] = s;
      if (kind === "hide") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="5.5" fill="${qColor[q]}" stroke="#fff" stroke-width="1.2"><title>${esc(id)}</title></circle>`);
      if (kind === "cheese") out.push(`<polygon points="${X(x)},${Y(z) - 8} ${X(x) + 8},${Y(z) + 6} ${X(x) - 8},${Y(z) + 6}" fill="#ffd43b" stroke="#a07800"><title>${esc(id)}</title></polygon>`);
      if (kind === "hole") out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="7" fill="#212529"/><circle cx="${X(x)}" cy="${Y(z)}" r="3" fill="#868e96"/>`);
      if (kind === "spawn") out.push(`<rect x="${X(x) - 7}" y="${Y(z) - 7}" width="14" height="14" fill="#c92a2a" transform="rotate(45 ${X(x)} ${Y(z)})"/>`);
    }
  });
  // Legend and metrics.
  const lx = W - 270;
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
  sym(`<path d="M${lx},${ly - 10} L${lx + 10},${ly - 10} L${lx + 5},${ly} Z" fill="#e03131"/>`, "one-way drop");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="10" fill="#c92a2a" transform="rotate(45 ${lx + 5} ${ly - 5})"/>`, "seeker spawn");
  sym(`<rect x="LX" y="${ly - 10}" width="12" height="10" fill="#d0ebff" stroke="#1864ab"/>`, "lift / dumbwaiter (⇅)");
  sym(`<rect x="LX" y="${ly - 9}" width="14" height="7" fill="#ffc9de" stroke="#d6336c"/>`, "conveyor (arrow = belt)");
  sym(`<rect x="LX" y="${ly - 9}" width="14" height="6" fill="#ffd8a8" stroke="#d9480f"/>`, "see-saw");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="10" fill="url(#hatch)" stroke="#c92a2a"/>`, "trapdoor");
  sym(`<circle cx="${lx + 5}" cy="LY" r="5" fill="#e5dbff" stroke="#7048e8"/>`, "mail chute (one way)");
  sym(`<circle cx="${lx + 5}" cy="LY" r="6" fill="#e9ecef" stroke="#495057"/>`, "turntable");
  sym(`<rect x="LX" y="${ly - 10}" width="10" height="9" fill="#94d82d" stroke="#5c940d"/>`, "swinging hoist");
  line("- - -  carry to the nearest hole", 'fill="#f08c00"');
  ly += 8;
  line(`Tier ${tier}`, 'font-weight="bold"');
  line(`floor area ${m.area} m² (all floors)`);
  line(`hide spots ${m.hides}: ${m.q.obvious} obvious, ${m.q.clever} clever, ${m.q.risky} risky`);
  line("mechanisms:");
  for (let i = 0; i < m.mechs.length; i += 3) line(`  ${m.mechs.slice(i, i + 3).join(", ")}`);
  line(`seeker tour ${m.tourM.toFixed(0)} m walked, ${m.tourS.toFixed(0)} s of ${SEEK[tier]} s`);
  line(`spare ${(m.spare * 100).toFixed(0)}% (target 25% or more)`);
  line("carry to the nearest hole (walked):");
  for (const c of m.carries) line(`  ${c.cheese.replace("c-", "")}: ${c.nearest[1].toFixed(1)} m${c.nearest[3].length ? " via " + c.nearest[3].join(", ") : ""}`);
  out.push("</svg>");
  return out.join("\n");
}

// ---- SVG: the mechanisms sheet (side views) -------------------------------------------------------
function svgMechanisms() {
  const W = 1320, H = 900;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="24" y="28" font-size="18" font-weight="bold">Branch-Line Halt: the mechanisms (side views, 40 px per metre, mouse 0.36 m and cat 1.0 m to scale)</text>`);
  const s = 40;
  const mouse = (x, y) => `<rect x="${x - 6}" y="${y - 0.36 * s}" width="13" height="${0.36 * s}" rx="6" fill="#868e96"/>`;
  const cat = (x, y) => `<rect x="${x - 10}" y="${y - 1.0 * s}" width="20" height="${1.0 * s}" rx="9" fill="#e8590c" opacity="0.8"/>`;
  const box = (x, y, title, lines) => {
    out.push(`<rect x="${x}" y="${y}" width="420" height="270" fill="#fff" stroke="#ced4da" rx="6"/>`);
    out.push(`<text x="${x + 12}" y="${y + 20}" font-size="13" font-weight="bold">${esc(title)}</text>`);
    lines.forEach((l, i) => out.push(`<text x="${x + 12}" y="${y + 200 + i * 14}" fill="#495057">${esc(l)}</text>`));
  };
  // 1 Lift
  box(16, 44, "1. Luggage lift (M: cellar-ground; L: + upper)", ["Cage 1.4 x 1.4 m, both bodies. Called by a floor plate", "or the action button; doors shut 1 s before moving.", "0.9 m/s, dwell 4 s at a stop. Triggered: the server", "stores {stop, since}; the pose is a function of time."]);
  {
    const x0 = 60, yb = 44 + 190;
    for (const [lab, y] of [["upper 3.6", 3.6], ["ground 0", 0], ["cellar -3.0", -3]]) {
      const yy = yb - 30 - (y + 3) * 0.6 * s * 0.75;
      out.push(`<line x1="${x0}" y1="${yy}" x2="${x0 + 300}" y2="${yy}" stroke="#adb5bd" stroke-width="3"/><text x="${x0 + 305}" y="${yy + 4}">${lab}</text>`);
    }
    out.push(`<rect x="${x0 + 120}" y="${yb - 30 - (0 + 3) * 0.6 * s * 0.75 - 60}" width="60" height="60" fill="#d0ebff" stroke="#1864ab" stroke-width="2"/>`);
    out.push(`<line x1="${x0 + 150}" y1="${yb - 150}" x2="${x0 + 150}" y2="${yb - 30}" stroke="#1864ab" stroke-dasharray="3 3"/>`);
  }
  // 2 See-saw
  box(450, 44, "2. See-saws (S: platform; M: track bed)", ["Plank 2.4 x 0.5 m on a 0.45 m fulcrum. Stepping on the", "low end does nothing; standing 0.3 s on the high end", "tips it (0.5 s). Ends rest at 0.0 and 0.9 m: the raised", "end reaches the canopy beam / the platform lip."]);
  {
    const cx = 450 + 210, yb = 44 + 170;
    out.push(`<line x1="${cx - 160}" y1="${yb}" x2="${cx + 160}" y2="${yb}" stroke="#adb5bd" stroke-width="3"/>`);
    out.push(`<path d="M${cx - 10},${yb} L${cx + 10},${yb} L${cx},${yb - 0.45 * s} Z" fill="#d9480f"/>`);
    out.push(`<line x1="${cx - 1.2 * s}" y1="${yb}" x2="${cx + 1.2 * s}" y2="${yb - 0.9 * s}" stroke="#d9480f" stroke-width="7"/>`);
    out.push(`<line x1="${cx - 1.2 * s}" y1="${yb - 0.9 * s}" x2="${cx + 1.2 * s}" y2="${yb}" stroke="#d9480f" stroke-width="3" opacity="0.3" stroke-dasharray="5 4"/>`);
    out.push(`<rect x="${cx + 1.2 * s + 4}" y="${yb - 0.9 * s - 6}" width="70" height="6" fill="#868e96"/><text x="${cx + 1.2 * s + 4}" y="${yb - 0.9 * s - 10}">beam / lip</text>`);
    out.push(mouse(cx - 1.0 * s, yb - 0.08 * s));
    out.push(`<text x="${cx - 190}" y="${yb - 110}">collision: 6 boxes, 0.15 m steps (the 0.3 m step-up walks them)</text>`);
  }
  // 3 Conveyor
  box(884, 44, "3. Parcel conveyor (S: the south lane)", ["Belt 8.4 x 0.9 m at 0.45 m, moving west at 0.8 m/s,", "always on (scheduled). Anyone standing on it is carried.", "West: 3.8 m/s; east: 2.2 m/s (carriers 1.45 m/s).", "Static boxes plus a surface velocity: no moving collision."]);
  {
    const x0 = 920, yb = 44 + 160;
    out.push(`<rect x="${x0}" y="${yb - 0.45 * s}" width="340" height="${0.45 * s}" fill="#ffc9de" stroke="#d6336c"/>`);
    for (let i = 0; i < 5; i++) out.push(`<line x1="${x0 + 320 - i * 70}" y1="${yb - 0.45 * s - 6}" x2="${x0 + 280 - i * 70}" y2="${yb - 0.45 * s - 6}" stroke="#d6336c" stroke-width="2" marker-end="url(#arm)"/>`);
    out.push(mouse(x0 + 120, yb - 0.45 * s));
    out.push(cat(x0 + 240, yb - 0.45 * s));
  }
  // 4 Dumbwaiter
  box(16, 330, "4. Dumbwaiter (mice; L and LG: cold store-café; L: + flat kitchen)", ["Box 0.6 x 0.6 x 0.5 m: the cat does not fit. Called by a", "pull-cord plate; 0.8 m/s. A carrier may ride it", "(a carry route), a disguised hider may not (no room).", "The seeker cannot follow: the stair is the long way."]);
  {
    const x0 = 120, yb = 330 + 170;
    out.push(`<rect x="${x0}" y="${yb - 130}" width="34" height="130" fill="none" stroke="#1864ab" stroke-dasharray="3 3"/><rect x="${x0 + 3}" y="${yb - 70}" width="28" height="24" fill="#d0ebff" stroke="#1864ab" stroke-width="2"/>`);
    out.push(mouse(x0 + 17, yb - 46));
  }
  // 5 Trapdoor
  box(450, 330, "5. Trapdoor (M: luggage room over the coal heap)", ["1.2 x 1.2 m. A lever on the wall (both bodies, action", "button) opens it for 3 s, then 25 s cooldown. Anyone on", "it drops 3 m onto the soft heap (no stun). The coal", "store has two exits: the lift and the boiler stair."]);
  {
    const x0 = 520, yb = 330 + 110;
    out.push(`<line x1="${x0}" y1="${yb}" x2="${x0 + 100}" y2="${yb}" stroke="#adb5bd" stroke-width="4"/><line x1="${x0 + 148}" y1="${yb}" x2="${x0 + 260}" y2="${yb}" stroke="#adb5bd" stroke-width="4"/>`);
    out.push(`<line x1="${x0 + 100}" y1="${yb}" x2="${x0 + 100}" y2="${yb + 46}" stroke="#c92a2a" stroke-width="4"/>`);
    out.push(`<path d="M${x0 + 70},${yb + 75} Q ${x0 + 125},${yb + 40} ${x0 + 180},${yb + 75} Z" fill="#495057"/>`);
    out.push(cat(x0 + 125, yb + 20));
    out.push(`<line x1="${x0 + 240}" y1="${yb - 40}" x2="${x0 + 250}" y2="${yb - 10}" stroke="#343a40" stroke-width="3"/><text x="${x0 + 200}" y="${yb - 44}">lever</text>`);
  }
  // 6 Mail chute
  box(884, 330, "6. Mail chute (L: gallery to the parcels sacks)", ["One-way slide for mice, 0.44 m bore: the cat does not", "fit. 4.2 m drop over 5 m; lands on the sacks", "(a step-level surface in a room with three exits).", "Static geometry: a sloped run of boxes, no motion."]);
  {
    const x0 = 950, yb = 330 + 60;
    out.push(`<path d="M${x0},${yb} L${x0 + 220},${yb + 110}" stroke="#7048e8" stroke-width="16" opacity="0.4"/>`);
    out.push(mouse(x0 + 40, yb + 18));
  }
  // 7 Turntable
  box(16, 616, "7. Turntable (LG: the goods yard)", ["Disc 7 m in a 0.9 m pit; the 1.5 m bridge turns 90° in", "3 s every 12 s (scheduled). Aligned, it links the yard,", "the shed ramp and the pit steps; turning, the riders are", "carried round. Bridge = 9 boxes along its axis per pose."]);
  {
    const cx = 220, cy = 616 + 110, r = 70;
    out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e9ecef" stroke="#495057" stroke-width="2"/>`);
    for (let i = -4; i <= 4; i++) {
      const a = Math.PI / 6;
      const px = cx + Math.cos(a) * i * 15.5, py = cy + Math.sin(a) * i * 15.5;
      out.push(`<rect x="${px - 9}" y="${py - 9}" width="18" height="18" fill="#adb5bd" stroke="#343a40"/>`);
    }
    out.push(`<text x="${cx + r + 10}" y="${cy}">AABB chain at 30°</text>`);
  }
  // 8 Hoist
  box(450, 616, "8. Swinging crate hoist (LG: goods shed)", ["A 0.8 m crate on a rope swings between the shed floor", "and the 1.6 m loft every 8 s (scheduled pendulum,", "translation only: the crate box never rotates). Mice ride", "it up; the cat reaches the loft by the ladder."]);
  {
    const x0 = 560, y0 = 616 + 50;
    out.push(`<line x1="${x0 + 100}" y1="${y0}" x2="${x0 + 40}" y2="${y0 + 100}" stroke="#5c940d" stroke-width="2"/><path d="M${x0 + 20},${y0 + 110} Q ${x0 + 100},${y0 + 150} ${x0 + 200},${y0 + 70}" fill="none" stroke="#5c940d" stroke-dasharray="4 3" marker-end="url(#ar)"/>`);
    out.push(`<rect x="${x0 + 24}" y="${y0 + 100}" width="32" height="26" fill="#94d82d" stroke="#5c940d"/>`);
    out.push(`<rect x="${x0 + 200}" y="${y0 + 64}" width="100" height="6" fill="#868e96"/><text x="${x0 + 220}" y="${y0 + 58}">loft 1.6 m</text>`);
  }
  // 9 Summary
  box(884, 616, "Who can use what", ["Cat: lift, conveyor, see-saws, trapdoor (falls), turntable.", "Mouse: all; mouse only: dumbwaiter, chute, hoist.", "Carrier: lift, dumbwaiter, conveyor, turntable, chute.", "Ghost: flies through all; pranks only rattle them."]);
  out.push("</svg>");
  return out.join("\n");
}

// ---- SVG: alternative settings (overview sketches) ------------------------------------------------
function svgOption(title, pitch, rooms, notes, w, h) {
  const s = 17;
  const W = PAD * 2 + w * s + 330;
  const H = Math.max(PAD * 2 + (h - Math.min(0, ...rooms.map((r) => r[2]))) * s + 40, 120 + pitch.length * 15);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="${PAD}" y="24" font-size="17" font-weight="bold">${esc(title)}</text>`);
  const zMin = Math.min(0, ...rooms.map((r) => r[2]));
  const X = (x) => PAD + x * s;
  const Y = (z) => PAD + 20 + (z - zMin) * s;
  for (const [name, x0, z0, x1, z1, lane, tier] of rooms) {
    out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * s}" height="${(z1 - z0) * s}" fill="${laneColor[lane]}" stroke="#444" stroke-width="1.4"/>`);
    out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 13}" font-weight="bold">${esc(name)}</text>`);
    out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 26}" fill="#666">tier ${tier}</text>`);
  }
  for (const [x, z, label, color] of notes) {
    out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="7" fill="${color}" stroke="#fff"/><text x="${X(x) + 10}" y="${Y(z) + 4}" font-size="10">${esc(label)}</text>`);
  }
  let ly = PAD + 30;
  const lx = W - 320;
  for (const p of pitch) {
    out.push(`<text x="${lx}" y="${ly}">${esc(p)}</text>`);
    ly += 15;
  }
  out.push("</svg>");
  return out.join("\n");
}

const sandstone = svgOption(
  "Option B: Sandstone Hill Town (overview, terraces seen from above)",
  [
    "Pitch: a sun-baked southern hill town at mouse scale.",
    "Three terraces stepped up a slope; lanes are the",
    "lower street, the market square (mid) and the upper",
    "rooftop walk, joined by stairs and alleys.",
    "Mechanics: a well bucket (lift) from the square to the",
    "cistern; a water wheel (rotating platform) on the",
    "aqueduct; awning see-saws at the stalls; a laundry",
    "pulley line between the terraces; a grain chute.",
    "Floors: cistern, street, square, rooftops, bell tower.",
    "For: open and sunny, very different from the house.",
    "Against: mostly outdoors (sky, wide sightlines, more",
    "art: facades, awnings, sky); weaker rooms for hiding;",
    "a new outdoor lighting set; heavier on phones.",
  ],
  [
    ["Lower street", 0, 16, 34, 22, "south", "S"],
    ["Market square (well)", 8, 8, 26, 16, "mid", "S"],
    ["Potter's yard", 0, 8, 8, 16, "west", "S"],
    ["Bakery court", 26, 8, 34, 16, "east", "S"],
    ["Rooftop walk", 0, 2, 34, 8, "north", "M"],
    ["Cistern (under the square)", 10, 22, 24, 27, "cellar", "M"],
    ["Bell tower and aqueduct", 0, -4, 34, 2, "upper", "L / LG"],
  ],
  [
    [17, 12, "well bucket (lift to the cistern)", "#1864ab"],
    [30, -1, "water wheel (rotating)", "#495057"],
    [12, 14, "awning see-saw", "#d9480f"],
    [5, 5, "laundry pulley line", "#5c940d"],
    [24, 19, "grain chute", "#7048e8"],
  ],
  34,
  31,
);
const clockworks = svgOption(
  "Option C: The Clockmaker's Workshop (overview, floors stacked left to right)",
  [
    "Pitch: an old clock-and-toy workshop in a narrow",
    "town house, four floors round a tall stairwell.",
    "Lanes: the front shop, the workbench room (mid)",
    "and the back stair; the stairwell is the vertical mid.",
    "Mechanics: a counterweight lift (the clock weights),",
    "turning gears as rotating platforms, a pendulum",
    "swing, a toy train loop (conveyor), a cuckoo trapdoor.",
    "For: the richest mechanics; compact and vertical.",
    "Against: everything moves (hard to validate and to",
    "read on a phone); gears and pendulum collide in",
    "rotation, which our box physics does not model;",
    "close to the house's indoor rooms in mood.",
  ],
  [
    ["Front shop", 0, 0, 12, 6, "north", "S"],
    ["Workbench room", 0, 6, 12, 12, "mid", "S"],
    ["Back stair", 0, 12, 12, 15, "south", "S"],
    ["Toy room (1st)", 14, 0, 26, 12, "upper", "M"],
    ["Gear loft (2nd)", 28, 0, 40, 12, "upper", "L"],
    ["Cellar store", 14, 13, 26, 18, "cellar", "M"],
  ],
  [
    [6, 9, "counterweight lift", "#1864ab"],
    [34, 6, "gear platforms (rotating)", "#495057"],
    [20, 6, "toy train loop (conveyor)", "#d6336c"],
    [37, 10, "pendulum swing", "#5c940d"],
    [10, 3, "cuckoo trapdoor", "#c92a2a"],
  ],
  40,
  18,
);

// ---- Output -------------------------------------------------------------------------------------
const metrics = TIERS.map(tierMetrics);
const files = {
  "halt-tier-S.svg": svgTier("S", metrics[0]),
  "halt-tier-M.svg": svgTier("M", metrics[1]),
  "halt-tier-L.svg": svgTier("L", metrics[2]),
  "halt-tier-LG.svg": svgTier("LG", metrics[3]),
  "halt-mechanisms.svg": svgMechanisms(),
  "option-b-sandstone-town.svg": sandstone,
  "option-c-clockmakers-workshop.svg": clockworks,
};
for (const f of readdirSync(mapsDir)) if (f.endsWith(".svg") && !(f in files)) writeFileSync(join(mapsDir, f), ""); // stale files are emptied
for (const [f, svg] of Object.entries(files)) writeFileSync(join(mapsDir, f), svg);

const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : "none");
const md = [
  "# Branch-Line Halt: sketch metrics",
  "",
  "Generated by `layout/gen-plan.mjs` from the sketch model (rectangles, passage points, a 1.15",
  `detour factor). The seeker tour visits every open hide spot from the`,
  `spawn at ${WALK} m/s, checked from ${REACH} m away plus 1 / 1.5 / 1 s per obvious / clever / risky`,
  "spot (the redesign-house-level router's model), nearest neighbour improved by 2-opt, riding the lift (average wait plus travel) and",
  "using the see-saws and stairs but no mouse-only passage. Carries are mouse routes at 75% speed",
  "with no jump; they may ride the lift, the dumbwaiter, the conveyor and the turntable and slide",
  "the chute, but not use the trapdoor. The carry length counts walked metres only.",
  "",
  "| tier | players | seek | floor area | hide spots (obv/clev/risky) | mechanisms | seeker tour | spare | carry to the nearest hole |",
  "|---|---|---|---|---|---|---|---|---|",
  ...metrics.map((m) => `| ${m.tier} | ${PLAYERS[m.tier]} | ${SEEK[m.tier]} s | ${m.area} m² | ${m.hides} (${m.q.obvious}/${m.q.clever}/${m.q.risky}) | ${m.mechs.length} | ${m.tourM.toFixed(0)} m, ${m.tourS.toFixed(0)} s | ${(m.spare * 100).toFixed(0)}% | ${Math.min(...m.carries.map((c) => c.nearest[1])).toFixed(1)}-${Math.max(...m.carries.map((c) => c.nearest[1])).toFixed(1)} m |`),
  "",
  ...metrics.flatMap((m) => (m.mouseUnreachable.length ? [`**${m.tier}: hide spots a mouse cannot reach: ${m.mouseUnreachable.join(", ")}**`, ""] : [])),
  "## Carries per tier",
  "",
  ...metrics.flatMap((m) => [
    `### ${m.tier}`,
    "",
    "| cheese | nearest hole | walked | seconds | rides | other holes (walked m) |",
    "|---|---|---|---|---|---|",
    ...m.carries.map((c) => `| ${c.cheese} | ${c.nearest[0]} | ${fmt(c.nearest[1])} m | ${fmt(c.nearest[2])} | ${c.nearest[3].join(", ") || "-"} | ${c.per.slice(1).map(([h, d]) => `${h} ${fmt(d)}`).join(", ")} |`),
    "",
  ]),
];
writeFileSync(join(here, "metrics.md"), md.join("\n") + "\n");
for (const m of metrics) console.log(m.tier, `area ${m.area}`, `hides ${m.hides}`, `tour ${m.tourM.toFixed(0)} m ${m.tourS.toFixed(0)} s`, `spare ${(m.spare * 100).toFixed(0)}%`, m.mouseUnreachable.length ? `UNREACHABLE ${m.mouseUnreachable}` : "", "\n   ", m.carries.map((c) => `${c.cheese}->${c.nearest[0]} ${fmt(c.nearest[1])}m ${c.nearest[3].join("+")}`).join("; "));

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
