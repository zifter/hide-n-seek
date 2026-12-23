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

// Fixed dressing. Keep cheese targets and approaches clear. Small objects use the
// measured local footprint including handles, stems, covers and bookmarks.
const decor = {
  mug: [-.102, 0, -.102, .174, .201, .102],
  teapot: [-.229, 0, -.14, .208, .286, .14],
  bowl: [-.186, 0, -.186, .186, .14, .186],
  apple: [-.085, 0, -.085, .085, .179, .085],
  pear: [-.085, 0, -.085, .085, .233, .085],
  jar: [-.108, 0, -.108, .108, .285, .116],
  bottle: [-.074, 0, -.074, .074, .387, .074],
  book: [-.134, 0, -.172, .127, .096, .194],
  vase: [-.109, 0, -.109, .109, .37, .109],
  cactus: [-.104, 0, -.097, .105, .403, .097],
  lamp: [-.169, 0, -.169, .169, .526, .169],
  picture: [-.176, 0, -.109, .176, .296, .061],
  pillow: [-.208, 0, -.197, .208, .206, .197],
  slipper: [-.083, 0, -.164, .083, .166, .164],
  basket: [-.189, 0, -.14, .189, .247, .141],
  clock: [-.145, 0, -.052, .145, .319, .067],
  radio: [-.19, 0, -.075, .19, .286, .10],
  plant: [-.22, 0, -.22, .22, .6, .22],
} satisfies Record<string, LocalBox>;
function dress(slot: string, id: keyof typeof decor, x: number, y: number, z: number, turn: 0|1|2|3 = 0) {
  m.piece(slot, `flat/${id}`, "small", [x,y,z], turn, 0xba8649, [decor[id]]);
}

dress("novel","book",3.41,.45,1.92);
dress("bud-vase","vase",2.84,.45,1.96);
dress("sofa-cushion","pillow",2.5,.45,.53);
dress("tv-lamp","lamp",.31,.5,3.8,1);
dress("tv-print","picture",.34,.5,2.25,1);
dress("shelf-cactus","cactus",5.38,1.35,.17);

dress("tea","mug",11.36,.77,2.21);
dress("pot","teapot",11.27,.77,2.78);
dress("bowl","bowl",10.84,.77,2.78);
dress("apple","apple",13.47,.9,1.76);
dress("pear","pear",13.66,.9,1.85);
dress("jam","jar",13.52,.9,.42,3);
dress("oil","bottle",13.65,.9,3.78,3);
dress("spices","jar",13.42,.9,3.59,3);

// A low console and a library on the hall's bare south side leave the centre open.
m.piece("hall-console", "flat/tv-stand", "large", [6.8,0,6.36], 0, 0x684936, [[-1,0,-.25,1,.5,.25]]);
m.piece("hall-library", "flat/bookcase", "large", [12.73,0,6.36], 0, 0x6b4f35, [[-.9,0,-.25,.9,1.9,.25]]);
dress("console-lamp","lamp",6.06,.5,6.38);
dress("family-print","picture",6.55,.5,6.4);
dress("console-basket","basket",7.44,.5,6.38);
dress("hall-plant","plant",5.32,0,6.41);
dress("hall-clock","clock",11.17,.45,9.64,2);
dress("hall-radio","radio",12.12,.45,9.65,2);
dress("slipper-left","slipper",1.17,0,9.26,2);
dress("slipper-right","slipper",1.39,0,9.21,2);
dress("laundry","basket",8.6,.85,9.69,2);
dress("entry-vase","vase",.85,.4,9.74,2);
dress("entry-book","book",1.48,.4,9.74,1);
dress("hall-fern","plant",10.33,0,9.65);

// Objects to turn into near every hiding spot (spec hider-disguise): at least one within 3 m.
dress("floor-book","book",.85,0,5.45,1);
dress("floor-mug","mug",1.6,0,.4);
dress("reading-cactus","cactus",7.75,0,2.25);
dress("floor-jar","jar",8.2,0,2.3);
dress("cookbook","book",13.5,.9,3.1);
dress("kitchen-cactus","cactus",9.8,0,5.72);
dress("bench-mug","mug",11.65,.45,9.65);
dress("bench-slipper-left","slipper",12.62,0,9.6,2);
dress("bench-slipper-right","slipper",12.86,0,9.65,2);
dress("washing-jar","jar",9.66,0,9.76);
dress("wardrobe-slipper","slipper",4.1,0,9.7,1);
dress("console-mug","mug",7.0,.5,6.4);
dress("library-cactus","cactus",11.6,0,6.3);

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
  // x, z, and where the mouse looks, degrees.
  mouseSpawns: [
    [1.5, 1.5, 65],
    [5.5, 1.5, -40],
    [2.0, 4.5, 100],
    [5.0, 5.0, -125],
    [9.0, 1.0, 90],
    [9.5, 4.8, 140],
    [12.0, 4.5, -140],
    [2.5, 8.0, 95],
    [11.0, 8.0, -105],
    [4.0, 3.4, -90],
  ].map(([x, z, deg]) => ({ pos: [x!, 0, z!] as Vec3, yaw: (deg! * Math.PI) / 180 })),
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
  cords: [],
  fuseBox: null,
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
