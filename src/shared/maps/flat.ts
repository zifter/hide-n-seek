// «Квартира», the flat (rebuild-on-babylon D9, spec game-map): one floor of 14 x 10 m with a living
// room (south-west), a kitchen (south-east) and a hall along the north side. Furniture is at people
// scale (tables 0.77 m, chair seats 0.46 m) for a 0.36 m mouse and a 1 m cat. Two climbing chains:
// floor → kitchen chair → kitchen table, and floor → sofa seat → sofa back → wall shelf.
//
// Every visible piece is a placement with an asset id; its boxes are its collision and its
// placeholder until the asset's GLB is accepted (design D6). Assets face +z in their own frame
// (assets/README.md); `quarter` turns them to face into the room.
import { MapBuilder, tableBoxes, type LocalBox } from "./build";
import type { Vec3 } from "../geom";
import type { MapDef } from "./types";

const W = 14; // x
const D = 10; // z
const H = 2.6; // wall height
const T = 0.1; // wall thickness
const DOOR_H = 2.1;

const m = new MapBuilder();

// ---- Room kit: floor and walls ---------------------------------------------------------------
// Walls stand outside the 0..14 x 0..10 interior (outer) or straddle the room borders (inner).
m.box("floor", -T, -0.1, -T, W + T, 0, D + T, "floor");
m.placements.push({ slot: "floor", asset: "flat/floor", class: "roomkit", pos: [W / 2, 0, D / 2], yaw: 0, color: 0xb09878, castsShadow: false });
m.placements.push({ slot: "walls", asset: "flat/walls", class: "roomkit", pos: [W / 2, 0, D / 2], yaw: 0, color: 0xe9dcc3, castsShadow: false });
const wall = (x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = H) => m.box("wall", x0, y0, z0, x1, y1, z1, "walls");
wall(-T, -T, W + T, 0); // south
wall(-T, D, W + T, D + T); // north
wall(-T, 0, 0, D); // west
wall(W, 0, W + T, D); // east
// Living | kitchen at x = 8, a doorway at z 0.8..1.8.
wall(8 - T / 2, 0, 8 + T / 2, 0.8);
wall(8 - T / 2, 1.8, 8 + T / 2, 6);
wall(8 - T / 2, 0.8, 8 + T / 2, 1.8, DOOR_H, H);
// Rooms | hall at z = 6, doorways at x 3..4 (living) and 10..11 (kitchen).
wall(0, 6 - T / 2, 3, 6 + T / 2);
wall(4, 6 - T / 2, 10, 6 + T / 2);
wall(11, 6 - T / 2, W, 6 + T / 2);
wall(3, 6 - T / 2, 4, 6 + T / 2, DOOR_H, H);
wall(10, 6 - T / 2, 11, 6 + T / 2, DOOR_H, H);

// ---- Living room (x 0..8, z 0..6) -------------------------------------------------------------
// Sofa against the south wall, facing north: seat 0.45, back 0.9, arms 0.65.
const sofa: LocalBox[] = [
  [-1.2, 0, -0.5, 1.2, 0.45, 0.5],
  [-1.2, 0.45, -0.5, 1.2, 0.9, -0.25],
  [-1.2, 0.45, -0.25, -1.0, 0.65, 0.5],
  [1.0, 0.45, -0.25, 1.2, 0.65, 0.5],
];
m.piece("sofa", "flat/sofa", "large", [3.2, 0, 0.5], 0, 0x5f7a8c, sofa);
// Wall shelf east of the sofa, reached by a jump from the sofa back.
m.piece("shelf", "flat/wall-shelf", "large", [5.0, 0, 0.15], 0, 0x8a6a48, [[-0.5, 1.3, -0.15, 0.5, 1.35, 0.15]]);
// Coffee table: a mouse fits under it (0.40 m), the cat does not.
m.piece("coffee-table", "flat/coffee-table", "large", [3.2, 0, 1.9], 0, 0x7b5a3c, tableBoxes(1.2, 0.6, 0.45, 0.05, 0.05));
// Armchair west of the doorway to the kitchen, facing west.
const armchair: LocalBox[] = [
  [-0.45, 0, -0.45, 0.45, 0.45, 0.45],
  [-0.45, 0.45, -0.45, 0.45, 0.95, -0.25],
];
m.piece("armchair", "flat/armchair", "large", [6.4, 0, 3.4], 3, 0x8c5f5f, armchair);
// TV stand with the TV on the west wall.
m.piece("tv-stand", "flat/tv-stand", "large", [0.3, 0, 3.0], 1, 0x4a4038, [[-1.0, 0, -0.25, 1.0, 0.5, 0.25]]);
m.piece("tv", "flat/tv", "large", [0.2, 0.5, 3.0], 1, 0x1e1e22, [[-0.6, 0, -0.04, 0.6, 0.7, 0.04]]);
// Bookcase against the west side of the living | kitchen wall.
m.piece("bookcase", "flat/bookcase", "large", [7.65, 0, 4.9], 3, 0x6b4f35, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
// Potted plant in the north-west corner.
m.piece("plant", "flat/plant", "small", [0.5, 0, 5.4], 0, 0x4f7a3a, [[-0.22, 0, -0.22, 0.22, 0.6, 0.22]]);

// ---- Kitchen (x 8..14, z 0..6) --------------------------------------------------------------
// Counter along the east wall with the stove in it, and wall cabinets above.
m.piece("counter", "flat/counter", "large", [13.55, 0, 1.0], 3, 0xb8a58a, [[-1.0, 0, -0.35, 1.0, 0.9, 0.35]]);
m.piece("stove", "flat/stove", "large", [13.55, 0, 2.4], 3, 0xd8d8d0, [[-0.4, 0, -0.35, 0.4, 0.9, 0.35]]);
m.piece("counter-2", "flat/counter-short", "large", [13.55, 0, 3.4], 3, 0xb8a58a, [[-0.6, 0, -0.35, 0.6, 0.9, 0.35]]);
m.piece("cabinets", "flat/wall-cabinets", "large", [13.8, 1.5, 2.0], 3, 0xa8957a, [[-2.0, 0, -0.18, 2.0, 0.7, 0.18]]);
m.piece("fridge", "flat/fridge", "large", [13.6, 0, 5.2], 3, 0xe8e8e8, [[-0.4, 0, -0.35, 0.4, 1.8, 0.35]]);
// A stool by the counter: floor → stool → counter top.
m.piece("stool", "flat/stool", "large", [12.6, 0, 1.0], 0, 0x7b5a3c, tableBoxes(0.36, 0.36, 0.6, 0.05, 0.05));
// Table and two chairs (chair seat 0.46, table top 0.77).
m.piece("kitchen-table", "flat/kitchen-table", "large", [10.8, 0, 2.5], 0, 0x9b7448, tableBoxes(1.6, 1.0, 0.77));
const chair: LocalBox[] = [...tableBoxes(0.45, 0.45, 0.46, 0.04, 0.04), [-0.225, 0.46, -0.225, 0.225, 0.95, -0.185]];
m.piece("chair-w", "flat/chair", "large", [9.6, 0, 2.5], 1, 0x9b7448, chair);
m.piece("chair-e", "flat/chair", "large", [12.0, 0, 2.5], 3, 0x9b7448, chair);
m.piece("bin", "flat/bin", "small", [8.4, 0, 0.4], 0, 0x6f7f6a, [[-0.2, 0, -0.2, 0.2, 0.5, 0.2]]);

// ---- Hall (x 0..14, z 6..10) ----------------------------------------------------------------
m.piece("shoe-rack", "flat/shoe-rack", "large", [1.2, 0, 9.75], 2, 0x7a6450, [[-0.6, 0, -0.15, 0.6, 0.4, 0.15]]);
m.piece("wardrobe", "flat/wardrobe", "large", [5.9, 0, 9.7], 2, 0x6b4f35, [[-0.9, 0, -0.3, 0.9, 2.2, 0.3]]);
// Bench with a mouse-sized space under it (0.40 m).
m.piece("bench", "flat/bench", "large", [11.7, 0, 9.65], 2, 0x8a6a48, tableBoxes(1.4, 0.4, 0.45, 0.05, 0.05));
m.piece("coat-stand", "flat/coat-stand", "large", [13.6, 0, 9.6], 0, 0x4a4038, [[-0.06, 0, -0.06, 0.06, 1.8, 0.06]]);
m.piece("washer", "flat/washer", "large", [8.6, 0, 9.7], 2, 0xdedede, [[-0.3, 0, -0.3, 0.3, 0.85, 0.3]]);

export const FLAT: MapDef = {
  id: "flat",
  version: 1,
  // The bottom of the bounds is the floor: nothing walks or falls below it.
  bounds: { min: [0, 0, 0], max: [W, H, D] },
  boxes: m.boxes,
  placements: m.placements,
  // The two south windows of the room kit, between their curtains, as panes around the glazing bars.
  windows: [3.15, 10.92].flatMap((x) =>
    [[-0.98, -0.47], [-0.42, 0.42], [0.47, 0.98]].flatMap(([a, b]) =>
      [[0.98, 1.725], [1.767, 2.29]].map(([y0, y1]) => ({ min: [x + a!, y0!, -T - 0.01] as Vec3, max: [x + b!, y1!, 0.01] as Vec3 })),
    ),
  ),
  rooms: [
    { id: "living", min: [0, 0, 0], max: [8, H, 6] },
    { id: "kitchen", min: [8, 0, 0], max: [W, H, 6] },
    { id: "hall", min: [0, 0, 6], max: [W, H, D] },
  ],
  catSpawn: { pos: [7, 0, 8], yaw: -Math.PI / 2 },
  mouseSpawns: [
    [1.5, 0, 1.5],
    [5.5, 0, 1.5],
    [2.0, 0, 4.5],
    [5.0, 0, 5.0],
    [9.0, 0, 1.0],
    [9.5, 0, 4.8],
    [12.0, 0, 4.5],
    [2.5, 0, 8.0],
    [11.0, 0, 8.0],
    [4.0, 0, 3.4],
  ],
  hidingSpots: [
    { id: "under-coffee-table", room: "living", kind: "under", pos: [3.2, 0, 1.9], near: "L-sofa" },
    { id: "on-shelf", room: "living", kind: "on", pos: [5.1, 1.35, 0.15], near: "L-shelf" },
    { id: "behind-tv-stand", room: "living", kind: "behind", pos: [0.3, 0, 4.25], near: "L-nw" },
    { id: "beside-bookcase", room: "living", kind: "behind", pos: [7.6, 0, 3.75], near: "L-e" },
    { id: "behind-armchair", room: "living", kind: "behind", pos: [7.2, 0, 3.4], near: "L-e" },
    { id: "under-kitchen-table", room: "kitchen", kind: "under", pos: [10.8, 0, 2.5], near: "K-mid" },
    { id: "beside-fridge", room: "kitchen", kind: "behind", pos: [13.6, 0, 4.45], near: "K-ne" },
    { id: "beside-bin", room: "kitchen", kind: "behind", pos: [8.4, 0, 0.85], near: "K-door-w" },
    { id: "under-bench", room: "hall", kind: "under", pos: [11.7, 0, 9.65], near: "H-bench" },
    { id: "beside-washer", room: "hall", kind: "behind", pos: [9.15, 0, 9.75], near: "H-washer" },
    { id: "beside-wardrobe", room: "hall", kind: "behind", pos: [4.75, 0, 9.75], near: "H-wardrobe" },
  ],
  cheeseSpots: [
    { id: "kitchen-table", pos: [10.8, 0.77, 2.3], near: "K-table" },
    { id: "counter", pos: [13.55, 0.9, 1.2], near: "K-counter" },
    { id: "shelf", pos: [4.8, 1.35, 0.15], near: "L-shelf" },
    { id: "armchair", pos: [6.4, 0.45, 3.2], near: "L-armchair" },
  ],
  mouseHoles: [
    { id: "hall-west", pos: [0.15, 0, 8.4], near: "H-west" },
    { id: "hall-east", pos: [13.85, 0, 7.6], near: "H-east" },
  ],
  waypoints: [
    // Living room floor.
    { id: "L-sw", pos: [1.5, 0, 1.6] },
    { id: "L-sofa", pos: [3.2, 0, 1.25] },
    { id: "L-mid", pos: [3.5, 0, 3.4] },
    { id: "L-se", pos: [6.9, 0, 1.3] },
    { id: "L-e", pos: [7.3, 0, 2.6] },
    { id: "L-armchair-front", pos: [5.25, 0, 3.4] },
    { id: "L-armchair", pos: [6.3, 0.45, 3.4] },
    { id: "L-ne", pos: [5.5, 0, 4.8] },
    { id: "L-door", pos: [3.5, 0, 5.3] },
    { id: "L-nw", pos: [1.2, 0, 4.6] },
    // Sofa and shelf.
    { id: "L-seat", pos: [3.6, 0.45, 0.6] },
    { id: "L-back", pos: [3.9, 0.9, 0.17] },
    { id: "L-shelf", pos: [5.0, 1.35, 0.17] },
    // Kitchen floor.
    { id: "K-door-w", pos: [8.8, 0, 1.3] },
    { id: "K-sw", pos: [9.6, 0, 1.2] },
    { id: "K-mid", pos: [10.8, 0, 4.0] },
    { id: "K-w", pos: [8.7, 0, 3.8] },
    { id: "K-se", pos: [12.7, 0, 1.6] },
    { id: "K-ne", pos: [12.7, 0, 4.6] },
    { id: "K-door", pos: [10.5, 0, 5.3] },
    { id: "K-chair-front", pos: [9.6, 0, 1.8] },
    // Kitchen climbing.
    { id: "K-chair", pos: [9.6, 0.46, 2.5] },
    { id: "K-table", pos: [10.3, 0.77, 2.5] },
    { id: "K-stool-front", pos: [11.6, 0, 1.0] },
    { id: "K-stool", pos: [12.6, 0.6, 1.0] },
    { id: "K-counter", pos: [13.45, 0.9, 1.0] },
    // Hall.
    { id: "H-living", pos: [3.5, 0, 6.8] },
    { id: "H-west", pos: [1.0, 0, 8.4] },
    { id: "H-mid", pos: [7.0, 0, 8.0] },
    { id: "H-kitchen", pos: [10.5, 0, 6.8] },
    { id: "H-east", pos: [13.0, 0, 7.8] },
    { id: "H-bench", pos: [11.7, 0, 8.9] },
    { id: "H-washer", pos: [9.3, 0, 8.8] },
    { id: "H-wardrobe", pos: [4.6, 0, 8.7] },
  ],
  links: [
    // Living room.
    { a: "L-sw", b: "L-sofa", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-sw", b: "L-nw", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-sofa", b: "L-se", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-sofa", b: "L-mid", bodies: ["mouse", "carrier"] },
    { a: "L-mid", b: "L-se", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-mid", b: "L-ne", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-mid", b: "L-nw", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-mid", b: "L-door", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-ne", b: "L-door", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-se", b: "L-e", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-mid", b: "L-armchair-front", bodies: ["mouse", "carrier", "cat"] },
    { a: "L-armchair-front", b: "L-armchair", bodies: ["mouse"], jump: true },
    { a: "L-armchair", b: "L-armchair-front", bodies: ["mouse", "carrier"], drop: true },
    // Sofa and shelf: up with jumps, down by walking off the edge (drops).
    { a: "L-sofa", b: "L-seat", bodies: ["mouse"], jump: true },
    { a: "L-seat", b: "L-back", bodies: ["mouse"], jump: true },
    { a: "L-back", b: "L-shelf", bodies: ["mouse"], jump: true },
    { a: "L-seat", b: "L-sofa", bodies: ["mouse", "carrier"], drop: true },
    { a: "L-shelf", b: "L-se", bodies: ["mouse", "carrier"], drop: true },
    // Living | kitchen doorway.
    { a: "L-se", b: "K-door-w", bodies: ["mouse", "carrier", "cat"] },
    // Kitchen.
    { a: "K-door-w", b: "K-sw", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-door-w", b: "K-w", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-w", b: "K-mid", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-sw", b: "K-chair-front", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-sw", b: "K-se", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-sw", b: "K-stool-front", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-mid", b: "K-ne", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-mid", b: "K-door", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-se", b: "K-ne", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-ne", b: "K-door", bodies: ["mouse", "carrier", "cat"] },
    // Kitchen climbing.
    { a: "K-chair-front", b: "K-chair", bodies: ["mouse"], jump: true },
    { a: "K-chair", b: "K-table", bodies: ["mouse"], jump: true },
    { a: "K-chair", b: "K-chair-front", bodies: ["mouse", "carrier"], drop: true },
    { a: "K-table", b: "K-mid", bodies: ["mouse", "carrier"], drop: true },
    { a: "K-stool-front", b: "K-stool", bodies: ["mouse"], jump: true },
    { a: "K-stool", b: "K-counter", bodies: ["mouse"], jump: true },
    { a: "K-counter", b: "K-se", bodies: ["mouse", "carrier"], drop: true },
    // Doorways to the hall.
    { a: "L-door", b: "H-living", bodies: ["mouse", "carrier", "cat"] },
    { a: "K-door", b: "H-kitchen", bodies: ["mouse", "carrier", "cat"] },
    // Hall.
    { a: "H-living", b: "H-west", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-living", b: "H-mid", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-mid", b: "H-kitchen", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-kitchen", b: "H-east", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-kitchen", b: "H-bench", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-bench", b: "H-east", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-mid", b: "H-washer", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-living", b: "H-wardrobe", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-wardrobe", b: "H-mid", bodies: ["mouse", "carrier", "cat"] },
    { a: "H-washer", b: "H-kitchen", bodies: ["mouse", "carrier", "cat"] },
  ],
};
