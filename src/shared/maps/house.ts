// «Дом», the house (nooks-house-level): the flat grown into a connected house on four floors for
// mice of 0.36 m and a cat of 1 m. One layout; shut doors decide which wings a round uses.
//
//   core    living, kitchen, hall (y 0), stair hall with its gallery (y 0 and 2.88)
//   garden  winter garden with its balcony
//   pantry  pantry; cellar adds the boiler room and the vault (y -2.88)
//   upper   landing, library, bedroom, nursery, bathroom (y 2.88); attic adds the attic (y 5.76)
//
// x runs east, z north, as in the flat; the flat's rooms keep their place and most of their
// furniture. Links between waypoints are generated (house-links.ts): `npm run house:links`.
import { tableBoxes, type LocalBox } from "./build";
import type { Vec3 } from "../geom";
import { door, hole, HOUSE, HouseBuilder, raised, sheet, shelves, lowShelves, shelvesBacked, SLAB, steps, STOREY, treads, type Opening, type Rect } from "./house-kit";
import { HOUSE_LINKS } from "./house-links";
import type { HidingSpot, MapDef, MapRoom, RoomId, Spot, Waypoint, WaypointLink } from "./types";

export type HouseSize = "S" | "M" | "L";

/** The size for the players in the round (seeker included). */
export function houseSizeFor(players: number): HouseSize {
  return players <= 5 ? "S" : players <= 8 ? "M" : "L";
}

/** Search time by size, in ms (the owner's rule for the house). */
export const HOUSE_SEEKING_MS: Record<HouseSize, number> = { S: 120_000, M: 150_000, L: 200_000 };

/** Parts of the house that open together. The core is always open; the attic needs the upper floor. */
export type Wing = "garden" | "pantry" | "cellar" | "upper" | "attic";

const CORE: RoomId[] = ["living", "kitchen", "hall", "stairs"];
const WINGS: Record<Wing, RoomId[]> = {
  garden: ["garden"],
  pantry: ["pantry"],
  cellar: ["pantry", "boiler", "vault"],
  upper: ["landing", "bedroom", "nursery", "bathroom", "library"],
  attic: ["landing", "bedroom", "nursery", "bathroom", "library", "attic"],
};
export const ALL_WINGS: readonly Wing[] = ["garden", "cellar", "attic"];

const G = 0;
const U = STOREY;
const A = 2 * STOREY;
const C = -STOREY;
const H = STOREY - SLAB; // 2.6 m, the flat's ceiling

/** Rooms by their floor areas; a room may be two boxes (the stair hall and its gallery). */
const ROOMS: MapRoom[] = [
  { id: "living", min: [0, G, 0], max: [8, H, 6] },
  { id: "kitchen", min: [8, G, 0], max: [14, H, 6] },
  { id: "hall", min: [0, G, 6], max: [14, H, 10] },
  { id: "garden", min: [-4.5, G, 0], max: [0, U + H, 10] },
  { id: "pantry", min: [14, G, 0], max: [18, H, 10] },
  { id: "stairs", min: [5, G, 10], max: [14, U + H, 15] },
  { id: "boiler", min: [10, C, 0], max: [18, C + H, 9] },
  { id: "vault", min: [5, C, 7], max: [14, C + H, 15] },
  { id: "landing", min: [7, U, 6], max: [18, U + H, 10] },
  { id: "bedroom", min: [0, U, 0], max: [7, U + H, 6] },
  { id: "nursery", min: [7, U, 0], max: [13, U + H, 6] },
  { id: "bathroom", min: [13, U, 0], max: [18, U + H, 6] },
  { id: "library", min: [0, U, 6], max: [7, U + H, 10] },
  { id: "attic", min: [0, A, 3], max: [18, A + 2.5, 10] },
];

// The drop shafts: the chimney (attic, bedroom → living) and the laundry chute (bathroom → boiler).
const CHIMNEY: Rect = [0.05, 5.5, 0.49, 5.95];
const CHUTE: Rect = [14.05, 0.05, 14.49, 0.49];

const FLOOR_COLOR: Record<RoomId, number> = {
  living: 0xb9885a,
  kitchen: 0xa9d2c0,
  hall: 0xa8794e,
  garden: 0x8fae7b,
  pantry: 0xd6b878,
  stairs: 0x9a6a48,
  boiler: 0x8d6a5c,
  vault: 0x6f7690,
  landing: 0xa8794e,
  bedroom: 0x8a93c4,
  nursery: 0xe6b45e,
  bathroom: 0xb8dfe6,
  library: 0x7a5a48,
  attic: 0xc29a6b,
};

function build(open: ReadonlySet<RoomId>): HouseBuilder {
  const m = new HouseBuilder();
  const on = (r: RoomId) => open.has(r);
  const upper = on("landing");
  const attic = on("attic");
  const garden = on("garden");
  const pantry = on("pantry");
  const cellar = on("vault");

  // ---- Shell ------------------------------------------------------------------------------------
  const floor = (id: RoomId, rect: Rect, y: number, holes: Rect[] = [], part = "") => {
    m.shell(`floor-${id}${part}`, `house/floor-${id}`, FLOOR_COLOR[id]);
    m.slab(rect, y, holes, `floor-${id}${part}`);
  };
  floor("living", [0, 0, 8, 6], G);
  floor("kitchen", [8, 0, 14, 6], G);
  floor("hall", [0, 6, 14, 10], G);
  if (garden) floor("garden", [-4.5, 0, 0, 10], G);
  if (pantry) floor("pantry", [14, 0, 18, 10], G, cellar ? [CHUTE, [17, 3, 18, 9]] : []);
  floor("stairs", [5, 10, 14, 15], G, cellar ? [[6.5, 13.6, 12.5, 15]] : []);
  if (cellar) {
    floor("boiler", [10, 0, 18, 9], C);
    floor("vault", [5, 9, 14, 15], C);
    m.slab([5, 7, 10, 9], C, [], "floor-vault");
  }
  // The gallery around the well of the stair hall, and the balcony over the winter garden.
  floor("stairs", [5, 10, 14, 11.5], U, [], "-gallery");
  m.slab([12.5, 11.5, 14, 15], U, [], "floor-stairs-gallery");
  if (garden) floor("garden", [-4.5, 8, 0, 10], U, [], "-balcony");
  // The upper floor is also the ground floor's ceiling, so it is always there.
  const upperFloor = (id: RoomId, rect: Rect, holes: Rect[] = []) => floor(id, rect, U, holes);
  upperFloor("bedroom", [0, 0, 7, 6], [CHIMNEY]);
  upperFloor("nursery", [7, 0, 13, 6]);
  upperFloor("bathroom", [13, 0, 18, 6], cellar ? [CHUTE] : []);
  upperFloor("library", [0, 6, 7, 10]);
  upperFloor("landing", [7, 6, 18, 10]);
  m.shell("roof", "house/roof", 0xd9cbb4);
  if (garden) m.slab([-4.5, 0, 0, 10], A, [], "roof");
  m.slab([5, 10, 14, 15], A, [], "roof");
  if (upper) floor("attic", [0, 0, 18, 10], A, attic ? [CHIMNEY, [12.4, 8.9, 17.4, 10], [1.4, 8.9, 6.4, 10]] : [[12.4, 8.9, 17.4, 10], [1.4, 8.9, 6.4, 10]]);

  const walls = (slot: string, color: number) => m.shell(slot, `house/${slot}`, color);
  walls("walls-ground", 0xe9dcc3);
  walls("walls-garden", 0xcfe0d2);
  walls("walls-cellar", 0xb5a596);
  walls("walls-upper", 0xe4d8c8);
  const T = 0.05;
  // Between two open parts a doorway is open; otherwise a shut door fills it, and mouse holes are gone.
  let locked = 0;
  const lockedDoor = (axis: "x" | "z", at: number, a: number, b: number, y: number) => {
    const wide = b - a > 1.5;
    const pos: Vec3 = axis === "x" ? [at, y, (a + b) / 2] : [(a + b) / 2, y, at];
    m.piece(`locked-${++locked}`, wide ? "house/gate-locked" : "house/door-locked", "large", pos, axis === "x" ? 1 : 0, 0x7a3b32, HOUSE[wide ? "gateLocked" : "doorLocked"], "wall");
  };
  const between = (a: RoomId, b: RoomId, axis: "x" | "z", at: number, y: number, list: Opening[]): Opening[] => {
    if (on(a) && on(b)) return list;
    const doors = list.filter((o) => (o.hi ?? 2.1) > 1);
    for (const o of doors) lockedDoor(axis, at, o.a, o.b, y);
    return doors;
  };
  // Ground floor, outer walls, then inner ones.
  const g = (axis: "x" | "z", at: number, a: number, b: number, o: Opening[] = [], y1 = H, slot = "walls-ground") => m.wall(axis, at, a, b, G, y1, o, slot);
  const east = pantry ? 18 + 2 * T : 14;
  g("z", 0 - T, 0, east);
  g("z", 10 + T, 0, 5);
  g("x", 0, 0, 10, [...between("living", "garden", "x", 0, G, [door(0.5, 1.5), hole(4.45)]), ...between("hall", "garden", "x", 0, G, [door(7.6, 8.6)])]);
  g("x", 8, 0, 6, [door(0.8, 1.8), hole(3.3)]);
  g("z", 6, 0, 14, [door(3, 4), hole(8.16), door(10, 11)]);
  g("x", 14, 0, 10, [...between("kitchen", "pantry", "x", 14, G, [door(4.4, 5.4)]), ...between("hall", "pantry", "x", 14, G, [door(7.2, 8.2)])]);
  g("z", 10, 5, 14, [door(8, 10), door(12.9, 13.9)]);
  if (pantry) {
    g("x", 18 + T, 0, 10);
    g("z", 10 + T, 14, east);
  }
  // The stair hall and the winter garden are two storeys high.
  const TWO = U + H;
  g("x", 5, 10, 15, [], TWO);
  g("x", 14, 10, 15, [], TWO);
  g("z", 15 + T, 5, 14, [], TWO);
  if (garden) {
    g("x", -4.5 - T, 0, 10, [], TWO, "walls-garden");
    g("z", 0 - T, -4.5, 0, [], TWO, "walls-garden");
    g("z", 10 + T, -4.5, 0, [], TWO, "walls-garden");
  }

  if (cellar) {
    const c = (axis: "x" | "z", at: number, a: number, b: number, o: Opening[] = []) => m.wall(axis, at, a, b, C, C + H, o, "walls-cellar");
    c("z", 0 - T, 10, 18);
    c("x", 18 + T, 0, 9);
    c("x", 10, 0, 7);
    c("z", 7, 10, 17, [door(10.3, 11.3), hole(13.05)]);
    c("x", 17 - T, 7, 9);
    c("z", 9 + T, 17, 18);
    // The passage between the two cellar rooms, and the drain beside it with a grate halfway.
    c("x", 10, 7, 10);
    c("x", 13, 7, 10, [{ a: 8.1, b: 8.9, hi: 0.42 }]);
    c("x", 13.52, 7, 10);
    c("z", 10, 5, 14, [door(11.6, 12.6), hole(13.05)]);
    m.box("wall", 13.05, C + 0.42, 7.05, 13.47, C + H, 9.95, "walls-cellar");
    c("x", 5, 10, 15);
    c("x", 14, 10, 15);
    c("z", 15 + T, 5, 14);
  } else {
    // The door of the cellar stairs, under the main ones.
    g("x", 12.45, 13.65, 15, [door(13.85, 14.85)], U - 0.24);
    lockedDoor("x", 12.45, 13.85, 14.85, G);
  }

  // Upper floor. While it is shut, only the gallery and the balcony can be reached.
  const u = (axis: "x" | "z", at: number, a: number, b: number, o: Opening[] = [], y1 = U + H, slot = "walls-upper") => m.wall(axis, at, a, b, U, y1, o, slot);
  u("z", 10, 5, 14, between("stairs", "landing", "z", 10, U, [door(7.6, 9.6), door(10.1, 11.1)]));
  if (garden || upper) u("x", 0, 0, 10, between("garden", "library", "x", 0, U, [door(8.9, 9.9)]));
  if (upper) {
    u("z", 0 - T, 0, 18 + 2 * T);
    u("x", 18 + T, 0, 10);
    u("z", 10 + T, 0, 5);
    u("z", 10 + T, 14, 18 + 2 * T);
    u("z", 6, 0, 18, [door(1.6, 2.6), hole(4.6), door(9.4, 10.4), door(15.5, 16.5)]);
    u("x", 7, 0, 10, [door(4.4, 5.4), door(7.4, 8.4)]);
    u("x", 13, 0, 6, [door(0.9, 1.9), hole(4.3)]);
    // The attic stairs climb between walls; without the attic a door shuts each foot.
    m.wall("z", 8.85, 12.4, 17.4, U, U + H, [], "walls-upper");
    m.wall("z", 8.85, 1.4, 6.4, U, U + H, [], "walls-upper");
    if (!attic) {
      for (const at of [12.45, 6.35]) {
        u("x", at, 8.9, 10, [door(8.95, 9.95)]);
        lockedDoor("x", at, 8.95, 9.95, U);
      }
    }
  }
  if (attic) {
    walls("walls-attic", 0xd8b98c);
    const a = (axis: "x" | "z", at: number, p: number, q: number, o: Opening[] = []) => m.wall(axis, at, p, q, A, A + 2.5, o, "walls-attic");
    a("z", 3 - T, 0, 18);
    a("z", 10 + T, 0, 18);
    a("x", 0 - T, 3, 10);
    a("x", 18 + T, 3, 10);
    // The roof slopes down to the south: a low eave where only mice go.
    m.box("wall", 0, A + 0.44, 3, 18, A + 2.5, 3.9, "walls-attic");
    m.box("wall", 0, A + 1.1, 3.9, 18, A + 2.5, 4.5, "walls-attic");
    m.box("wall", 0, A + 1.75, 4.5, 18, A + 2.5, 5.2, "walls-attic");
    m.box("wall", 12.4, U + H, 9.95, 14, A + 0.95, 10, "walls-attic");
    // Rails around the stair wells.
    m.box("wall", 1.4, A, 8.85, 6.45, A + 0.9, 8.9, "walls-attic");
    m.box("wall", 6.4, A, 8.9, 6.45, A + 0.9, 10, "walls-attic");
    m.box("wall", 12.35, A, 8.85, 17.4, A + 0.9, 8.9, "walls-attic");
    m.box("wall", 12.35, A, 8.9, 12.4, A + 0.9, 10, "walls-attic");
  }

  // Shafts: panels around the drops, open at the foot and on the floors they start from.
  walls("shafts", 0xa8553c);
  const topOfChimney = attic ? A + 1.0 : upper ? U + H : H;
  m.box("wall", 0.49, G, 5.45, 0.54, topOfChimney, 5.95, "shafts");
  for (const [y0, y1, open] of [[G, H, true], [U, U + H, upper], [A, A + 1.0, attic]] as const)
    if (open) m.box("wall", 0.05, y0 + 0.42, 5.45, 0.49, y1, 5.5, "shafts");
  const topOfChute = upper ? U + 0.95 : H;
  const chuteFoot = cellar ? C + 1.0 : G;
  if (pantry || upper) {
    m.box("wall", 14.49, chuteFoot, 0, 14.54, topOfChute, 0.54, "shafts");
    if (cellar) m.box("wall", 14.0, C + 1.0, 0, 14.05, C + H, 0.54, "shafts");
    m.box("wall", 14.05, chuteFoot, 0.49, 14.49, H, 0.54, "shafts");
  }
  if (upper) {
    m.box("wall", 14.0, U, 0, 14.05, U + 0.95, 0.54, "shafts");
    m.box("wall", 14.05, U + 0.42, 0.49, 14.49, U + 0.95, 0.54, "shafts");
    m.box("wall", 14.0, U + 0.95, 0, 14.54, U + 1.0, 0.54, "shafts");
  }

  // ---- Stairs -----------------------------------------------------------------------------------
  m.shell("stairs", "house/stairs", 0x7c4a34);
  m.flight("+x", 6.5, [13.6, 15], G, 0.2, "stairs");
  // The cellar flight goes down westward right under the main one.
  m.shell("stairs-cellar", "house/stairs-cellar", 0x6d5a4e);
  if (cellar) m.flight("+x", 6.5, [13.6, 15], C, 0.2, "stairs-cellar", { base: C });
  // The cupboard side of the main flight, with a mouse door onto the cellar stairs.
  for (const [i, t] of treads(0.2).entries()) {
    const top = t.top - 0.24;
    if (top < 0.02) continue;
    m.box("wall", 6.5 + t.a, cellar && i === 19 ? 0.42 : 0, 13.6, 6.5 + t.b, top, 13.65, "stairs");
  }
  // From the pantry down to the boiler room.
  if (cellar) m.flight("+z", 3, [17, 18], C, 0.2, "stairs-cellar", { base: C });
  // The iron stairs of the winter garden up to the balcony.
  m.shell("stairs-garden", "house/stairs-iron", 0x4d6b5b);
  if (garden) m.flight("+z", 2, [-4.5, -3.5], G, 0.2, "stairs-garden", { thick: 0.16 });
  if (attic) {
    m.shell("stairs-attic", "house/stairs-attic", 0x8a6a48);
    m.flight("+x", 12.4, [8.9, 10], U, 0.15, "stairs-attic", { base: U });
    m.flight("-x", 6.4, [8.9, 10], U, 0.15, "stairs-attic", { base: U });
  }
  // Railings: the cat stays behind them, a mouse slips under and jumps.
  m.shell("rails", "house/rail", 0x5a3a2a);
  const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => m.box("wall", x0, y + 0.42, z0, x1, y + 0.95, z1, "rails");
  rail(5, 11.45, 9.0, 11.5, U);
  rail(9.42, 11.45, 12.5, 11.5, U);
  rail(12.5, 11.5, 12.55, 13.6, U);
  if (garden) rail(-3.5, 8, 0, 8.05, U);
  if (cellar) {
    rail(16.95, 3, 17, 8.9, G);
    rail(17, 2.95, 18, 3, G);
  }

  // ---- Furniture --------------------------------------------------------------------------------
  const big = (slot: string, asset: string, pos: Vec3, q: 0 | 1 | 2 | 3, color: number, boxes: LocalBox[]) => m.piece(slot, asset, "large", pos, q, color, boxes);
  const small = (slot: string, asset: string, pos: Vec3, q: 0 | 1 | 2 | 3, color: number, boxes: LocalBox[]) => m.piece(slot, asset, "small", pos, q, color, boxes);
  const WOOD = 0x8a5f3c;
  const DARK = 0x5e4030;
  const TEAL = 0x2f7f79;
  const RED = 0xb8463a;

  // Living room: the flat's own furniture; its west wall now has a door and a mouse hole.
  big("sofa", "flat/sofa", [3.2, G, 0.5], 0, TEAL, HOUSE.sofa);
  big("shelf", "flat/wall-shelf", [5.0, G, 0.15], 0, WOOD, [[-0.5, 1.3, -0.15, 0.5, 1.35, 0.15]]);
  big("coffee-table", "flat/coffee-table", [3.2, G, 1.9], 0, WOOD, tableBoxes(1.2, 0.6, 0.45, 0.05, 0.05));
  big("armchair", "flat/armchair", [6.0, G, 3.4], 3, RED, HOUSE.armchair);
  big("tv-stand", "flat/tv-stand", [0.3, G, 3.0], 1, DARK, [[-1.0, 0, -0.25, 1.0, 0.5, 0.25]]);
  big("tv", "flat/tv", [0.2, 0.5, 3.0], 1, 0x1e1e22, [[-0.6, 0, -0.04, 0.6, 0.7, 0.04]]);
  big("bookcase", "flat/bookcase", [7.65, G, 5.0], 3, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
  small("plant", "flat/plant", [7.6, G, 0.35], 0, 0x4f7a3a, [[-0.22, 0, -0.22, 0.22, 0.6, 0.22]]);

  // Kitchen: as in the flat; the fridge moves to the west wall and hides a mouse hole to the hall.
  big("counter", "flat/counter", [13.55, G, 1.0], 3, TEAL, [[-1.0, 0, -0.35, 1.0, 0.9, 0.35]]);
  big("stove", "flat/stove", [13.55, G, 2.4], 3, 0xe8e2d4, [[-0.4, 0, -0.35, 0.4, 0.9, 0.35]]);
  big("counter-2", "flat/counter-short", [13.55, G, 3.4], 3, TEAL, [[-0.6, 0, -0.35, 0.6, 0.9, 0.35]]);
  big("cabinets", "flat/wall-cabinets", [13.8, 1.5, 2.0], 3, 0xe9dcc3, [[-2.0, 0, -0.18, 2.0, 0.7, 0.18]]);
  big("fridge", "flat/fridge", [8.42, G, 4.9], 1, 0x7fb4d0, [[-0.4, 0, -0.35, 0.4, 1.8, 0.35]]);
  big("stool", "flat/stool", [12.6, G, 1.0], 0, WOOD, tableBoxes(0.36, 0.36, 0.6, 0.05, 0.05));
  big("kitchen-table", "flat/kitchen-table", [10.8, G, 2.5], 0, 0x9b7448, tableBoxes(1.6, 1.0, 0.77));
  big("chair-w", "flat/chair", [9.6, G, 2.5], 1, TEAL, HOUSE.chair);
  big("chair-e", "flat/chair", [12.0, G, 2.5], 3, TEAL, HOUSE.chair);
  small("bin", "flat/bin", [8.4, G, 0.4], 0, 0x6f7f6a, [[-0.2, 0, -0.2, 0.2, 0.5, 0.2]]);

  // Hall: the long street of the house, with cover along both sides of its runner.
  big("shoe-rack", "flat/shoe-rack", [1.2, G, 9.75], 2, DARK, [[-0.6, 0, -0.15, 0.6, 0.4, 0.15]]);
  big("wardrobe", "flat/wardrobe", [5.95, G, 9.65], 2, DARK, [[-0.9, 0, -0.3, 0.9, 2.2, 0.3]]);
  big("bench", "flat/bench", [11.7, G, 9.65], 2, WOOD, tableBoxes(1.4, 0.4, 0.45, 0.05, 0.05));
  big("coat-stand", "flat/coat-stand", [0.35, G, 6.4], 0, DARK, [[-0.06, 0, -0.06, 0.06, 1.8, 0.06]]);
  big("hall-console", "flat/tv-stand", [6.8, G, 6.31], 0, DARK, [[-1, 0, -0.25, 1, 0.5, 0.25]]);
  big("hall-library", "flat/bookcase", [12.73, G, 6.31], 0, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
  big("hall-settle", "house/settle-short", [2.5, G, 6.36], 0, RED, raised(0.8, 0.5, 0.52, 0.06));

  if (garden) {
    // Winter garden: rows of planting tables under glass, the lemon tree, the iron stairs.
    big("tree", "house/lemon-tree", [-1.6, G, 6.0], 0, 0x5d8f45, HOUSE.tree);
    big("planting-1", "house/planting-table", [-2.7, G, 2.6], 0, 0x6f8f62, [...raised(0.7, 2.4, 0.8), [-0.3, 0.8, -1.15, 0.3, 0.92, 1.15]]);
    big("planting-2", "house/planting-table-short", [-1.5, G, 3.1], 0, 0x6f8f62, [...raised(0.7, 1.6, 0.8), [-0.3, 0.8, -0.75, 0.3, 0.92, 0.75]]);
    big("cactus-steps", "house/plant-steps", [-0.5, G, 3.2], 3, 0x86a06f, steps(1.6, 3, 0.3, 0.28));
    big("potting", "house/potting-table", [-1.6, G, 9.6], 2, WOOD, tableBoxes(1.6, 0.6, 0.8));
    big("rain-barrel", "house/rain-barrel", [-0.45, G, 6.75], 0, 0x44708a, [[-0.32, 0, -0.32, 0.32, 0.85, 0.32]]);
    small("pot-stack", "house/pot-stack", [-2.6, G, 9.65], 0, 0xb5613c, [[-0.22, 0, -0.22, 0.22, 0.46, 0.22]]);
  }

  if (pantry) {
    // Pantry: two islands of open shelves are the mice's staircases; the cheese safe at the end.
    big("rack-a", "house/pantry-shelves", [15.65, G, 2.4], 1, 0xc79a55, lowShelves(2.4, 0.5));
    big("rack-b", "house/pantry-shelves", [15.65, G, 6.9], 1, 0xc79a55, lowShelves(2.4, 0.5));
    big("cheese-safe", "house/cheese-safe", [16.7, G, 0.32], 0, 0xf2b53a, [[-0.5, 0, -0.3, 0.5, 0.9, 0.3]]);
    small("flour", "house/flour-sacks", [15.9, G, 0.35], 0, 0xe9dcc3, [[-0.28, 0, -0.28, 0.28, 0.46, 0.28]]);
    small("onions", "house/crate", [14.35, G, 9.65], 0, WOOD, HOUSE.crate);
    small("ladder", "house/step-stool", [15.65, G, 5.38], 2, WOOD, steps(0.5, 2, 0.4, 0.25));
  }

  // Stair hall: the clock tower beside the stairs, the piano, the cat's basket.
  big("clock-tower", "house/clock-tower", [9.55, G, 12.9], 0, 0x6e3f2c, HOUSE.clock);
  big("beam", "house/garland-beam", [9.21, U - 0.08, 11.95], 0, 0xf2b53a, [[-0.21, 0, -0.45, 0.21, 0.08, 0.45]]);
  big("piano", "house/piano", [5.36, G, 11.6], 1, 0x2d2a33, HOUSE.piano);
  big("piano-bench", "house/piano-bench", [6.3, G, 11.6], 1, RED, raised(0.8, 0.4, 0.47, 0.05));
  big("sideboard", "house/sideboard", [11.6, G, 13.2], 2, DARK, raised(1.6, 0.42, 0.85, 0.07));
  small("cat-basket", "house/cat-basket", [13.3, G, 11.3], 0, 0xe47c2c, [[-0.4, 0, -0.4, 0.4, 0.1, 0.4]]);
  big("gallery-chest", "house/chest", [6.0, U, 10.4], 0, WOOD, [[-0.5, 0, -0.28, 0.5, 0.45, 0.28]]);
  big("gallery-sofa", "house/settle", [13.65, U, 12.6], 3, RED, raised(1.4, 0.5, 0.52, 0.06));

  if (cellar) {
    // Boiler room: the glowing boiler in the middle, laundry around it.
    big("boiler", "house/boiler", [12.7, C, 3.5], 0, 0xd8622c, HOUSE.boiler);
    big("coal", "house/coal-bin", [10.55, C, 1.0], 1, 0x33302e, [[-0.7, 0, -0.45, 0.7, 0.6, 0.45]]);
    small("coal-step", "house/crate", [10.4, C, 2.1], 0, WOOD, HOUSE.crate);
    big("pipe", "house/pipe", [12.3, C, 0.25], 0, 0xa8553c, [[-1.2, 0.86, -0.17, 1.2, 1.02, 0.17], [-1.2, 0, -0.06, -1.1, 0.86, 0.06], [1.1, 0, -0.06, 1.2, 0.86, 0.06]]);
    small("laundry", "house/laundry-heap", [14.45, C, 0.55], 0, 0xf3eadb, [[-0.55, 0, -0.5, 0.55, 0.1, 0.5]]);
    big("washer", "flat/washer", [16.2, C, 0.35], 0, 0xdedede, [[-0.3, 0, -0.3, 0.3, 0.85, 0.3]]);
    big("sheet-1", "house/sheet", [15.3, C, 3.4], 1, 0xf3eadb, sheet(1.8));
    big("sheet-2", "house/sheet-short", [16.1, C, 4.6], 1, 0xd9e4ea, sheet(1.6));
    big("workbench", "house/workbench", [14.8, C, 6.6], 2, WOOD, raised(1.8, 0.6, 0.82));
    big("wood-pile", "house/wood-pile", [10.4, C, 5.4], 1, 0x9a6b45, [[-0.9, 0, -0.35, 0.9, 0.46, 0.35], [-0.5, 0.46, -0.35, 0.5, 0.86, 0.35]]);

    // Vault: the giant cask, barrels, roots and wine; cool and full of round shadows.
    big("cask", "house/giant-cask", [8.6, C, 12.0], 0, 0x7d4b2f, HOUSE.cask);
    for (const [i, x] of [6.6, 7.5].entries()) big(`barrel-${i + 1}`, "house/barrel", [x, C, 10.45], 0, 0x8a5a3a, [[-0.36, 0, -0.36, 0.36, 0.85, 0.36]]);
    big("wine-rack", "house/wine-rack", [5.32, C, 11.6], 1, DARK, shelvesBacked(2.0, 0.42, 1.8));
    big("roots", "house/root-bin", [10.6, C, 13.25], 2, WOOD, [[-0.6, 0, -0.3, 0.6, 0.5, 0.3]]);
    small("vault-crate", "house/crate", [10.6, C, 10.45], 0, WOOD, HOUSE.crate);
    big("jam-shelf", "house/jam-shelves", [10.3, C, 8.7], 1, WOOD, shelvesBacked(1.8, 0.4, 1.8));
    small("nook-crate", "house/crate", [12.85, C, 13.95], 0, WOOD, HOUSE.crate);
  }

  if (upper) {
    // Landing: the runner between the rooms; the linen cupboard hides the way round.
    big("linen", "house/linen-cupboard", [11.4, U, 6.31], 0, WOOD, [[-0.7, 0, -0.25, 0.7, 2.0, 0.25]]);
    big("landing-bench", "flat/bench", [13.9, U, 6.32], 0, WOOD, tableBoxes(1.4, 0.4, 0.45, 0.05, 0.05));
    small("landing-plant", "flat/plant", [17.1, U, 8.5], 0, 0x4f7a3a, [[-0.22, 0, -0.22, 0.22, 0.6, 0.22]]);
    small("landing-chest", "house/crate", [7.4, U, 6.5], 0, DARK, HOUSE.crate);

    // Bedroom: the four-poster, a screen, everything in moonlight.
    big("bed", "house/four-poster", [4.0, U, 1.15], 0, 0x4a5aa0, HOUSE.bed);
    small("night-l", "house/nightstand", [2.7, U, 0.25], 0, DARK, [[-0.24, 0, -0.2, 0.24, 0.55, 0.2]]);
    small("night-r", "house/nightstand", [5.3, U, 0.25], 0, DARK, [[-0.24, 0, -0.2, 0.24, 0.55, 0.2]]);
    small("bed-step", "house/bed-chest", [4.0, U, 2.65], 0, WOOD, [[-0.6, 0, -0.22, 0.6, 0.36, 0.22]]);
    big("robe", "flat/wardrobe", [0.35, U, 3.5], 1, DARK, [[-0.9, 0, -0.3, 0.9, 2.2, 0.3]]);
    big("screen", "house/screen", [1.3, U, 1.0], 0, 0xc78a9a, HOUSE.screen);
    big("vanity", "house/vanity", [6.65, U, 2.6], 3, 0xe9dcc3, tableBoxes(1.2, 0.5, 0.76));
    small("vanity-stool", "house/pouf", [6.1, U, 3.0], 0, 0xc78a9a, [[-0.2, 0, -0.2, 0.2, 0.42, 0.2]]);

    // Nursery: a dollhouse mice can live in, block stairs a carrier can climb, the toy box.
    big("dollhouse", "house/dollhouse", [9.6, U, 0.5], 0, 0xe0603f, HOUSE.dollhouse);
    big("castle", "house/block-castle", [11.6, U, 3.6], 0, 0x3c8fc0, [
      [-0.9, 0, -0.3, -0.6, 0.12, 0.3],
      [-0.6, 0, -0.3, -0.3, 0.24, 0.3],
      [-0.3, 0, -0.3, 0, 0.36, 0.3],
      [0, 0, -0.3, 0.3, 0.46, 0.3],
      [0.3, 0.42, -0.3, 0.9, 0.46, 0.3],
      [0.8, 0, -0.3, 0.9, 0.42, 0.3],
    ]);
    big("play-table", "house/play-table", [8.4, U, 3.2], 0, 0xf2b53a, tableBoxes(1.0, 0.8, 0.46, 0.04, 0.06));
    big("toy-box", "house/toy-box", [12.5, U, 5.5], 2, 0xb8463a, [[-0.45, 0, -0.35, 0.45, 0.5, 0.35]]);
    big("cot", "house/cot", [7.55, U, 1.0], 1, 0xe9dcc3, raised(1.4, 0.8, 0.6, 0.06));

    // Bathroom: tiles, steam, the claw-foot bath one can lie low in, the laundry chute.
    big("bath", "house/bath", [16.0, U, 2.9], 0, 0xf4f1ea, HOUSE.bath);
    small("bath-step", "house/step-low", [14.75, U, 2.9], 3, WOOD, steps(0.5, 1, 0.28, 0.35));
    big("basin", "house/washstand", [17.7, U, 4.9], 3, 0xe9f1f2, raised(1.0, 0.5, 0.8, 0.07));
    small("hamper", "house/hamper", [17.6, U, 0.4], 0, 0xc9a56a, [[-0.28, 0, -0.28, 0.28, 0.6, 0.28]]);
    big("towels", "house/towel-rack", [13.9, U, 5.0], 1, 0xe47c2c, sheet(1.1));
    big("wc", "house/wc", [16.4, U, 0.35], 0, 0xf4f1ea, [[-0.2, 0, -0.3, 0.2, 0.42, 0.3], [-0.2, 0.42, -0.3, 0.2, 0.85, -0.1]]);

    // Library: a row of bookcases with a secret walk behind it, the globe, the desk.
    big("books-1", "flat/bookcase", [3.6, U, 6.76], 0, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
    big("books-2", "flat/bookcase", [5.42, U, 6.76], 0, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
    big("globe", "house/globe", [3.2, U, 8.0], 0, 0x3f7f9a, HOUSE.globe);
    big("desk", "house/desk", [0.45, U, 7.2], 1, 0x6e3f2c, tableBoxes(1.5, 0.7, 0.77));
    small("desk-stool", "flat/stool", [1.2, U, 7.4], 0, WOOD, tableBoxes(0.36, 0.36, 0.42, 0.05, 0.05));
    small("folios", "house/book-steps", [5.6, U, 8.5], 2, 0xb8463a, steps(0.6, 3, 0.12, 0.25));
  }

  if (attic) {
    // Attic: the aeroplane under the round window, trunks, the eave for mice only.
    big("plane", "house/model-plane", [13.6, A, 6.6], 1, 0xd8622c, HOUSE.plane);
    big("chimney-stack", "house/chimney", [9.0, A, 6.3], 0, 0xa8553c, [[-0.6, 0, -0.6, 0.6, 2.5, 0.6]]);
    big("trunk-1", "house/trunk", [4.2, A, 6.0], 0, 0x3f6b5c, [[-0.55, 0, -0.32, 0.55, 0.5, 0.32]]);
    big("trunk-2", "house/trunk", [5.6, A, 6.9], 1, 0x7a3b32, [[-0.55, 0, -0.32, 0.55, 0.5, 0.32]]);
    big("suitcases", "house/suitcases", [2.0, A, 6.6], 1, 0xa87b4a, steps(0.7, 3, 0.3, 0.3));
    big("old-robe", "flat/wardrobe", [7.6, A, 9.65], 2, DARK, [[-0.9, 0, -0.3, 0.9, 2.2, 0.3]]);
    big("carpets", "house/rolled-carpets", [10.7, A, 9.5], 0, 0x9a3f3a, [[-1.0, 0, 0.1, 1.0, 0.4, 0.45], [-1.0, 0, -0.75, 1.0, 0.4, -0.35]]);
    big("crates", "house/crate-stack", [16.6, A, 5.4], 0, WOOD, [[-0.4, 0, -0.4, 0.4, 0.46, 0.4], [-0.4, 0.46, -0.4, 0.1, 0.92, 0.4]]);
    big("dummy", "house/tailor-dummy", [7.0, A, 5.6], 0, 0xc78a9a, [[-0.2, 0, -0.2, 0.2, 0.06, 0.2], [-0.03, 0.06, -0.03, 0.03, 0.8, 0.03], [-0.2, 0.8, -0.15, 0.2, 1.5, 0.15]]);
    big("attic-table", "flat/coffee-table", [11.2, A, 7.6], 0, WOOD, tableBoxes(1.2, 0.6, 0.45, 0.05, 0.05));
  }

  // ---- Objects to turn into (spec hider-disguise): one within 3 m of every hiding spot -----------
  const P: Record<string, { b: LocalBox; c: number }> = {
    mug: { b: [-0.102, 0, -0.102, 0.174, 0.201, 0.102], c: 0xe0603f },
    jar: { b: [-0.108, 0, -0.108, 0.108, 0.285, 0.116], c: 0xf2b53a },
    book: { b: [-0.134, 0, -0.172, 0.127, 0.096, 0.194], c: 0x3f5f9a },
    cactus: { b: [-0.104, 0, -0.097, 0.105, 0.403, 0.097], c: 0x4f9a4a },
    slipper: { b: [-0.083, 0, -0.164, 0.083, 0.166, 0.164], c: 0xc78a9a },
  };
  const put = (y: number, ...items: [keyof typeof P, number, number, number?][]) => {
    for (const [kind, x, z, dy] of items) {
      const n = m.placements.filter((p) => p.asset === `flat/${kind}`).length + 1;
      m.piece(`${kind}-${n}`, `flat/${kind}`, "small", [x, y + (dy ?? 0), z], 0, P[kind]!.c, [P[kind]!.b]);
    }
  };
  put(G,
    // living, kitchen, hall
    ["book", 3.41, 1.92, 0.45], ["cactus", 5.38, 0.17, 1.35], ["mug", 1.7, 3.9], ["book", 6.95, 5.7], ["slipper", 5.0, 5.7], ["cactus", 7.3, 3.0],
    ["mug", 11.36, 2.21, 0.77], ["jar", 13.52, 0.42, 0.9], ["jar", 13.42, 3.7, 0.9], ["jar", 9.3, 0.3], ["mug", 9.5, 5.7], ["cactus", 12.5, 5.7],
    ["slipper", 1.17, 9.26], ["slipper", 1.45, 9.2], ["slipper", 4.75, 9.0], ["slipper", 12.6, 9.75], ["mug", 7.3, 6.31, 0.5], ["book", 1.48, 9.74, 0.4], ["cactus", 11.55, 6.3],
    // stair hall
    ["book", 5.3, 10.55], ["mug", 12.1, 13.2, 0.85], ["cactus", 13.7, 10.4], ["book", 7.3, 13.3]);
  if (garden) put(G,
    // winter garden: the home of the cactus
    ["cactus", -0.35, 2.7, 0.9], ["cactus", -0.35, 3.6, 0.9], ["cactus", -0.65, 3.1, 0.6], ["cactus", -2.7, 1.7, 0.92], ["cactus", -2.4, 5.2], ["cactus", -0.3, 9.7], ["jar", -1.1, 9.6, 0.8], ["mug", -2.0, 9.7, 0.8], ["cactus", -3.2, 0.3]);
  if (pantry) put(G,
    // pantry: the home of the jar
    ["jar", 15.65, 1.5, 0.46], ["jar", 15.65, 1.4, 0.92], ["jar", 15.6, 6.0, 0.46], ["jar", 15.65, 5.95, 0.92], ["jar", 15.0, 4.1], ["jar", 16.75, 5.4], ["jar", 14.35, 0.9], ["mug", 16.6, 8.5], ["jar", 15.4, 9.75]);
  if (cellar) put(C, ["mug", 14.2, 6.65, 0.82], ["slipper", 15.4, 1.0], ["slipper", 11.6, 0.8], ["jar", 10.4, 4.3], ["mug", 16.7, 5.6], ["slipper", 13.9, 4.9],
    ["jar", 5.4, 12.2, 0.46], ["jar", 7.05, 11.1], ["jar", 10.35, 9.3, 0.46], ["jar", 12.6, 7.4], ["jar", 11.4, 13.4], ["jar", 6.0, 13.2], ["mug", 13.6, 10.4], ["jar", 13.7, 13.8]);
  put(U, ["book", 6.2, 10.4, 0.45], ["cactus", 13.6, 14.6], ["mug", 7.3, 10.25]);
  if (garden) put(U, ["cactus", -0.4, 8.4], ["cactus", -2.6, 9.7]);
  if (upper) {
    put(U,
      ["slipper", 3.0, 2.75], ["slipper", 3.25, 2.8], ["book", 5.3, 0.25, 0.55], ["mug", 6.65, 2.3, 0.76], ["slipper", 1.6, 4.8], ["cactus", 6.6, 5.7], ["mug", 1.75, 0.3],
      ["book", 8.3, 3.1, 0.46], ["mug", 8.4, 5.3], ["book", 11.0, 2.3], ["slipper", 12.6, 2.6], ["cactus", 10.85, 0.3],
      ["slipper", 14.9, 4.2], ["mug", 17.7, 4.6, 0.8], ["jar", 17.75, 5.2, 0.8], ["slipper", 15.3, 0.35], ["cactus", 17.75, 2.4],
      ["book", 0.4, 7.6, 0.77], ["mug", 0.45, 6.8, 0.77], ["book", 3.1, 9.0 - 0.45], ["book", 5.2, 7.2], ["mug", 0.3, 6.2], ["book", 1.1, 8.6],
      ["slipper", 14.9, 6.9], ["mug", 13.6, 6.32, 0.45], ["book", 10.2, 9.7], ["cactus", 17.6, 6.4]);
  }
  if (attic)
    put(A, ["book", 3.4, 5.4], ["book", 5.6, 7.1, 0.5], ["slipper", 6.6, 9.7], ["jar", 11.4, 7.6, 0.45], ["mug", 10.4, 5.5], ["book", 12.0, 5.0], ["jar", 15.9, 6.2], ["cactus", 12.3, 8.6], ["book", 1.1, 4.8], ["jar", 16.0, 8.4]);
  return m;
}

// ---- Play data (all sizes; each size keeps what its open rooms hold) ---------------------------------

/** Where a mouse can hide. `quality` steers the plan and the asset list, not the bots. */
export interface HouseSpot extends HidingSpot {
  quality: "safe" | "fair" | "risky";
}

const spot = (id: string, room: RoomId, kind: HidingSpot["kind"], quality: HouseSpot["quality"], pos: Vec3, near: string): HouseSpot => ({ id, room, kind, quality, pos, near });

export const HOUSE_SPOTS: HouseSpot[] = [
  spot("under-coffee-table", "living", "under", "risky", [3.2, G, 1.9], "L-sofa"),
  spot("on-shelf", "living", "on", "risky", [4.8, 1.35, 0.17], "L-shelf"),
  spot("behind-tv-stand", "living", "behind", "safe", [0.3, G, 4.25], "L-nw"),
  spot("behind-armchair", "living", "behind", "fair", [6.75, G, 3.4], "L-e"),
  spot("chimney-foot", "living", "under", "fair", [0.27, G, 5.7], "L-chimney"),
  spot("under-kitchen-table", "kitchen", "under", "risky", [10.8, G, 2.5], "K-mid"),
  spot("behind-fridge", "kitchen", "behind", "safe", [8.4, G, 5.6], "K-fridge"),
  spot("beside-bin", "kitchen", "behind", "fair", [8.4, G, 0.82], "K-door-w"),
  spot("under-stool", "kitchen", "behind", "fair", [12.95, G, 0.6], "K-se"),
  spot("under-bench", "hall", "under", "fair", [11.7, G, 9.65], "H-bench"),
  spot("beside-wardrobe", "hall", "behind", "fair", [4.8, G, 9.7], "H-wardrobe"),
  spot("under-settle", "hall", "under", "fair", [2.5, G, 6.36], "H-living"),
  spot("beside-library", "hall", "behind", "fair", [11.55, G, 6.6], "H-kitchen"),
  spot("under-planting", "garden", "under", "safe", [-2.7, G, 2.3], "G-aisle"),
  spot("behind-tree", "garden", "behind", "fair", [-2.45, G, 6.4], "G-tree"),
  spot("behind-barrel", "garden", "behind", "safe", [-0.3, G, 6.2], "G-barrel"),
  spot("under-iron-stairs", "garden", "under", "safe", [-4.1, G, 3.9], "G-stair-side"),
  spot("under-potting", "garden", "under", "fair", [-1.6, G, 9.6], "G-north"),
  spot("on-balcony", "garden", "behind", "risky", [-0.4, U, 9.75], "G-balcony"),
  spot("on-rack-a", "pantry", "on", "fair", [15.65, 0.46, 2.6], "P-rack-a1"),
  spot("on-rack-b", "pantry", "on", "fair", [15.65, 0.92, 6.8], "P-rack-b2"),
  spot("behind-safe", "pantry", "behind", "safe", [17.6, G, 0.35], "P-se"),
  spot("behind-onions", "pantry", "behind", "fair", [14.8, G, 9.7], "P-n"),
  spot("under-sideboard", "stairs", "under", "safe", [11.6, G, 13.2], "S-sideboard"),
  spot("under-piano", "stairs", "under", "fair", [5.56, G, 11.6], "S-west"),
  spot("in-clock", "stairs", "on", "risky", [9.85, 0.48, 12.9], "S-clock-1"),
  spot("beside-gallery-chest", "stairs", "behind", "fair", [5.3, U, 10.4], "Y-west"),
  spot("under-gallery-sofa", "stairs", "under", "fair", [13.65, U, 12.6], "Y-east"),
  spot("under-boiler", "boiler", "under", "risky", [12.7, C, 3.5], "B-boiler-w"),
  spot("behind-sheets", "boiler", "behind", "fair", [15.75, C, 3.9], "B-sheets"),
  spot("under-workbench", "boiler", "under", "safe", [14.8, C, 6.6], "B-bench"),
  spot("behind-washer", "boiler", "behind", "safe", [15.6, C, 0.35], "B-chute"),
  spot("behind-wood", "boiler", "behind", "fair", [10.4, C, 6.55], "B-door"),
  spot("under-cask", "vault", "under", "safe", [8.6, C, 12.0], "V-cask-n"),
  spot("between-barrels", "vault", "behind", "fair", [8.15, C, 10.35], "V-barrels"),
  spot("on-wine-rack", "vault", "on", "fair", [5.32, C + 0.46, 11.4], "V-rack-1"),
  spot("behind-roots", "vault", "behind", "safe", [9.75, C, 13.3], "V-roots"),
  spot("nook-under-stairs", "vault", "behind", "risky", [13.5, C, 14.5], "V-nook"),
  spot("jam-corner", "vault", "behind", "fair", [10.35, C, 7.45], "V-pass-s"),
  spot("under-landing-bench", "landing", "under", "risky", [13.9, U, 6.32], "Y-bath"),
  spot("behind-landing-plant", "landing", "behind", "fair", [17.7, U, 9.3], "Y-far"),
  spot("behind-linen", "landing", "behind", "fair", [12.35, U, 6.35], "Y-linen"),
  spot("under-bed", "bedroom", "under", "safe", [3.7, U, 1.2], "R-bed-w"),
  spot("behind-screen", "bedroom", "behind", "safe", [0.95, U, 0.5], "R-screen"),
  spot("beside-robe", "bedroom", "behind", "fair", [0.35, U, 2.3], "R-west"),
  spot("under-vanity", "bedroom", "under", "risky", [6.65, U, 2.6], "R-east"),
  spot("in-dollhouse", "nursery", "under", "risky", [9.95, U, 0.45], "N-doll"),
  spot("dollhouse-upstairs", "nursery", "on", "fair", [9.85, U + 0.46, 0.5], "N-doll-2"),
  spot("under-cot", "nursery", "under", "safe", [7.5, U, 1.0], "N-cot"),
  spot("under-castle", "nursery", "under", "fair", [12.1, U, 3.6], "N-castle"),
  spot("behind-toy-box", "nursery", "behind", "fair", [11.8, U, 5.65], "N-east"),
  spot("in-bath", "bathroom", "on", "risky", [16.0, U + 0.12, 2.9], "T-rim"),
  spot("behind-towels", "bathroom", "behind", "fair", [13.35, U, 5.0], "T-towels"),
  spot("under-basin", "bathroom", "under", "safe", [17.7, U, 4.9], "T-basin"),
  spot("behind-hamper", "bathroom", "behind", "fair", [17.05, U, 0.35], "T-se"),
  spot("behind-books", "library", "behind", "safe", [5.2, U, 6.28], "I-secret"),
  spot("under-globe", "library", "under", "risky", [3.2, U, 8.0], "I-globe"),
  spot("under-desk", "library", "under", "fair", [0.45, U, 7.2], "I-desk"),
  spot("eave-west", "attic", "under", "safe", [3.0, A, 3.4], "A-eave-w"),
  spot("eave-east", "attic", "under", "safe", [14.5, A, 3.4], "A-eave-e"),
  spot("behind-suitcases", "attic", "behind", "fair", [1.2, A, 6.6], "A-west"),
  spot("between-trunks", "attic", "behind", "fair", [5.05, A, 6.2], "A-trunks"),
  spot("between-carpets", "attic", "behind", "safe", [10.7, A, 9.37], "A-carpets"),
  spot("under-plane", "attic", "under", "risky", [13.6, A, 6.6], "A-plane"),
  spot("behind-crates", "attic", "behind", "fair", [17.4, A, 5.4], "A-east"),
  spot("under-attic-table", "attic", "under", "risky", [11.2, A, 7.6], "A-mid"),
];

export const HOUSE_CHEESE: (Spot & { room: RoomId })[] = [
  { id: "kitchen-table", room: "kitchen", pos: [10.8, 0.77, 2.3], near: "K-table" },
  { id: "counter", room: "kitchen", pos: [13.55, 0.9, 1.2], near: "K-counter" },
  { id: "shelf", room: "living", pos: [4.8, 1.35, 0.17], near: "L-shelf" },
  { id: "clock", room: "stairs", pos: [9.85, 2.4, 12.9], near: "S-clock-5" },
  { id: "garden-corner", room: "garden", pos: [-0.4, G, 0.5], near: "G-living" },
  { id: "cheese-safe", room: "pantry", pos: [16.8, 0.9, 0.35], near: "P-safe" },
  { id: "boiler-pipe", room: "boiler", pos: [12.4, C + 1.02, 0.25], near: "B-pipe" },
  { id: "bed", room: "bedroom", pos: [4.0, U + 0.62, 1.4], near: "R-bed" },
  { id: "dollhouse-terrace", room: "nursery", pos: [8.95, U + 0.92, 0.45], near: "N-doll-3" },
  { id: "library-desk", room: "library", pos: [0.4, U + 0.77, 7.2], near: "I-desk-top" },
  { id: "trunk", room: "attic", pos: [4.2, A + 0.5, 6.0], near: "A-trunk" },
  { id: "plane", room: "attic", pos: [13.6, A + 0.95, 6.6], near: "A-plane-top" },
];

export const HOUSE_HOLES: (Spot & { room: RoomId })[] = [
  { id: "hall-hole", room: "hall", pos: [0.24, G, 9.2], near: "H-west" },
  { id: "stairs-hole", room: "stairs", pos: [13.75, G, 14.75], near: "S-ne" },
];

/** Waypoints by room; the gallery and the balcony belong to rooms that are always open. */
export const HOUSE_WAYPOINTS: (Waypoint & { room: RoomId })[] = (() => {
  const out: (Waypoint & { room: RoomId })[] = [];
  const add = (room: RoomId, y: number, pts: [string, number, number, number?][]) => {
    for (const [id, x, z, dy] of pts) out.push({ id, room, pos: [x, Math.round((y + (dy ?? 0)) * 100) / 100, z] });
  };
  /** Waypoints along a flight, on its small landings (every 0.6 m), so a body on the stairs always has one near. */
  const onFlight = (room: RoomId, name: string, dir: "x" | "z", foot: number, run: number, across: number, y: number) => {
    for (const [k, t] of treads(Math.abs(run)).filter((x) => x.landing).entries()) {
      const at = foot + Math.sign(run) * (t.a + t.b) / 2;
      out.push({ id: `${name}${k + 1}`, room, pos: [dir === "x" ? at : across, Math.round((y + t.top) * 100) / 100, dir === "x" ? across : at] });
    }
  };
  add("living", G, [
    ["L-sw", 1.4, 1.6], ["L-sofa", 3.2, 1.3], ["L-mid", 3.5, 3.2], ["L-se", 6.7, 1.3], ["L-e", 7.2, 2.6], ["L-armchair-front", 4.9, 3.4],
    ["L-door", 3.5, 5.3], ["L-nw", 1.2, 4.6], ["L-chimney", 0.3, 5.05], ["L-shaft", 0.27, 5.72],
    ["L-seat", 3.6, 0.6, 0.45], ["L-back", 3.9, 0.17, 0.9], ["L-shelf", 5.0, 0.17, 1.35],
  ]);
  add("kitchen", G, [
    ["K-door-w", 8.9, 1.3], ["K-w", 8.8, 3.6], ["K-mid", 10.8, 4.0], ["K-se", 12.7, 1.6], ["K-door", 10.5, 5.3], ["K-fridge", 9.1, 5.6],
    ["K-chair-front", 9.6, 1.8], ["K-chair", 9.6, 2.5, 0.46], ["K-table", 10.3, 2.5, 0.77], ["K-stool-front", 11.6, 1.0], ["K-stool", 12.6, 1.0, 0.6], ["K-counter", 13.45, 1.0, 0.9],
  ]);
  add("hall", G, [
    ["H-west", 0.9, 8.1], ["H-living", 3.5, 7.0], ["H-wardrobe", 4.4, 8.7], ["H-mid", 7.0, 8.1], ["H-fridge", 8.4, 7.0], ["H-kitchen", 10.5, 7.0], ["H-arch", 9.0, 9.2], ["H-bench", 11.9, 8.9], ["H-east", 13.3, 7.7],
  ]);
  add("garden", G, [
    ["G-living", -0.7, 1.0], ["G-aisle", -2.1, 1.1], ["G-stair-side", -3.25, 4.3], ["G-foot", -3.7, 1.4], ["G-barrel", -0.6, 5.3], ["G-hall", -0.7, 8.1], ["G-tree", -2.7, 7.2], ["G-north", -2.2, 8.7], ["G-hole", -3.8, 9.2],
    ["G-balcony", -1.6, 9.0, U], ["G-balcony-w", -4.0, 8.8, U],
  ]);
  onFlight("garden", "G-stair", "z", 2, 0.2, -4.0, G);
  add("pantry", G, [
    ["P-kitchen", 14.7, 4.9], ["P-hall", 14.7, 7.7], ["P-s", 16.3, 0.9], ["P-se", 17.4, 1.6], ["P-mid", 16.4, 4.4], ["P-e", 16.4, 7.0], ["P-n", 15.6, 9.0], ["P-stair", 17.5, 9.5],
    ["P-rack-a0", 16.3, 3.35], ["P-rack-a1", 15.65, 3.35, 0.46], ["P-rack-b0", 16.3, 7.85], ["P-rack-b1", 15.65, 7.85, 0.46], ["P-rack-b2", 15.65, 6.9, 0.92], ["P-flour", 15.9, 0.35, 0.46], ["P-safe", 16.6, 0.35, 0.9],
  ]);
  onFlight("pantry", "P-stair", "z", 3, 0.2, 17.5, C);
  add("stairs", G, [
    ["S-arch", 9.0, 10.8], ["S-west", 6.6, 10.85], ["S-foot", 5.9, 14.2], ["S-nw", 7.2, 12.9], ["S-clock-w", 8.4, 12.9], ["S-clock-e", 10.6, 12.6], ["S-sideboard", 11.6, 12.5], ["S-east", 13.2, 12.5], ["S-ne", 13.3, 14.3], 
    ["S-clock-0", 9.2, 12.9], ["S-clock-1", 9.85, 12.85, 0.48], ["S-clock-2", 9.25, 12.85, 0.96], ["S-clock-3", 9.85, 12.85, 1.44], ["S-clock-4", 9.25, 12.85, 1.92], ["S-clock-5", 9.85, 12.85, 2.4], ["S-clock-6", 9.21, 12.7, 2.88],
    ["Y-beam", 9.21, 11.1, U], ["Y-west", 6.2, 11.05, U], ["Y-south", 11.4, 10.8, U], ["Y-east", 13.0, 11.3, U], ["Y-top", 13.1, 14.3, U],
  ]);
  onFlight("stairs", "S-up", "x", 6.5, 0.2, 14.3, G);
  onFlight("stairs", "V-stair", "x", 6.5, 0.2, 14.3, C);
  add("boiler", C, [
    ["B-stair-foot", 17.4, 2.4], ["B-chute", 14.9, 1.4], ["B-heap", 14.27, 0.27, 0.1], ["B-south", 12.7, 1.3], ["B-coal", 11.4, 2.2], ["B-boiler-w", 11.4, 4.0], ["B-boiler-n", 12.7, 5.0], ["B-boiler-e", 14.2, 3.6], ["B-bench", 14.8, 5.7], ["B-sheets", 16.7, 3.4], ["B-door", 10.95, 6.4],
    ["B-crate", 10.4, 2.1, 0.42], ["B-coal-top", 10.6, 1.2, 0.6], ["B-pipe", 11.4, 0.25, 1.02],
  ]);
  add("vault", C, [
    ["V-pass-s", 11.0, 7.6], ["V-pass-n", 12.1, 9.4], ["V-drain-n", 13.26, 10.5], ["V-door", 12.1, 11.0], ["V-barrels", 8.6, 10.6], ["V-cask-n", 8.6, 13.05], ["V-cask-e", 10.3, 12.0], ["V-roots", 9.5, 12.9], ["V-nook", 13.4, 13.9], ["V-stair-foot", 5.8, 14.2], ["V-rack-0", 6.0, 10.9], ["V-rack-1", 5.32, 11.0, 0.46],
  ]);
  add("landing", U, [
    ["Y-landing-w", 8.6, 8.8], ["Y-library", 7.8, 7.9], ["Y-nursery", 9.9, 7.0], ["Y-linen", 12.7, 7.2], ["Y-bath", 14.6, 7.4], ["Y-bath-door", 16.0, 7.0], ["Y-far", 17.4, 7.95], ["Y-attic-foot", 11.9, 9.4],
  ]);
  add("bedroom", U, [
    ["R-library", 2.1, 5.3], ["R-nursery", 6.4, 4.9], ["R-west", 1.4, 2.5], ["R-screen", 2.0, 0.55], ["R-foot", 4.0, 3.3], ["R-bed-w", 2.55, 1.6], ["R-east", 5.6, 2.0], ["R-chimney", 0.27, 5.1], ["R-step", 4.0, 2.65, 0.36], ["R-bed", 4.0, 1.7, 0.62],
  ]);
  add("nursery", U, [
    ["N-bedroom", 7.7, 4.9], ["N-door", 9.9, 5.2], ["N-cot", 8.6, 1.7], ["N-doll", 9.9, 1.3], ["N-castle", 12.1, 2.7], ["N-bath", 12.4, 1.4], ["N-east", 12.3, 4.6],
    ["N-doll-1", 8.85, 0.72], ["N-doll-2", 9.4, 0.72, 0.46], ["N-doll-25", 10.35, 0.72, 0.46], ["N-doll-3", 9.8, 0.72, 0.92],
  ]);
  add("bathroom", U, [
    ["T-nursery", 13.6, 1.4], ["T-se", 17.2, 1.5], ["T-mid", 15.3, 4.4], ["T-basin", 17.0, 4.3], ["T-door", 16.0, 5.3], ["T-towels", 14.4, 5.4], ["T-chute", 14.27, 1.0], ["T-step", 14.75, 2.9, 0.28], ["T-rim", 15.5, 2.9, 0.12],
  ]);
  add("library", U, [
    ["I-balcony", 0.7, 9.4], ["I-west", 1.5, 8.4], ["I-bedroom", 2.1, 6.7], ["I-globe", 3.2, 7.3], ["I-landing", 6.4, 7.9], ["I-attic-foot", 6.68, 9.45], ["I-secret-e", 6.63, 6.7], ["I-secret", 4.81, 6.28], ["I-desk", 1.4, 6.6], ["I-stool", 1.2, 7.4, 0.42], ["I-desk-top", 0.5, 7.2, 0.77],
  ]);
  onFlight("attic", "A-up-e", "x", 12.4, 0.15, 9.45, U);
  onFlight("attic", "A-up-w", "x", 6.4, -0.15, 9.45, U);
  add("attic", A, [
    ["A-top-w", 0.9, 9.4], ["A-west", 1.0, 7.6], ["A-eave-w", 3.0, 4.2], ["A-eave-w2", 3.0, 3.4], ["A-trunks", 5.0, 5.2], ["A-trunk-front", 4.2, 6.9], ["A-chimney-s", 8.6, 5.1], ["A-mid", 10.4, 6.7], ["A-carpets", 12.02, 9.3], ["A-eave-m", 9.0, 3.4], ["A-eave-e", 14.5, 4.2], ["A-eave-e2", 14.5, 3.4], ["A-plane", 12.7, 5.8], ["A-plane-n", 14.6, 7.6], ["A-east", 17.4, 6.3], ["A-top-e", 17.7, 9.45],
    ["A-trunk", 4.2, 6.0, 0.5], ["A-wing", 13.6, 7.6, 0.58], ["A-plane-top", 13.6, 6.6, 0.95], ["A-shaft", 0.27, 5.1],
  ]);
  if (out.some((w, i) => out.findIndex((v) => v.id === w.id) !== i)) throw new Error("duplicate house waypoint");
  return out;
})();

const MOUSE_SPAWNS: { room: RoomId; pos: Vec3 }[] = (
  [
    ["living", 1.5, G, 2.4], ["living", 5.0, G, 4.6], ["living", 6.7, G, 1.4], ["kitchen", 9.0, G, 2.6], ["kitchen", 12.6, G, 4.6], ["kitchen", 11.4, G, 0.6],
    ["hall", 2.4, G, 8.2], ["hall", 12.4, G, 8.0], ["stairs", 7.4, G, 12.4], ["stairs", 6.0, G, 13.4],
    ["garden", -2.1, G, 5.0], ["garden", -0.8, G, 8.8], ["pantry", 14.8, G, 3.6], ["pantry", 16.3, G, 5.8], ["boiler", 14.2, C, 2.4], ["vault", 7.6, C, 13.2],
    ["bedroom", 2.6, U, 3.6], ["bedroom", 5.8, U, 5.2], ["nursery", 9.0, U, 4.4], ["bathroom", 15.0, U, 5.0], ["library", 4.6, U, 8.4],
    ["attic", 3.2, A, 7.6], ["attic", 11.4, A, 5.6], ["attic", 15.6, A, 7.4],
  ] as [RoomId, number, number, number][]
).map(([room, ...pos]) => ({ room, pos }));

/** South windows, by the middle of their glass at floor height: the sun comes in only here. */
const WINDOWS: { room: RoomId; x: number; y: number }[] = [
  { room: "garden", x: -3.3, y: G }, { room: "garden", x: -1.2, y: G }, { room: "garden", x: -2.25, y: U }, { room: "living", x: 3.15, y: G }, { room: "kitchen", x: 10.92, y: G },
  { room: "bedroom", x: 5.3, y: U }, { room: "nursery", x: 10.9, y: U }, { room: "bathroom", x: 15.5, y: U },
];

/** The flat's window as panes around the glazing bars, through the south wall. */
const WALL_T = 0.1;
const panes = (x: number, y: number): { min: Vec3; max: Vec3 }[] =>
  [[-0.98, -0.47], [-0.42, 0.42], [0.47, 0.98]].flatMap(([a, b]) => [[0.98, 1.725], [1.767, 2.29]].map(([y0, y1]) => ({ min: [x + a!, y + y0!, -WALL_T - 0.01] as Vec3, max: [x + b!, y + y1!, 0.01] as Vec3 })));

const cache = new Map<string, MapDef>();

/** The house with the given wings open, as a playable map; built once per combination. */
export function houseWith(wings: readonly Wing[]): MapDef {
  const id = `house${[...wings].sort().map((w) => `-${w}`).join("")}`;
  const known = cache.get(id);
  if (known) return known;
  const open = new Set<RoomId>([...CORE, ...wings.flatMap((w) => WINGS[w])]);
  const m = build(open);
  const waypoints = HOUSE_WAYPOINTS.filter((w) => open.has(w.room) && fits(open, w));
  const ids = new Set(waypoints.map((w) => w.id));
  const here = <T extends { room: RoomId }>(list: readonly T[]) => list.filter((x) => open.has(x.room));
  const map: MapDef = {
    id,
    version: 1,
    bounds: { min: [open.has("garden") ? -4.5 : 0, open.has("vault") ? C : G, 0], max: [open.has("pantry") || open.has("landing") ? 18 : 14, open.has("attic") ? A + 2.5 : U + H, 15] },
    boxes: m.boxes,
    placements: m.placements.filter((p) => m.boxes.some((b) => b.slot === p.slot)),
    windows: here(WINDOWS).flatMap(({ x, y }) => panes(x, y)),
    rooms: here(ROOMS.map((r) => ({ ...r, room: r.id }))).map(({ id: rid, min, max }) => ({ id: rid, min, max })),
    // On the gallery when the upper floor is open: between the floors, so that neither is out of its way.
    catSpawn: open.has("landing") ? { pos: [11.4, U, 10.8], yaw: -Math.PI / 2 } : { pos: [12.4, G, 11.6], yaw: -Math.PI / 2 },
    mouseSpawns: here(MOUSE_SPAWNS).map((s) => s.pos),
    hidingSpots: here(HOUSE_SPOTS),
    cheeseSpots: here(HOUSE_CHEESE),
    mouseHoles: HOUSE_HOLES,
    waypoints: waypoints.map(({ id: wid, pos }) => ({ id: wid, pos })),
    links: HOUSE_LINKS.filter((l) => ids.has(l.a) && ids.has(l.b)),
    seekingMs: (players) => HOUSE_SEEKING_MS[houseSizeFor(players)],
  };
  cache.set(id, map);
  return map;
}

/** The cellar flight under the main stairs and the stairs behind shut doors are gone with their wing. */
function fits(open: ReadonlySet<RoomId>, w: { id: string }): boolean {
  if (/^V-stair|^P-stair/.test(w.id)) return open.has("vault");
  return true;
}

/**
 * What opens for a size. One cat cannot search the whole house, so the wings take turns from round to
 * round (measured with bot rounds, see the change's design).
 */
export const HOUSE_SETS: Record<HouseSize, readonly (readonly Wing[])[]> = {
  S: [["garden"], ["pantry"]],
  M: [["garden", "pantry"], ["cellar"], ["upper"]],
  L: [["garden", "cellar"], ["cellar", "upper"], ["attic"]],
};

/** The house for a size in a given round. */
export function house(size: HouseSize, round = 0): MapDef {
  const sets = HOUSE_SETS[size];
  return houseWith(sets[round % sets.length]!);
}

/**
 * The house by its development name (`DEV_MAP`): "house:S1" is the first set of size S, and
 * "house:garden+upper" opens those wings.
 */
export function houseNamed(name: string): MapDef {
  const what = /^house(?::(.+))?$/.exec(name)?.[1] ?? "S1";
  const set = /^([SML])(\d)$/.exec(what);
  if (set) return house(set[1] as HouseSize, Number(set[2]) - 1);
  const wings = what.split("+").filter((w) => w !== "core");
  const unknown = wings.find((w) => !(w in WINGS));
  if (unknown !== undefined) throw new Error(`unknown house wing "${unknown}"`);
  return houseWith(wings as Wing[]);
}

/** Jumps and drops, authored; the walks between waypoints are found by the generator. */
export const HOUSE_LEAPS: { a: string; b: string; how: "jump" | "drop" }[] = (() => {
  const jumps = `L-sofa>L-seat L-seat>L-back L-back>L-shelf K-chair-front>K-chair K-chair>K-table K-stool-front>K-stool K-stool>K-counter
    P-rack-a0>P-rack-a1 P-rack-b0>P-rack-b1 P-rack-b1>P-rack-b2 P-s>P-flour P-flour>P-safe
    S-clock-0>S-clock-1 S-clock-1>S-clock-2 S-clock-2>S-clock-3 S-clock-3>S-clock-4 S-clock-4>S-clock-5 S-clock-5>S-clock-6
    B-coal>B-crate B-crate>B-coal-top B-coal-top>B-pipe V-rack-0>V-rack-1
    R-foot>R-step R-step>R-bed N-doll-1>N-doll-2 N-doll-25>N-doll-3 T-mid>T-step T-step>T-rim T-rim>T-mid I-west>I-stool I-stool>I-desk-top
    A-trunk-front>A-trunk A-plane-n>A-wing A-wing>A-plane-top`;
  const drops = `L-seat>L-sofa L-shelf>L-se K-chair>K-chair-front K-table>K-mid K-counter>K-se
    P-rack-a1>P-rack-a0 P-rack-b1>P-rack-b0 P-rack-b2>P-e P-safe>P-s P-flour>P-s P-mid>P-stair2
    S-clock-1>S-clock-0 S-clock-3>S-up2 S-clock-2>S-clock-1 S-clock-4>S-clock-3 S-clock-5>S-clock-4 S-clock-6>S-clock-5 Y-south>S-sideboard Y-west>S-nw G-balcony>G-tree
    B-pipe>B-south B-coal-top>B-coal V-rack-1>V-rack-0
    R-bed>R-foot N-doll-2>N-doll-1 N-doll-3>N-doll N-doll-25>N-doll T-step>T-mid I-desk-top>I-desk I-stool>I-west
    A-trunk>A-trunk-front A-plane-top>A-plane A-wing>A-plane-n A-shaft>L-shaft R-chimney>L-shaft T-chute>B-heap S-sideboard>V-stair4`;
  const parse = (s: string, how: "jump" | "drop") => s.trim().split(/\s+/).map((p) => { const [a, b] = p.split(">"); return { a: a!, b: b!, how }; });
  return [...parse(jumps, "jump"), ...parse(drops, "drop")];
})();

/** Every link as found by the generator, for the tests. */
export const ALL_HOUSE_LINKS: readonly WaypointLink[] = HOUSE_LINKS;
