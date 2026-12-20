// The single gray-box map: a two-floor house of about 30 x 30 m built from axis-aligned boxes
// (design D7). Client collision, the client's net preview, and server line of sight and bounds
// all use this one definition.
import type { PropKind } from "./constants";

export type Vec3 = [number, number, number];

export type BoxTag = "ground" | "floor" | "wall" | "furniture" | "stairs" | "bush" | "fence" | "ceiling" | "door";

export interface Box {
  min: Vec3;
  max: Vec3;
  tag: BoxTag;
  /** Surface velocity of the top face in m/s along x and z (a belt, add-halt-s-tier D6). */
  vel?: [number, number];
}

export type AreaName = "kitchen" | "pantry" | "hall" | "living" | "attic" | "garden";

export interface Area {
  /** A zone id of a compiled level, or one of the six MVP area names. */
  name: AreaName | (string & {});
  min: Vec3;
  max: Vec3;
}

/** A real disguise prop. `pos` is the bottom center. Props are decorative (no collision). */
export interface PropInstance {
  id: string;
  kind: PropKind;
  pos: Vec3;
  yaw: number;
  /** Art identity (rich-house-art D7); absent on the MVP map. */
  artId?: string;
  variant?: string;
}

export interface DoorInstance {
  id: string;
  /** Hinge at floor level. */
  hinge: Vec3;
  width: number;
  height: number;
  /** Yaw of the door panel when (decoratively) open against the wall. */
  openYaw: number;
  /** Direction of the prank swing (+1 or -1). */
  swingSign: 1 | -1;
  /** A closed door (a gate, or a door to a zone outside the compiled level): solid, drawn shut. */
  closed?: boolean;
  /** Yaw of the panel when shut across the doorway. */
  closedYaw?: number;
}

export interface LampInstance {
  id: string;
  pos: Vec3;
}

export interface Spot {
  id: string;
  area: AreaName | (string & {});
  pos: Vec3;
}

export interface GameMap {
  version: number;
  bounds: { min: Vec3; max: Vec3 };
  boxes: Box[];
  areas: Area[];
  props: PropInstance[];
  doors: DoorInstance[];
  lamps: LampInstance[];
  cheeseSpots: Spot[];
  mouseHoles: Spot[];
  seekerSpawn: { pos: Vec3; yaw: number };
  hiderSpawns: Vec3[];
  /** Compiled levels: the LevelDef id and tier this map was compiled from. */
  level?: { id: string; tier: string };
  /** Compiled levels: uniform grid broadphase over `boxes` (redesign-house-level D12). */
  grid?: import("./level/broadphase").Broadphase;
}

// ---- Builders ---------------------------------------------------------------------------------
const boxes: Box[] = [];
const box = (tag: BoxTag, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  boxes.push({ tag, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] });

/** A wall segment along X at z, from x0 to x1, with door gaps [a, b] along X. */
function wallX(z: number, x0: number, x1: number, y0: number, y1: number, gaps: [number, number][] = [], t = 0.1) {
  let cur = x0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > cur) box("wall", cur, y0, z - t, a, y1, z + t);
    if (y1 - y0 > 2.2) box("wall", a, 2.2, z - t, b, y1, z + t); // lintel above the door
    cur = b;
  }
  if (cur < x1) box("wall", cur, y0, z - t, x1, y1, z + t);
}

/** A wall segment along Z at x, from z0 to z1, with door gaps [a, b] along Z. */
function wallZ(x: number, z0: number, z1: number, y0: number, y1: number, gaps: [number, number][] = [], t = 0.1) {
  let cur = z0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > cur) box("wall", x - t, y0, cur, x + t, y1, a);
    if (y1 - y0 > 2.2) box("wall", x - t, 2.2, a, x + t, y1, b);
    cur = b;
  }
  if (cur < z1) box("wall", x - t, y0, cur, x + t, y1, z1);
}

/** A table-like piece: top slab plus four square legs. */
function table(x0: number, z0: number, x1: number, z1: number, topY: number, thick = 0.05, leg = 0.06, baseY = 0) {
  box("furniture", x0, topY - thick, z0, x1, topY, z1);
  for (const [lx, lz] of [
    [x0, z0],
    [x1 - leg, z0],
    [x0, z1 - leg],
    [x1 - leg, z1 - leg],
  ] as const) {
    box("furniture", lx, baseY, lz, lx + leg, topY - thick, lz + leg);
  }
}

// ---- Geometry ---------------------------------------------------------------------------------
const GROUND_H = 2.9; // ceiling of the ground floor = bottom of the attic slab
const ATTIC_Y = 3.0; // attic floor top
const ATTIC_WALL_TOP = 4.4;

// Ground plane under house and garden.
box("ground", -14, -0.2, -12, 14, -0.002, 16); // 2 mm below the house floor: no z-fighting

// House floor.
box("floor", -10, -0.05, -10, 10, 0, 6);

// Outer walls of the house: x in [-10, 10], z in [-10, 6].
wallX(-10, -10, 10, 0, GROUND_H);
wallX(6, -10, 10, 0, GROUND_H, [
  [-8, -6.8], // pantry -> garden
  [5, 6.2], // living -> garden
]);
wallZ(-10, -10, 6, 0, GROUND_H);
wallZ(10, -10, 6, 0, GROUND_H);

// Interior walls.
wallX(-2, -10, 1, 0, GROUND_H, [
  [-8, -6.8], // kitchen <-> pantry
  [-2.6, -1.4], // kitchen <-> hall
]);
wallZ(-5, -2, 6, 0, GROUND_H, [[4.4, 5.6]]); // pantry <-> hall, north of the stairs
wallZ(1, -10, 6, 0, GROUND_H, [
  [-6, -4.8], // kitchen <-> living
  [2, 3.2], // hall <-> living
]);

// Stairs in the hall: 15 steps of 0.2 m rising toward +z, x in [-4.6, -3.2].
const STAIR_X0 = -4.6;
const STAIR_X1 = -3.2;
const STAIR_Z0 = -1.0;
const STEP_D = 0.33;
for (let i = 1; i <= 15; i++) {
  box("stairs", STAIR_X0, 0, STAIR_Z0 + STEP_D * (i - 1), STAIR_X1, 0.2 * i, STAIR_Z0 + STEP_D * i);
}
const HOLE_Z1 = STAIR_Z0 + STEP_D * 15 + 0.05; // 4.0

// Attic floor slab with the stair hole.
box("floor", -10, GROUND_H, -10, STAIR_X0, ATTIC_Y, 6);
box("floor", STAIR_X1, GROUND_H, -10, 10, ATTIC_Y, 6);
box("floor", STAIR_X0, GROUND_H, -10, STAIR_X1, ATTIC_Y, STAIR_Z0);
box("floor", STAIR_X0, GROUND_H, HOLE_Z1, STAIR_X1, ATTIC_Y, 6);
// Railing on the open sides of the stair hole (low, the mouse passes under, the seeker does not).
box("furniture", STAIR_X0 - 0.05, ATTIC_Y + 0.35, STAIR_Z0, STAIR_X0, ATTIC_Y + 0.9, HOLE_Z1 - 0.6);
box("furniture", STAIR_X1, ATTIC_Y + 0.35, STAIR_Z0, STAIR_X1 + 0.05, ATTIC_Y + 0.9, HOLE_Z1 - 0.6);
box("furniture", STAIR_X0, ATTIC_Y + 0.35, STAIR_Z0 - 0.05, STAIR_X1, ATTIC_Y + 0.9, STAIR_Z0);

// Attic walls (no roof in the gray box).
wallX(-10, -10, 10, ATTIC_Y, ATTIC_WALL_TOP);
wallX(6, -10, 10, ATTIC_Y, ATTIC_WALL_TOP);
wallZ(-10, -10, 6, ATTIC_Y, ATTIC_WALL_TOP);
wallZ(10, -10, 6, ATTIC_Y, ATTIC_WALL_TOP);

// Kitchen furniture (x in [-10, 1], z in [-10, -2]).
box("furniture", -9.9, 0, -9.9, -4, 0.9, -9.3); // counter
box("furniture", -9.9, 0, -3.5, -9.2, 1.8, -2.6); // fridge
// Cabinet on legs: 0.45 m gap, a mouse walks under, the seeker does not (remove-crouch: it was a
// 0.25 m crouch-only gap).
box("furniture", -3, 0.45, -9.9, 0, 0.9, -9.4);
for (const lx of [-3, -0.05]) for (const lz of [-9.9, -9.45]) box("furniture", lx, 0, lz, lx + 0.05, 0.45, lz + 0.05);
table(-6, -6, -4, -5, 0.77); // kitchen table
table(-6.7, -5.8, -6.3, -5.4, 0.46, 0.04, 0.04); // chair
table(-3.7, -5.8, -3.3, -5.4, 0.46, 0.04, 0.04); // chair

// Pantry (x in [-10, -5], z in [-2, 6]): shelves along the west wall, sacks.
for (const y of [0.4, 0.9, 1.4]) box("furniture", -9.9, y, -1.5, -9.3, y + 0.03, 5);
box("furniture", -9.9, 0, -1.55, -9.3, 1.7, -1.5);
box("furniture", -9.9, 0, 5, -9.3, 1.7, 5.05);
box("furniture", -7, 0, 3.4, -6.2, 0.6, 4.2); // sacks
box("furniture", -6.0, 0, -1.6, -5.2, 0.9, -0.9); // barrel

// Hall (x in [-5, 1], z in [-2, 6]): shoe bench and coat stand.
table(-1, 5.4, 0.8, 5.9, 0.45);
box("furniture", 0.4, 0, -1.6, 0.8, 1.7, -1.2); // coat stand

// Living room (x in [1, 10], z in [-10, 6]).
box("furniture", 4, 0.2, -9.5, 7, 0.45, -8.6); // sofa seat (0.2 m gap: too low for a mouse)
box("furniture", 4, 0.2, -9.9, 7, 0.9, -9.5); // sofa back
box("furniture", 3.7, 0, -9.9, 4, 0.65, -8.6); // sofa arm
box("furniture", 7, 0, -9.9, 7.3, 0.65, -8.6); // sofa arm
for (const lx of [4, 6.94]) for (const lz of [-9.9, -8.66]) box("furniture", lx, 0, lz, lx + 0.06, 0.2, lz + 0.06);
table(4.5, -7.5, 6.5, -6.8, 0.45); // coffee table, mouse walks under
box("furniture", 9.4, 0, -4, 9.9, 2, -1); // bookshelf
box("furniture", 2, 0, 0.6, 3, 0.5, 1.6); // armchair seat
box("furniture", 2, 0, 1.6, 3, 1.0, 1.8); // armchair back
box("furniture", 4.5, 0, -0.4, 6.5, 0.5, 0); // TV stand
table(7.5, 3.5, 9, 4.2, 0.7); // side table

// Attic (floor y = 3).
box("furniture", 5, ATTIC_Y, -8, 6, ATTIC_Y + 0.8, -7); // crate
box("furniture", 5.2, ATTIC_Y + 0.8, -7.8, 5.8, ATTIC_Y + 1.3, -7.2); // crate on crate
box("furniture", -8, ATTIC_Y, -8, -6.5, ATTIC_Y + 0.5, -7.2); // trunk
box("furniture", 0, ATTIC_Y, -9.9, 1.2, ATTIC_WALL_TOP, -9.3); // old wardrobe
table(-2, -2, 0, -1, ATTIC_Y + 0.5, 0.04, 0.05, ATTIC_Y); // old table
box("furniture", 7, ATTIC_Y, 2, 8.5, ATTIC_Y + 0.4, 3); // box pile

// Garden: bushes and a fence at the bounds.
for (const [x, z] of [
  [-11.5, 9],
  [-4, 11],
  [3, 13],
  [8, 9.5],
  [12, 12],
  [12, -3],
  [-12, -6],
]) {
  box("bush", x! - 0.6, 0, z! - 0.6, x! + 0.6, 1.0, z! + 0.6);
}
box("fence", -14, 0, 15.8, 14, 0.8, 16);
box("fence", -14, 0, -12, 14, 0.8, -11.8);
box("fence", -14, 0, -12, -13.8, 0.8, 16);
box("fence", 13.8, 0, -12, 14, 0.8, 16);

// ---- Map definition ---------------------------------------------------------------------------
export const HOUSE: GameMap = {
  version: 1,
  bounds: { min: [-14, -0.5, -12], max: [14, 7, 16] },
  boxes,
  areas: [
    { name: "kitchen", min: [-10, 0, -10], max: [1, GROUND_H, -2] },
    { name: "pantry", min: [-10, 0, -2], max: [-5, GROUND_H, 6] },
    { name: "hall", min: [-5, 0, -2], max: [1, GROUND_H, 6] },
    { name: "living", min: [1, 0, -10], max: [10, GROUND_H, 6] },
    { name: "attic", min: [-10, ATTIC_Y, -10], max: [10, ATTIC_WALL_TOP, 6] },
    { name: "garden", min: [-14, 0, -12], max: [14, 3, 16] },
  ],
  props: [
    { id: "mug1", kind: "mug", pos: [-7.5, 0.9, -9.6], yaw: 0.3 },
    { id: "mug2", kind: "mug", pos: [-5.2, 0.77, -5.5], yaw: 1.1 },
    { id: "mug3", kind: "mug", pos: [5.5, 0.45, -7.2], yaw: 2.0 },
    { id: "mug4", kind: "mug", pos: [6, ATTIC_Y, -5], yaw: 0.7 },
    { id: "slipper1", kind: "slipper", pos: [-0.5, 0, -6], yaw: 0.4 },
    { id: "slipper2", kind: "slipper", pos: [8.5, 0, 0], yaw: 1.9 },
    { id: "slipper3", kind: "slipper", pos: [3, 0, -5], yaw: 3.0 },
    { id: "slipper4", kind: "slipper", pos: [-7, 0, 0.5], yaw: 0.9 },
    { id: "cactus1", kind: "cactus", pos: [9.2, 0, -9.2], yaw: 0 },
    { id: "cactus2", kind: "cactus", pos: [-9.0, 0.9, -9.6], yaw: 0 },
    { id: "cactus3", kind: "cactus", pos: [8.5, 0, 5.3], yaw: 0 },
    { id: "cactus4", kind: "cactus", pos: [-2, ATTIC_Y, -6], yaw: 0 },
    { id: "book1", kind: "book", pos: [4.8, 0.45, -7.0], yaw: 0.2 },
    { id: "book2", kind: "book", pos: [-9.6, 0.43, 0], yaw: 1.57 },
    { id: "book3", kind: "book", pos: [2, 0, -1], yaw: 2.4 },
    { id: "book4", kind: "book", pos: [4, ATTIC_Y, 1], yaw: 0.8 },
    { id: "jar1", kind: "jar", pos: [-9.6, 0.93, 2], yaw: 0 },
    { id: "jar2", kind: "jar", pos: [-9.6, 0.43, 4], yaw: 0 },
    { id: "jar3", kind: "jar", pos: [-6, 0.9, -9.6], yaw: 0 },
    { id: "jar4", kind: "jar", pos: [-3, ATTIC_Y, -8], yaw: 0 },
  ],
  doors: [
    { id: "door-kitchen-hall", hinge: [-2.6, 0, -2], width: 1.2, height: 2.1, openYaw: Math.PI / 2, swingSign: 1 },
    { id: "door-kitchen-pantry", hinge: [-8, 0, -2], width: 1.2, height: 2.1, openYaw: Math.PI / 2, swingSign: -1 },
    { id: "door-pantry-hall", hinge: [-5, 0, 4.4], width: 1.2, height: 2.1, openYaw: Math.PI, swingSign: 1 },
    { id: "door-hall-living", hinge: [1, 0, 2], width: 1.2, height: 2.1, openYaw: 0, swingSign: -1 },
    { id: "door-kitchen-living", hinge: [1, 0, -6], width: 1.2, height: 2.1, openYaw: Math.PI, swingSign: 1 },
    { id: "door-front", hinge: [5, 0, 6], width: 1.2, height: 2.1, openYaw: -Math.PI / 2, swingSign: 1 },
  ],
  lamps: [
    { id: "lamp-kitchen", pos: [-4.5, 2.6, -6] },
    { id: "lamp-pantry", pos: [-7.5, 2.6, 2] },
    { id: "lamp-hall", pos: [-1.5, 2.6, 1] },
    { id: "lamp-living", pos: [5.5, 2.6, -3] },
    { id: "lamp-attic", pos: [0, 4.2, -4] },
    { id: "lamp-garden", pos: [0, 2.2, 8] },
  ],
  cheeseSpots: [
    { id: "c-kitchen-1", area: "kitchen", pos: [-7, 0, -7.5] },
    { id: "c-kitchen-2", area: "kitchen", pos: [-2, 0, -4] },
    { id: "c-kitchen-3", area: "kitchen", pos: [-8.5, 0, -4.5] },
    { id: "c-pantry-1", area: "pantry", pos: [-8, 0, 1] },
    { id: "c-pantry-2", area: "pantry", pos: [-8, 0, 4.8] },
    { id: "c-living-1", area: "living", pos: [2, 0, -3] },
    { id: "c-attic-1", area: "attic", pos: [-7, ATTIC_Y, 3] },
    { id: "c-garden-1", area: "garden", pos: [-9, 0, 12] },
  ],
  mouseHoles: [
    { id: "hole-living", area: "living", pos: [9.6, 0, 4.5] },
    { id: "hole-attic", area: "attic", pos: [9.6, ATTIC_Y, -9.0] },
  ],
  seekerSpawn: { pos: [-1.5, 0, 4.5], yaw: 0 }, // facing -z, into the hall
  hiderSpawns: [
    [-8, 0, -6],
    [-1, 0, -8],
    [-7, 0, -0.5],
    [8, 0, -5],
    [3, 0, 4],
    [8, 0, 2],
    [-10, 0, 10],
    [0, 0, 12],
    [10, 0, 10],
    [12, 0, -6],
    [3, ATTIC_Y, 0],
    [-7, ATTIC_Y, -4],
  ],
};

export function areaAt(map: GameMap, p: Vec3): Area["name"] | null {
  for (const a of map.areas) {
    if (p[0] >= a.min[0] && p[0] <= a.max[0] && p[1] >= a.min[1] - 0.01 && p[1] <= a.max[1] && p[2] >= a.min[2] && p[2] <= a.max[2]) return a.name;
  }
  return null;
}

export function inBounds(map: GameMap, p: Vec3, margin = 0): boolean {
  const { min, max } = map.bounds;
  return p[0] >= min[0] - margin && p[0] <= max[0] + margin && p[1] >= min[1] - margin && p[1] <= max[1] + margin && p[2] >= min[2] - margin && p[2] <= max[2] + margin;
}

/** Interactive objects for ghost pranks: all props, doors and lamps, with a reference point. */
export interface InteractiveRef {
  id: string;
  kind: "prop" | "door" | "lamp";
  pos: Vec3;
}

export function interactiveObjects(map: GameMap): InteractiveRef[] {
  return [
    ...map.props.map((p) => ({ id: p.id, kind: "prop" as const, pos: p.pos })),
    ...map.doors.map((d) => ({ id: d.id, kind: "door" as const, pos: [d.hinge[0], d.hinge[1] + 1, d.hinge[2]] as Vec3 })),
    ...map.lamps.map((l) => ({ id: l.id, kind: "lamp" as const, pos: l.pos })),
  ];
}
