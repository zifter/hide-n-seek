// «Дом», the house (nooks-house-level): the flat grown into a connected house on four floors for
// mice of 0.36 m and a cat of 1 m. One layout; every round opens some of its rooms and locks the
// doors to the rest (house-variants.ts).
//
//   cellar  boiler room, vault (y -2.88)
//   ground  living, kitchen, hall, winter garden with its balcony, pantry, stair hall with its gallery (y 0)
//   upper   landing, library, bedroom, nursery, bathroom (y 2.88)
//   attic   (y 5.76)
//
// x runs east, z north, as in the flat; the flat's rooms keep their place and most of their
// furniture. Links between waypoints are generated (house-links.ts): `npm run house:links`.
import { dressing } from "./house-dressing";
import { tableBoxes, type LocalBox } from "./build";
import { BODY } from "../constants";
import type { Box, Vec3 } from "../geom";
import { shrink } from "../ghost-space";
import { door, hole, HOUSE, HouseBuilder, raised, sheet, shelves, lowShelves, shelvesBacked, SLAB, steps, STOREY, treads, tube, WALL_T, type Opening, type Rect } from "./house-kit";
import { HOUSE_CORDS, HOUSE_FUSE_BOXES } from "./house-lights";
import { HOUSE_LINKS } from "./house-links";
import { HOUSE_VARIANTS, houseId, houseSizeFor, type HouseSize, type HouseVariant } from "./house-variants";
import { findPath, pathLength } from "../nav";
import type { HidingSpot, MapBox, MapDef, MapRoom, Placement, RoomId, Spot, Start, Waypoint, WaypointLink } from "./types";

export type { HouseSize } from "./house-variants";

/** Search time by size, in ms (the owner's rule for the house). */
export const HOUSE_SEEKING_MS: Record<HouseSize, number> = { S: 120_000, M: 150_000, L: 200_000 };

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

/** The room at a place, for what stands in it. */
export function houseRoomAt(p: Vec3): RoomId | null {
  return ROOMS.find((r) => p[1] >= r.min[1] - 0.05 && p[1] < r.max[1] && p[0] >= r.min[0] && p[0] <= r.max[0] && p[2] >= r.min[2] && p[2] <= r.max[2] && !(r.id === "boiler" && p[2] > 7 && p[0] < 17))?.id ?? null;
}

/** Rooms two storeys high: their walls go on past the ground floor's ceiling. */
const TALL: readonly RoomId[] = ["garden", "stairs"];
const TWO = U + H;
const T = WALL_T / 2;

/** Floors of a room; its ceiling has the same outline. */
const FLOORS: Record<RoomId, Rect[]> = {
  living: [[0, 0, 8, 6]],
  kitchen: [[8, 0, 14, 6]],
  hall: [[0, 6, 14, 10]],
  garden: [[-4.5, 0, 0, 10]],
  pantry: [[14, 0, 18, 10]],
  stairs: [[5, 10, 14, 15]],
  boiler: [[10, 0, 18, 7], [17, 7, 18, 9]],
  vault: [[5, 10, 14, 15], [10, 7, 14, 10]],
  landing: [[7, 6, 18, 10]],
  bedroom: [[0, 0, 7, 6]],
  nursery: [[7, 0, 13, 6]],
  bathroom: [[13, 0, 18, 6]],
  library: [[0, 6, 7, 10]],
  attic: [[0, 3, 18, 10]],
};

/**
 * The walls, each between the room on its low side and the room on its high side (x or z). Both
 * rooms own the half that faces them, so a room is complete whatever is open next to it. A wall with
 * one room stands on the line, or outside it if `out`.
 */
interface Wall {
  axis: "x" | "z";
  at: number;
  from: number;
  to: number;
  y: number;
  low: RoomId | null;
  high: RoomId | null;
  open?: Opening[];
  out?: boolean;
  top?: number;
  /** Where the wall starts, if not on the floor. */
  base?: number;
}
const w = (axis: "x" | "z", at: number, from: number, to: number, y: number, low: RoomId | null, high: RoomId | null, open: Opening[] = [], more: Partial<Wall> = {}): Wall => ({ axis, at, from, to, y, low, high, open, ...more });
const OUT = { out: true };
const TALL_OUT = { out: true, top: TWO };
// Beside a stair well no slab covers the storey's edge: the outer walls meet halfway up it, as the slabs do.
const HALF = SLAB / 2;
const UP = (y: number) => ({ top: y + H + HALF });
const DOWN = (y: number) => ({ base: y - HALF });
const ROOF = { out: true, top: A + 2.5 };
const WALLS: Wall[] = [
  // Ground floor.
  w("z", 0, 0, 8, G, null, "living", [], OUT),
  w("z", 0, 8, 14, G, null, "kitchen", [], OUT),
  w("z", 0, 14, 18, G, null, "pantry", [], OUT),
  w("x", 18, 0, 10, G, "pantry", null, [], { ...OUT, ...DOWN(G) }),
  w("z", 10, 14, 18, G, "pantry", null, [], OUT),
  w("z", 10, 0, 5, G, "hall", null, [], OUT),
  w("x", 0, 0, 6, G, "garden", "living", [door(0.5, 1.5), hole(4.45)]),
  w("x", 0, 6, 10, G, "garden", "hall", [door(7.6, 8.6)]),
  w("x", 8, 0, 6, G, "living", "kitchen", [door(0.8, 1.8), hole(3.3)]),
  w("z", 6, 0, 8, G, "living", "hall", [door(3, 4)]),
  w("z", 6, 8, 14, G, "kitchen", "hall", [hole(8.16), door(10, 11)]),
  w("x", 14, 0, 6, G, "kitchen", "pantry", [door(4.4, 5.4)]),
  w("x", 14, 6, 10, G, "hall", "pantry", [door(7.2, 8.2)]),
  w("z", 10, 5, 14, G, "hall", "stairs", [door(8, 10), door(12.9, 13.9)]),
  // The tall rooms' outer walls.
  w("x", 5, 10, 15, G, null, "stairs", [], { top: TWO }),
  w("x", 14, 10, 15, G, "stairs", null, [], { top: TWO }),
  w("z", 15, 5, 14, G, "stairs", null, [], { ...TALL_OUT, ...DOWN(G) }),
  w("x", -4.5, 0, 10, G, null, "garden", [], TALL_OUT),
  w("z", 0, -4.5, 0, G, null, "garden", [], TALL_OUT),
  w("z", 10, -4.5, 0, G, "garden", null, [], TALL_OUT),
  // Cellar.
  w("z", 0, 10, 18, C, null, "boiler", [], OUT),
  w("x", 18, 0, 9, C, "boiler", null, [], { ...OUT, ...UP(C) }),
  w("x", 10, 0, 7, C, null, "boiler"),
  w("z", 7, 10, 13.57, C, "boiler", "vault", [door(10.3, 11.3), hole(13.05)]),
  w("z", 7, 13.57, 17, C, "boiler", null),
  w("x", 17, 7, 9, C, null, "boiler", [], { ...OUT, ...UP(C) }),
  w("z", 9, 17, 18, C, "boiler", null, [], { ...OUT, ...UP(C) }),
  w("x", 10, 7, 10, C, null, "vault"),
  w("x", 13, 7, 10, C, null, "vault", [{ a: 8.1, b: 8.9, hi: 0.42 }]),
  w("x", 13.52, 7, 10, C, null, "vault"),
  w("z", 10, 5, 14, C, null, "vault", [door(11.6, 12.6), hole(13.05)]),
  w("x", 5, 10, 15, C, null, "vault"),
  w("x", 14, 10, 15, C, "vault", null),
  w("z", 15, 5, 14, C, "vault", null, [], { ...OUT, ...UP(C) }),
  // Upper floor.
  w("z", 0, 0, 7, U, null, "bedroom", [], OUT),
  w("z", 0, 7, 13, U, null, "nursery", [], OUT),
  w("z", 0, 13, 18, U, null, "bathroom", [], OUT),
  w("x", 18, 0, 6, U, "bathroom", null, [], OUT),
  w("x", 18, 6, 10, U, "landing", null, [], OUT),
  w("z", 10, 14, 18, U, "landing", null, [], { ...OUT, ...UP(U) }),
  w("z", 10, 0, 5, U, "library", null, [], { ...OUT, ...UP(U) }),
  w("x", 0, 0, 6, U, "garden", "bedroom"),
  w("x", 0, 6, 10, U, "garden", "library", [door(8.9, 9.9)]),
  w("z", 6, 0, 7, U, "bedroom", "library", [door(1.6, 2.6), hole(4.6)]),
  w("z", 6, 7, 13, U, "nursery", "landing", [door(9.4, 10.4)]),
  w("z", 6, 13, 18, U, "bathroom", "landing", [door(15.5, 16.5)]),
  w("x", 7, 0, 6, U, "bedroom", "nursery", [door(4.4, 5.4)]),
  w("x", 7, 6, 10, U, "library", "landing", [door(7.4, 8.4)]),
  w("x", 13, 0, 6, U, "nursery", "bathroom", [door(0.9, 1.9), hole(4.3)]),
  w("z", 10, 5, 7, U, "library", "stairs"),
  w("z", 10, 7, 14, U, "landing", "stairs", [door(7.6, 9.6), door(10.1, 11.1)]),
  // Attic.
  w("z", 3, 0, 18, A, null, "attic", [], ROOF),
  w("z", 10, 0, 18, A, "attic", null, [], { ...ROOF, ...DOWN(A) }),
  w("x", 0, 3, 10, A, null, "attic", [], ROOF),
  w("x", 18, 3, 10, A, "attic", null, [], ROOF),
];

/** Wells of the flights that join two rooms, and the drop shafts: holes in the floor above and the ceiling below. */
const CELLAR_WELL: Rect = [6.5, 13.6, 12.5, 15];
const PANTRY_WELL: Rect = [17, 3, 18, 9];
const ATTIC_WELL_E: Rect = [12.4, 8.9, 17.4, 10];
const ATTIC_WELL_W: Rect = [1.4, 8.9, 6.4, 10];

const WALL_COLOR = (r: RoomId): number => (r === "garden" ? 0xcfe0d2 : r === "boiler" || r === "vault" ? 0xb5a596 : r === "attic" ? 0xd8b98c : TALL.includes(r) || r === "living" || r === "kitchen" || r === "hall" || r === "pantry" ? 0xe9dcc3 : 0xe4d8c8);

/** A place as part of a slot name, so that a piece has the same name in every variant. */
const place = (...pos: number[]): string => pos.map((v) => Math.round(v * 10)).join("_");

function build(open: ReadonlySet<RoomId>): HouseBuilder {
  const m = new HouseBuilder();
  const on = (...rooms: RoomId[]) => rooms.every((r) => open.has(r));
  const baseOf = (r: RoomId) => ROOMS.find((x) => x.id === r)!.min[1];
  const cellarWay = on("stairs", "vault");
  const pantryWay = on("pantry", "boiler");
  const atticE = on("attic", "landing");
  const atticW = on("attic", "library");
  const chute = on("bathroom", "boiler");

  // ---- Shells: every open room has its floor, its ceiling and its side of the walls ----------------
  for (const { id } of ROOMS) {
    if (!on(id)) continue;
    m.shell(`floor-${id}`, `house/floor-${id}`, FLOOR_COLOR[id]);
    m.shell(`walls-${id}`, `house/walls-${id}`, WALL_COLOR(id));
  }
  // Every hole is always there in the shell; a lid closes it when the way through is not part of the
  // round. So a room's shell is one model whatever is open around it.
  type Hole = [room: RoomId, rect: Rect, lid: string, opens: boolean];
  const holes: Hole[] = [
    ["stairs", CELLAR_WELL, "cellar", cellarWay],
    ["pantry", PANTRY_WELL, "pantry", pantryWay],
    ["pantry", CHUTE, "shaft", chute],
    ["bathroom", CHUTE, "shaft", chute],
    ["bedroom", CHIMNEY, "shaft", on("living")],
    ["attic", CHIMNEY, "shaft", on("living")],
    ["attic", ATTIC_WELL_E, "attic", atticE],
    ["attic", ATTIC_WELL_W, "attic", atticW],
  ];
  const tops: Hole[] = [
    ["vault", CELLAR_WELL, "cellar", cellarWay],
    ["boiler", PANTRY_WELL, "pantry", pantryWay],
    ["boiler", CHUTE, "shaft", chute],
    ["pantry", CHUTE, "shaft", chute],
    ["living", CHIMNEY, "shaft", on("bedroom") || on("attic")],
    ["bedroom", CHIMNEY, "shaft", on("living", "attic")],
    ["landing", ATTIC_WELL_E, "attic", atticE],
    ["library", ATTIC_WELL_W, "attic", atticW],
  ];
  const cuts = (list: Hole[], room: RoomId, y: number): Rect[] =>
    list.filter(([r]) => r === room).map(([, rect, lid, opens]) => {
      const [x, z] = [(rect[2] - rect[0]) / 2, (rect[3] - rect[1]) / 2];
      if (!opens) m.piece(`lid-${room}-${place(rect[0], y, rect[1])}`, `house/lid-${lid}`, "large", [rect[0] + x, y - SLAB / 2, rect[1] + z], 0, FLOOR_COLOR[room], [[-x, 0, -z, x, SLAB / 2, z]], "floor");
      return rect;
    });
  for (const { id, min, max } of ROOMS) {
    if (!on(id)) continue;
    const [below, above] = [cuts(holes, id, min[1]), cuts(tops, id, max[1] + SLAB / 2)];
    for (const rect of FLOORS[id]) {
      m.slab(rect, min[1], below, `floor-${id}`, "floor", SLAB / 2);
      m.slab(rect, max[1] + SLAB / 2, above, `walls-${id}`, "floor", SLAB / 2);
    }
  }
  // The gallery around the well of the stair hall, and the balcony over the winter garden.
  if (on("stairs")) {
    m.slab([5, 10, 14, 11.5], U, [], "floor-stairs");
    m.slab([12.5, 11.5, 14, 15], U, [], "floor-stairs");
  }
  if (on("garden")) m.slab([-4.5, 8, 0, 10], U, [], "floor-garden");

  /** What fills a way into a room that is not part of the round: it looks locked from where you stand. */
  const lock = (rooms: RoomId[], axis: "x" | "z", at: number, a: number, b: number, y: number, hi = 2.1) => {
    const kind = hi < 1 ? "hole" : b - a > 1.5 ? "gate" : "door";
    const pos: Vec3 = axis === "x" ? [at, y, (a + b) / 2] : [(a + b) / 2, y, at];
    const slot = `locked-${place(...pos)}`;
    m.rooms.set(slot, rooms);
    m.piece(slot, `house/${kind}-locked`, kind === "hole" ? "small" : "large", pos, axis === "x" ? 1 : 0, 0x7a3b32, HOUSE[`${kind}Locked`], "wall");
  };
  for (const { axis, at, from, to, y, low, high, open: ways = [], out, top, base = y } of WALLS) {
    const sides = [low, high];
    for (const [i, room] of sides.entries()) {
      if (!room || !on(room)) continue;
      const other = sides[1 - i];
      const y1 = top ?? (TALL.includes(room) && y === G ? U : y + H);
      if (other) m.wall(axis, at + (i ? T / 2 : -T / 2), from, to, y, y1, ways, `walls-${room}`, T);
      else m.wall(axis, out ? at + (i ? -T : T) : at, from, to, base, y1, ways, `walls-${room}`);
    }
    if (low && high && on(low) !== on(high)) for (const o of ways) lock([low, high], axis, at, o.a, o.b, y, o.hi);
  }
  if (on("vault")) m.box("wall", 13.05, C + 0.42, 7.05, 13.47, C + H, 9.95, "walls-vault"); // over the drain
  if (on("library")) m.box("wall", 5, U + H, 9.95, 6.4, U + H + HALF, 10, "walls-library"); // beside the attic stairs
  // The attic flights climb between walls; without the attic a locked door shuts each foot.
  for (const [room, x0, x1, foot] of [["landing", 12.4, 17.4, 12.45], ["library", 1.4, 6.4, 6.35]] as [RoomId, number, number, number][]) {
    if (!on(room)) continue;
    m.wall("z", 8.85, x0, x1, U, U + H, [], `walls-${room}`);
    if (on("attic")) continue;
    m.shell(`attic-shut-${room}`, `house/attic-shut-${room}`, WALL_COLOR(room));
    m.wall("x", foot, 8.9, 10, U, U + H, [door(8.95, 9.95)], `attic-shut-${room}`);
    lock([room, "attic"], "x", foot, 8.95, 9.95, U);
  }
  if (on("attic")) {
    // The roof slopes down to the south: a low eave where only mice go.
    for (const [z0, z1, h] of EAVES.slice(0, -1)) m.box("wall", 0, A + h, z0, 18, A + 2.5, z1, "walls-attic");
    if (atticE) {
      m.shell("rail-attic-e", "house/rail-attic-e", 0x8a6a48);
      m.box("wall", 12.4, U + H, 9.95, 14, A + 0.95, 10, "rail-attic-e");
      m.box("wall", 12.35, A, 8.85, 17.4, A + 0.9, 8.9, "rail-attic-e");
      m.box("wall", 12.35, A, 8.9, 12.4, A + 0.9, 10, "rail-attic-e");
    }
    if (atticW) {
      m.shell("rail-attic-w", "house/rail-attic-w", 0x8a6a48);
      m.box("wall", 1.4, A, 8.85, 6.45, A + 0.9, 8.9, "rail-attic-w");
      m.box("wall", 6.4, A, 8.9, 6.45, A + 0.9, 10, "rail-attic-w");
    }
  }

  // Shafts: panels around the drops, open at the foot only where the drop leads to an open room.
  const panel = (slot: string, asset: string, ...b: [number, number, number, number, number, number]) => {
    m.shell(slot, asset, 0xa8553c);
    m.box("wall", ...b, slot);
  };
  for (const [room, y1] of [["living", H], ["bedroom", U + H], ["attic", A + 1.0]] as [RoomId, number][]) {
    if (!on(room)) continue;
    const y0 = baseOf(room);
    panel(`chimney-${room}`, `house/chimney-${room}`, 0.49, y0, 5.45, 0.54, y1, 6);
    panel(`chimney-${room}`, `house/chimney-${room}`, 0.05, y0 + 0.42, 5.45, 0.49, y1, 5.5);
    if (!on("living")) lock([room], "z", 5.475, 0.06, 0.48, y0, 0.42);
  }
  if (on("living") && !on("bedroom") && on("attic")) for (const b of tube(CHIMNEY)) panel("tube-chimney", "house/shaft-tube", b[0], H + SLAB / 2, b[1], b[2], A - SLAB / 2, b[3]);
  if (on("bathroom")) {
    panel("chute-bathroom", "house/chute-bathroom", 14.49, U, 0, 14.54, U + 0.95, 0.54);
    panel("chute-bathroom", "house/chute-bathroom", 14.0, U, 0, 14.05, U + 0.95, 0.54);
    panel("chute-bathroom", "house/chute-bathroom", 14.05, U + 0.42, 0.49, 14.49, U + 0.95, 0.54);
    panel("chute-bathroom", "house/chute-bathroom", 14.0, U + 0.95, 0, 14.54, U + 1.0, 0.54);
    if (!chute) lock(["bathroom"], "z", 0.515, 14.06, 14.48, U, 0.42);
  }
  if (on("pantry")) {
    panel("chute-pantry", "house/chute-pantry", 14.49, G, 0, 14.54, H, 0.54);
    panel("chute-pantry", "house/chute-pantry", 14.05, G, 0.49, 14.49, H, 0.54);
  } else if (chute) for (const b of tube(CHUTE)) panel("tube-chute", "house/shaft-tube", b[0], C + H + SLAB / 2, b[1], b[2], U - SLAB / 2, b[3]);
  if (on("boiler")) {
    panel("chute-boiler", "house/chute-boiler", 14.49, C + 1.0, 0, 14.54, C + H, 0.54);
    panel("chute-boiler", "house/chute-boiler", 14.0, C + 1.0, 0, 14.05, C + H, 0.54);
    panel("chute-boiler", "house/chute-boiler", 14.05, C + 1.0, 0.49, 14.49, C + H, 0.54);
  }

  // ---- Stairs -----------------------------------------------------------------------------------
  if (on("stairs")) {
    m.shell("stairs-main", "house/stairs-main", 0x7c4a34);
    m.flight("+x", 6.5, [13.6, 15], G, 0.2, "stairs-main");
    // The cupboard side of the flight, with a mouse door onto the cellar stairs.
    for (const [i, t] of treads(0.2).entries()) {
      const top = t.top - 0.24;
      if (top < 0.02) continue;
      m.box("wall", 6.5 + t.a, i === 19 ? 0.42 : 0, 13.6, 6.5 + t.b, top, 13.65, "stairs-main");
    }
    if (!cellarWay) {
      // The door of the cellar stairs, under the main ones, and a board on the mouse door beside it.
      m.shell("cellar-shut", "house/cellar-shut", 0x7c4a34);
      m.wall("x", 12.45, 13.65, 15, G, U - 0.24, [door(13.85, 14.85)], "cellar-shut");
      const step = treads(0.2)[19]!;
      lock(["stairs"], "z", 13.625, 6.5 + (step.a + step.b) / 2 - 0.21, 6.5 + (step.a + step.b) / 2 + 0.21, G, 0.42);
      lock(["stairs"], "x", 12.45, 13.85, 14.85, G);
    }
  }
  m.shell("stairs-cellar", "house/stairs-cellar", 0x6d5a4e);
  m.shell("stairs-pantry", "house/stairs-pantry", 0x6d5a4e);
  // The cellar flight goes down westward right under the main one; shut, it is a boarded-up stairwell.
  if (cellarWay) m.flight("+x", 6.5, [13.6, 15], C, 0.2, "stairs-cellar", { base: C });
  else if (on("vault")) {
    m.shell("vault-shut", "house/vault-shut", 0x6d5a4e);
    m.box("wall", 6.5, C, 13.6, 12.5, C + H, 15, "vault-shut");
    lock(["vault"], "x", 6.42, 13.8, 14.8, C);
  }
  if (pantryWay) m.flight("+z", 3, [17, 18], C, 0.2, "stairs-pantry", { base: C });
  else if (on("boiler")) {
    m.shell("boiler-shut", "house/boiler-shut", 0x6d5a4e);
    m.box("wall", 17, C, 3, 18, C + H, 9, "boiler-shut");
    lock(["boiler"], "z", 2.92, 17, 18, C);
  }
  m.shell("stairs-garden", "house/stairs-iron", 0x4d6b5b);
  if (on("garden")) m.flight("+z", 2, [-4.5, -3.5], G, 0.2, "stairs-garden", { thick: 0.16 });
  m.shell("stairs-attic-e", "house/stairs-attic-e", 0x8a6a48);
  m.shell("stairs-attic-w", "house/stairs-attic-w", 0x8a6a48);
  if (atticE) m.flight("+x", 12.4, [8.9, 10], U, 0.15, "stairs-attic-e", { base: U });
  if (atticW) m.flight("-x", 6.4, [8.9, 10], U, 0.15, "stairs-attic-w", { base: U });
  // Railings, higher than a jump from the floor: a mouse slips under and drops, the cat takes the stairs.
  const rail = (room: RoomId, x0: number, z0: number, x1: number, z1: number, y: number) => {
    m.shell(`rail-${room}`, `house/rail-${room}`, 0x5a3a2a);
    m.box("wall", x0, y + 0.42, z0, x1, y + 0.95, z1, `rail-${room}`);
  };
  if (on("stairs")) {
    rail("stairs", 5, 11.45, 9.0, 11.5, U);
    rail("stairs", 9.42, 11.45, 12.5, 11.5, U);
    rail("stairs", 12.5, 11.5, 12.55, 13.6, U);
  }
  if (on("garden")) rail("garden", -3.5, 8, 0, 8.05, U);
  if (pantryWay) {
    rail("pantry", 16.95, 3, 17, 8.9, G);
    rail("pantry", 17, 2.95, 18, 3, G);
  }

  // ---- Furniture --------------------------------------------------------------------------------
  const here = (pos: Vec3) => {
    const room = houseRoomAt([pos[0], pos[1] + 0.09, pos[2]]);
    return room !== null && on(room);
  };
  const big = (slot: string, asset: string, pos: Vec3, q: 0 | 1 | 2 | 3, color: number, boxes: LocalBox[]) => here(pos) && m.piece(slot, asset, "large", pos, q, color, boxes);
  const small = (slot: string, asset: string, pos: Vec3, q: 0 | 1 | 2 | 3, color: number, boxes: LocalBox[]) => here(pos) && m.piece(slot, asset, "small", pos, q, color, boxes);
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

  // Winter garden: rows of planting tables under glass, the lemon tree, the iron stairs.
  big("tree", "house/lemon-tree", [-1.6, G, 6.0], 0, 0x5d8f45, HOUSE.tree);
  big("planting-1", "house/planting-table", [-2.7, G, 2.6], 0, 0x6f8f62, [...raised(0.7, 2.4, 0.8), [-0.3, 0.8, -1.15, 0.3, 0.92, 1.15]]);
  big("planting-2", "house/planting-table-short", [-1.5, G, 3.1], 0, 0x6f8f62, [...raised(0.7, 1.6, 0.8), [-0.3, 0.8, -0.75, 0.3, 0.92, 0.75]]);
  big("cactus-steps", "house/plant-steps", [-0.5, G, 3.2], 3, 0x86a06f, steps(1.6, 3, 0.3, 0.28));
  big("potting", "house/potting-table", [-1.6, G, 9.6], 2, WOOD, tableBoxes(1.6, 0.6, 0.8));
  big("rain-barrel", "house/rain-barrel", [-0.45, G, 6.75], 0, 0x44708a, [[-0.32, 0, -0.32, 0.32, 0.85, 0.32]]);
  small("pot-stack", "house/pot-stack", [-2.6, G, 9.65], 0, 0xb5613c, [[-0.22, 0, -0.22, 0.22, 0.46, 0.22]]);

  // Pantry: two islands of open shelves are the mice's staircases; the cheese safe at the end.
  big("rack-a", "house/pantry-shelves", [15.65, G, 2.4], 1, 0xc79a55, lowShelves(2.4, 0.5));
  big("rack-b", "house/pantry-shelves", [15.65, G, 6.9], 1, 0xc79a55, lowShelves(2.4, 0.5));
  big("cheese-safe", "house/cheese-safe", [16.7, G, 0.32], 0, 0xf2b53a, [[-0.5, 0, -0.3, 0.5, 0.9, 0.3]]);
  small("flour", "house/flour-sacks", [15.9, G, 0.35], 0, 0xe9dcc3, [[-0.28, 0, -0.28, 0.28, 0.46, 0.28]]);
  small("onions", "house/crate", [14.35, G, 9.65], 0, WOOD, HOUSE.crate);
  small("ladder", "house/step-stool", [15.65, G, 5.38], 2, WOOD, steps(0.5, 2, 0.4, 0.25));

  // Stair hall: the clock tower beside the stairs, the piano, the cat's basket.
  big("clock-tower", "house/clock-tower", [9.55, G, 12.9], 0, 0x6e3f2c, HOUSE.clock);
  big("beam", "house/garland-beam", [9.21, U - 0.08, 11.95], 0, 0xf2b53a, [[-0.21, 0, -0.45, 0.21, 0.08, 0.45]]);
  big("piano", "house/piano", [5.36, G, 11.6], 1, 0x2d2a33, HOUSE.piano);
  big("piano-bench", "house/piano-bench", [6.3, G, 11.6], 1, RED, raised(0.8, 0.4, 0.47, 0.05));
  big("sideboard", "house/sideboard", [11.6, G, 13.2], 2, DARK, raised(1.6, 0.42, 0.85, 0.07));
  small("cat-basket", "house/cat-basket", [13.3, G, 11.3], 0, 0xe47c2c, [[-0.4, 0, -0.4, 0.4, 0.1, 0.4]]);
  big("gallery-chest", "house/chest", [6.0, U, 10.4], 0, WOOD, [[-0.5, 0, -0.28, 0.5, 0.45, 0.28]]);
  big("gallery-sofa", "house/settle", [13.65, U, 12.6], 3, RED, raised(1.4, 0.5, 0.52, 0.06));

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
  big("books-1", "flat/bookcase", [3.48, U, 6.76], 0, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
  big("books-2", "flat/bookcase", [5.42, U, 6.76], 0, DARK, [[-0.9, 0, -0.25, 0.9, 1.9, 0.25]]);
  big("globe", "house/globe", [3.2, U, 8.0], 0, 0x3f7f9a, HOUSE.globe);
  big("desk", "house/desk", [0.45, U, 7.2], 1, 0x6e3f2c, tableBoxes(1.5, 0.7, 0.77));
  small("desk-stool", "flat/stool", [1.2, U, 7.4], 0, WOOD, tableBoxes(0.36, 0.36, 0.42, 0.05, 0.05));
  small("folios", "house/book-steps", [5.6, U, 8.5], 2, 0xb8463a, steps(0.6, 3, 0.12, 0.25));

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

  // ---- Objects to turn into (spec hider-disguise): one within 3 m of every hiding spot -----------
  const P: Record<string, { b: LocalBox; c: number }> = {
    mug: { b: [-0.102, 0, -0.102, 0.174, 0.201, 0.102], c: 0xe0603f },
    jar: { b: [-0.108, 0, -0.108, 0.108, 0.285, 0.116], c: 0xf2b53a },
    book: { b: [-0.134, 0, -0.172, 0.127, 0.096, 0.194], c: 0x3f5f9a },
    cactus: { b: [-0.104, 0, -0.097, 0.105, 0.403, 0.097], c: 0x4f9a4a },
    slipper: { b: [-0.083, 0, -0.164, 0.083, 0.166, 0.164], c: 0xc78a9a },
  };
  const counts: Record<string, number> = {};
  const put = (y: number, ...items: [keyof typeof P, number, number, number?][]) => {
    for (const [kind, x, z, dy] of items) {
      // Counted over the whole house, so an object keeps its name whatever is open.
      const n = (counts[kind] = (counts[kind] ?? 0) + 1);
      if (!here([x, y + (dy ?? 0), z])) continue;
      m.piece(`${kind}-${n}`, `flat/${kind}`, "small", [x, y + (dy ?? 0), z], 0, P[kind]!.c, [P[kind]!.b]);
    }
  };
  put(G,
    // living, kitchen, hall
    ["book", 3.41, 1.92, 0.45], ["cactus", 5.38, 0.17, 1.35], ["mug", 0.75, 3.75], ["book", 6.95, 5.7], ["slipper", 5.0, 5.7], ["cactus", 7.3, 3.0],
    ["mug", 11.36, 2.21, 0.77], ["jar", 13.52, 0.42, 0.9], ["jar", 13.42, 3.7, 0.9], ["jar", 9.3, 0.3], ["mug", 9.5, 5.7], ["cactus", 12.5, 5.7],
    ["slipper", 1.17, 9.26], ["slipper", 1.45, 9.2], ["slipper", 4.75, 9.0], ["slipper", 12.6, 9.75], ["book", 1.75, 6.4], ["mug", 7.3, 6.31, 0.5], ["book", 1.48, 9.74, 0.4], ["cactus", 11.55, 6.3],
    // stair hall
    ["book", 5.3, 10.55], ["mug", 12.1, 13.2, 0.85], ["cactus", 13.7, 10.4], ["book", 7.3, 13.3]);
  put(G,
    // winter garden: the home of the cactus
    ["cactus", -0.35, 2.7, 0.9], ["cactus", -0.35, 3.6, 0.9], ["cactus", -0.65, 3.1, 0.6], ["cactus", -2.7, 1.7, 0.92], ["cactus", -2.4, 5.2], ["cactus", -0.3, 9.7], ["jar", -1.1, 9.6, 0.8], ["mug", -2.0, 9.7, 0.8], ["cactus", -3.2, 0.3]);
  put(G,
    // pantry: the home of the jar
    ["jar", 15.65, 1.5, 0.46], ["jar", 15.65, 1.4, 0.92], ["jar", 15.6, 6.0, 0.46], ["jar", 15.65, 5.95, 0.92], ["jar", 15.0, 4.1], ["jar", 16.75, 5.4], ["jar", 14.35, 0.9], ["mug", 16.6, 8.5], ["jar", 15.4, 9.75]);
  put(C, ["mug", 14.2, 6.65, 0.82], ["slipper", 15.4, 1.0], ["slipper", 11.6, 0.8], ["jar", 10.4, 4.3], ["mug", 16.7, 5.6], ["slipper", 13.9, 4.9],
    ["jar", 5.4, 12.2, 0.46], ["jar", 7.05, 11.1], ["jar", 10.35, 9.3, 0.46], ["jar", 12.6, 7.4], ["jar", 11.4, 13.4], ["jar", 6.0, 13.2], ["mug", 13.6, 10.4], ["jar", 13.7, 13.8]);
  put(U, ["book", 6.2, 10.4, 0.45], ["cactus", 13.6, 14.6], ["mug", 7.3, 10.25]);
  put(U, ["cactus", -0.4, 8.4], ["cactus", -2.6, 9.7]);
  put(U,
    ["slipper", 3.0, 2.75], ["slipper", 3.25, 2.8], ["book", 5.3, 0.25, 0.55], ["mug", 6.65, 2.3, 0.76], ["slipper", 1.6, 4.8], ["cactus", 6.6, 5.7], ["mug", 1.75, 0.3],
    ["book", 8.3, 3.1, 0.46], ["mug", 8.4, 5.3], ["book", 11.0, 2.3], ["slipper", 12.6, 2.6], ["cactus", 10.85, 0.3],
    ["slipper", 14.9, 4.2], ["mug", 17.7, 4.6, 0.8], ["jar", 17.75, 5.2, 0.8], ["slipper", 15.3, 0.35], ["cactus", 17.75, 2.4],
    ["book", 0.4, 7.6, 0.77], ["mug", 0.45, 6.8, 0.77], ["book", 3.1, 9.0 - 0.45], ["book", 5.2, 7.2], ["mug", 0.3, 6.2], ["book", 1.1, 8.6],
    ["slipper", 14.9, 6.9], ["mug", 13.6, 6.32, 0.45], ["book", 10.2, 9.7], ["cactus", 17.6, 6.4]);
  put(A, ["book", 3.4, 5.4], ["book", 5.6, 7.1, 0.5], ["slipper", 6.6, 9.7], ["jar", 11.4, 7.6, 0.45], ["mug", 10.4, 5.5], ["book", 12.0, 5.0], ["jar", 15.9, 6.2], ["cactus", 11.3, 8.95, 0.4], ["book", 1.1, 4.8], ["jar", 16.0, 8.4]);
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
  spot("on-rack-b", "pantry", "on", "fair", [15.55, 0.92, 7.0], "P-rack-b2"),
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
  spot("under-cask", "vault", "under", "safe", [9.0, C, 11.7], "V-cask-e"),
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
  { id: "window-corner", room: "living", pos: [7.5, G, 2.3], near: "L-e" },
  { id: "table-foot", room: "kitchen", pos: [13.6, G, 4.4], near: "K-e" },
  { id: "hall-corner", room: "hall", pos: [13.65, G, 6.85], near: "H-east" },
  { id: "gallery-end", room: "stairs", pos: [13.65, U, 14.2], near: "Y-top" },
  { id: "balcony-end", room: "garden", pos: [-4.2, U, 9.6], near: "G-balcony-w" },
  { id: "pantry-end", room: "pantry", pos: [16.2, G, 9.7], near: "P-n" },
  { id: "drying-corner", room: "boiler", pos: [17.6, C, 1.2], near: "B-stair-foot" },
  { id: "vault-nook", room: "vault", pos: [13.6, C, 12.9], near: "V-nook" },
  { id: "landing-end", room: "landing", pos: [17.6, U, 6.8], near: "Y-far" },
  { id: "vanity-corner", room: "bedroom", pos: [6.65, U, 1.3], near: "R-east" },
  { id: "castle-corner", room: "nursery", pos: [12.7, U, 4.2], near: "N-east" },
  { id: "bath-corner", room: "bathroom", pos: [17.65, U, 1.2], near: "T-se" },
  { id: "secret-walk", room: "library", pos: [6.7, U, 6.4], near: "I-secret-e" },
  { id: "hat-corner", room: "attic", pos: [0.9, A, 8.2], near: "A-west" },
  { id: "eave", room: "attic", pos: [9.0, A, 3.3], near: "A-eave-m" },
];

/** One mouse hole per room that can have one; a variant uses two of them. */
export const HOUSE_HOLES: (Spot & { room: RoomId })[] = [
  { id: "hall-hole", room: "hall", pos: [0.24, G, 9.2], near: "H-west" },
  { id: "stairs-hole", room: "stairs", pos: [13.75, G, 14.75], near: "S-ne" },
  { id: "living-hole", room: "living", pos: [0.24, G, 1.8], near: "L-sw" },
  { id: "bathroom-hole", room: "bathroom", pos: [17.76, U, 3.4], near: "T-basin" },
  { id: "kitchen-hole", room: "kitchen", pos: [8.24, G, 2.6], near: "K-w" },
  { id: "garden-hole", room: "garden", pos: [-4.26, G, 9.6], near: "G-hole" },
  { id: "pantry-hole", room: "pantry", pos: [14.24, G, 6.9], near: "P-hall" },
  { id: "vault-hole", room: "vault", pos: [5.24, C, 13.2], near: "V-stair-foot" },
  { id: "landing-hole", room: "landing", pos: [17.76, U, 6.9], near: "Y-far" },
  { id: "library-hole", room: "library", pos: [0.24, U, 8.4], near: "I-west" },
  { id: "bedroom-hole", room: "bedroom", pos: [0.24, U, 4.8], near: "R-chimney" },
  { id: "attic-hole", room: "attic", pos: [17.76, A, 7.4], near: "A-east" },
];

const CAT_STARTS: Record<HouseVariant["cat"], Start> = {
  hall: { pos: [8.4, G, 8.2], yaw: -Math.PI / 2 },
  stairs: { pos: [12.4, G, 11.6], yaw: -Math.PI / 2 },
  gallery: { pos: [11.4, U, 10.8], yaw: -Math.PI / 2 },
  landing: { pos: [11.0, U, 7.8], yaw: -Math.PI / 2 },
  vault: { pos: [12.1, C, 11.0], yaw: -Math.PI / 2 },
  living: { pos: [3.5, G, 4.4], yaw: Math.PI },
};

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
    ["L-door", 3.5, 5.3], ["L-nw", 1.2, 4.6], ["L-tv", 1.65, 4.45], ["L-chimney", 0.3, 5.05], ["L-shaft", 0.27, 5.72],
    ["L-seat", 3.6, 0.6, 0.45], ["L-back", 3.9, 0.17, 0.9], ["L-shelf", 5.0, 0.17, 1.35],
  ]);
  add("kitchen", G, [
    ["K-door-w", 8.9, 1.3], ["K-w", 8.8, 3.6], ["K-mid", 10.8, 4.0], ["K-se", 12.7, 1.6], ["K-door", 10.5, 5.3], ["K-fridge", 9.1, 5.6],
    ["K-chair-front", 9.6, 1.8], ["K-chair", 9.6, 2.5, 0.46], ["K-table", 10.3, 2.5, 0.77], ["K-stool-front", 11.6, 1.0], ["K-e", 12.6, 4.4], ["K-stool", 12.6, 1.0, 0.6], ["K-counter", 13.45, 1.0, 0.9],
  ]);
  add("hall", G, [
    ["H-west", 0.9, 8.1], ["H-living", 3.5, 7.0], ["H-wardrobe", 4.4, 8.7], ["H-mid", 7.0, 8.1], ["H-fridge", 8.4, 7.0], ["H-kitchen", 10.5, 7.0], ["H-arch", 9.0, 9.2], ["H-bench", 11.9, 8.9], ["H-east", 13.3, 7.7],
  ]);
  add("garden", G, [
    ["G-living", -0.7, 1.0], ["G-aisle", -2.1, 1.1], ["G-stair-side", -3.25, 4.3], ["G-foot", -3.7, 1.4], ["G-barrel", -0.6, 5.3], ["G-hall", -0.7, 8.1], ["G-tree", -2.7, 7.2], ["G-tree-n", -2.45, 7.8], ["G-north", -2.2, 8.7], ["G-hole", -3.8, 9.2],
    ["G-balcony", -1.6, 9.0, U], ["G-balcony-w", -4.0, 8.8, U],
  ]);
  onFlight("garden", "G-stair", "z", 2, 0.2, -4.0, G);
  add("pantry", G, [
    ["P-kitchen", 14.7, 4.9], ["P-hall", 14.25, 7.6], ["P-s", 16.3, 0.9], ["P-se", 17.4, 1.6], ["P-mid", 16.4, 4.4], ["P-e", 16.4, 7.0],  ["P-n", 15.6, 9.0], ["P-stair", 17.5, 9.5],
    ["P-rack-a0", 16.3, 3.35], ["P-rack-a1", 15.65, 3.35, 0.46], ["P-rack-b0", 16.3, 7.85], ["P-rack-b1", 15.65, 7.85, 0.46], ["P-rack-b2", 15.65, 6.9, 0.92], ["P-flour", 15.9, 0.35, 0.46], ["P-safe", 16.6, 0.35, 0.9],
  ]);
  onFlight("pantry", "P-stair", "z", 3, 0.2, 17.5, C);
  add("stairs", G, [
    ["S-arch", 9.0, 10.8], ["S-west", 6.6, 10.85], ["S-foot", 5.9, 14.2], ["S-nw", 7.2, 12.9], ["S-clock-w", 8.4, 12.9], ["S-clock-e", 10.6, 12.6], ["S-sideboard", 11.6, 12.5], ["S-east", 13.2, 12.5], ["S-ne", 13.3, 14.3], 
    ["S-clock-0", 9.2, 12.9], ["S-clock-1", 9.85, 12.85, 0.48], ["S-clock-2", 9.25, 12.85, 0.96], ["S-clock-3", 9.85, 12.85, 1.44], ["S-clock-4", 9.25, 12.85, 1.92], ["S-clock-5", 9.85, 12.85, 2.4], ["S-clock-6", 9.21, 12.7, 2.88],
    ["Y-beam", 9.21, 11.1, U], ["Y-west", 6.2, 11.05, U], ["Y-south", 11.4, 10.8, U], ["Y-east", 12.85, 11.4, U], ["Y-chest", 5.9, 11.1, U], ["Y-top", 13.1, 14.3, U],
  ]);
  onFlight("stairs", "S-up", "x", 6.5, 0.2, 14.3, G);
  onFlight("stairs", "V-stair", "x", 6.5, 0.2, 14.3, C);
  add("boiler", C, [
    ["B-stair-foot", 17.4, 2.4], ["B-chute", 14.9, 1.4], ["B-heap", 14.27, 0.27, 0.1], ["B-south", 12.7, 1.3], ["B-coal", 11.4, 2.2], ["B-boiler-w", 11.4, 4.0], ["B-boiler-n", 12.7, 5.0], ["B-boiler-e", 14.2, 3.6], ["B-bench", 14.8, 5.7], ["B-sheets", 16.7, 3.4], ["B-door", 10.95, 6.4],
    ["B-crate", 10.4, 2.1, 0.42], ["B-coal-top", 10.6, 1.2, 0.6], ["B-pipe", 11.4, 0.25, 1.02],
  ]);
  add("vault", C, [
    ["V-pass-s", 11.0, 7.6], ["V-pass-n", 12.1, 9.4], ["V-drain-n", 13.26, 10.5], ["V-door", 12.1, 11.0], ["V-barrels", 8.6, 10.4], ["V-barrel-e", 9.35, 10.85], ["V-cask-n", 8.6, 13.05], ["V-cask-e", 10.3, 12.0], ["V-roots", 9.5, 12.9], ["V-nook", 13.4, 13.9], ["V-stair-foot", 5.8, 14.2], ["V-rack-0", 6.0, 10.9], ["V-rack-1", 5.32, 11.0, 0.46],
  ]);
  add("landing", U, [
    ["Y-landing-w", 8.6, 8.8], ["Y-library", 7.8, 7.9], ["Y-nursery", 9.9, 7.0], ["Y-linen", 12.7, 7.2], ["Y-bath", 14.6, 7.4], ["Y-bath-door", 16.0, 7.0], ["Y-far", 17.4, 7.95], ["Y-plant", 17.66, 7.9], ["Y-behind", 17.66, 9.4], ["Y-attic-foot", 11.9, 9.4],
  ]);
  add("bedroom", U, [
    ["R-library", 2.1, 5.3], ["R-nursery", 6.4, 4.9], ["R-west", 1.4, 2.5], ["R-screen", 2.0, 0.55], ["R-screen-e", 2.35, 0.8], ["R-foot", 4.0, 3.3], ["R-bed-w", 2.55, 1.6], ["R-east", 5.6, 2.0], ["R-chimney", 0.27, 5.1], ["R-step", 4.0, 2.65, 0.36], ["R-bed", 4.0, 1.7, 0.62],
  ]);
  add("nursery", U, [
    ["N-bedroom", 7.7, 4.9], ["N-door", 9.9, 5.2], ["N-cot", 8.6, 1.7], ["N-doll", 9.9, 1.3], ["N-castle", 12.1, 2.7], ["N-bath", 12.4, 1.4], ["N-east", 12.3, 4.6],
    ["N-doll-1", 8.85, 0.72], ["N-doll-2", 9.4, 0.72, 0.46], ["N-doll-25", 10.35, 0.72, 0.46], ["N-doll-3", 9.8, 0.72, 0.92],
  ]);
  add("bathroom", U, [
    ["T-nursery", 13.6, 1.4], ["T-se", 17.2, 1.5], ["T-mid", 15.3, 4.4], ["T-basin", 17.0, 4.3], ["T-door", 16.0, 5.3], ["T-towels", 14.65, 5.5], ["T-towels-s", 13.85, 3.7], ["T-bath-e", 17.2, 2.2], ["T-hamper", 16.95, 1.75], ["T-chute", 14.27, 1.0], ["T-step", 14.75, 2.9, 0.28], ["T-rim", 15.5, 2.9, 0.12],
  ]);
  add("library", U, [
    ["I-balcony", 0.7, 9.4], ["I-west", 1.5, 8.4], ["I-bedroom", 2.1, 6.7], ["I-globe", 3.2, 7.3], ["I-landing", 6.4, 7.9], ["I-attic-foot", 6.68, 9.45], ["I-secret-e", 6.62, 6.45], ["I-secret", 4.81, 6.28], ["I-desk", 1.4, 6.6], ["I-stool", 1.2, 7.4, 0.42], ["I-desk-top", 0.5, 7.2, 0.77],
  ]);
  onFlight("attic", "A-up-e", "x", 12.4, 0.15, 9.45, U);
  onFlight("attic", "A-up-w", "x", 6.4, -0.15, 9.45, U);
  add("attic", A, [
    ["A-top-w", 0.9, 9.4], ["A-west", 1.0, 7.6], ["A-eave-w", 3.0, 4.2], ["A-eave-w2", 3.0, 3.4], ["A-trunks", 5.0, 5.2], ["A-trunk-front", 4.2, 6.9], ["A-chimney-s", 8.6, 5.1], ["A-mid", 10.2, 6.6], ["A-carpet-w", 9.7, 8.35], ["A-carpets", 12.02, 9.3], ["A-eave-m", 9.0, 3.4], ["A-eave-e", 14.5, 4.2], ["A-eave-en", 14.5, 4.8], ["A-eave-e2", 14.5, 3.4], ["A-plane", 12.7, 5.8], ["A-plane-n", 14.6, 7.6], ["A-east", 17.4, 6.3], ["A-top-e", 17.7, 9.45],
    ["A-trunk", 4.2, 6.0, 0.5], ["A-wing", 13.6, 7.6, 0.58], ["A-plane-top", 13.6, 6.6, 0.95], ["A-shaft", 0.27, 5.1],
  ]);
  if (out.some((w, i) => out.findIndex((v) => v.id === w.id) !== i)) throw new Error("duplicate house waypoint");
  return out;
})();

/**
 * Where mice start and where they look, degrees (0 is north, 90 east): out into the room, with room for the camera
 * behind them, whichever neighbours of the room are open (test/client/start-view.test.ts looks at each).
 */
const MOUSE_SPAWNS: (Start & { room: RoomId })[] = (
  [
    ["living", 1.5, G, 2.4, 60], ["living", 5.0, G, 4.6, -105], ["living", 6.7, G, 1.4, -20], ["kitchen", 9.0, G, 2.6, 20], ["kitchen", 12.6, G, 4.6, -105], ["kitchen", 11.4, G, 0.6, -70],
    ["hall", 2.4, G, 8.2, 105], ["hall", 12.4, G, 8.0, -95], ["hall", 4.4, G, 7.6, -80], ["stairs", 7.4, G, 12.4, 115], ["stairs", 6.0, G, 13.4, 145], ["stairs", 13.0, G, 13.6, -165],
    ["garden", -1.9, G, 5.2, 10], ["garden", -1.0, G, 8.8, -140], ["garden", -2.9, G, 0.9, 80], ["pantry", 14.8, G, 3.6, 15], ["pantry", 16.3, G, 5.8, -20], ["pantry", 16.0, G, 8.4, -165],
    ["boiler", 14.2, C, 2.4, 10], ["boiler", 11.6, C, 5.4, -170], ["boiler", 17.4, C, 2.0, -20], ["vault", 7.6, C, 13.2, -80], ["vault", 12.0, C, 8.4, -30], ["vault", 11.6, C, 12.0, -145],
    ["landing", 8.4, U, 9.0, 125], ["landing", 15.2, U, 8.2, -95], ["landing", 16.6, U, 7.4, -90], ["bedroom", 2.6, U, 3.6, 85], ["bedroom", 5.8, U, 5.2, -120], ["bedroom", 5.8, U, 1.4, -15],
    ["nursery", 9.0, U, 4.4, 150], ["nursery", 10.4, U, 2.2, -10], ["nursery", 8.9, U, 5.4, 105], ["bathroom", 15.0, U, 5.0, 130], ["bathroom", 17.0, U, 1.4, -5], ["library", 4.6, U, 8.4, 100], ["library", 2.0, U, 7.8, -135], ["library", 5.6, U, 7.6, -80],
    ["attic", 3.2, A, 7.6, 125], ["attic", 11.4, A, 5.6, -30], ["attic", 15.6, A, 7.4, -170], ["attic", 8.4, A, 8.0, -130],
  ] as [RoomId, number, number, number, number][]
).map(([room, x, y, z, deg]) => ({ room, pos: [x, y, z], yaw: (deg * Math.PI) / 180 }));

/** South windows, by the middle of their glass at floor height: the sun comes in only here. */
const WINDOWS: { room: RoomId; x: number; y: number }[] = [
  { room: "garden", x: -3.3, y: G }, { room: "garden", x: -1.2, y: G }, { room: "garden", x: -2.25, y: U }, { room: "living", x: 3.15, y: G }, { room: "kitchen", x: 10.92, y: G },
  { room: "bedroom", x: 5.3, y: U }, { room: "nursery", x: 10.9, y: U }, { room: "bathroom", x: 15.5, y: U },
];

/** The flat's window as panes around the glazing bars, through the south wall. */
const panes = (x: number, y: number): { min: Vec3; max: Vec3 }[] =>
  [[-0.98, -0.47], [-0.42, 0.42], [0.47, 0.98]].flatMap(([a, b]) => [[0.98, 1.725], [1.767, 2.29]].map(([y0, y1]) => ({ min: [x + a!, y + y0!, -WALL_T - 0.01] as Vec3, max: [x + b!, y + y1!, 0.01] as Vec3 })));

/** Stairs and shafts join two rooms; what shuts them stands in one. */
const JOINS: Record<string, RoomId[]> = {
  "stairs-cellar": ["stairs", "vault"],
  "stairs-pantry": ["pantry", "boiler"],
  "stairs-attic-e": ["landing", "attic"],
  "stairs-attic-w": ["library", "attic"],
  "rail-attic-e": ["attic", "landing"],
  "rail-attic-w": ["attic", "library"],
  "stairs-main": ["stairs"],
  "stairs-garden": ["garden"],
  "cellar-shut": ["stairs"],
  "vault-shut": ["vault"],
  "boiler-shut": ["boiler"],
  "tube-chimney": ["living", "attic"],
  "tube-chute": ["bathroom", "boiler"],
};
function roomsOf(p: Placement, locked: ReadonlyMap<string, RoomId[]>): RoomId[] {
  const named = /^(?:floor|walls|rail|chimney|chute|attic-shut|lid)-([a-z]+)/.exec(p.slot)?.[1];
  const room = ROOMS.find((x) => x.id === named)?.id ?? houseRoomAt([p.pos[0], p.pos[1] + 0.09, p.pos[2]]);
  const rooms = locked.get(p.slot) ?? JOINS[p.slot] ?? (room ? [room] : []);
  if (!rooms.length) throw new Error(`${p.slot} is in no room`);
  return rooms;
}

/**
 * The frame a shell's model is made in: the middle of its room at floor height for what belongs to
 * a room, the bottom centre for stairs, shafts and what shuts them. (Furniture has its place anyway.)
 */
function shellFrame(slot: string, boxes: readonly Box[]): Vec3 {
  const room = ROOMS.find((x) => new RegExp(`^(floor|walls|rail|chimney|chute|attic-shut)-${x.id}(-[ew])?$`).test(slot));
  const rects: Rect[] = room ? FLOORS[room.id] : boxes.map((b) => [b.min[0], b.min[2], b.max[0], b.max[2]]);
  const mid = (i: 0 | 1) => Math.round(((Math.min(...rects.map((q) => q[i])) + Math.max(...rects.map((q) => q[i + 2]!))) / 2) * 1000) / 1000;
  return [mid(0), room ? room.min[1] : Math.min(...boxes.map((b) => b.min[1])), mid(1)];
}

/** The attic under its sloped roof: from z, to z, the height over its floor. */
const EAVES = [[3, 3.9, 0.44], [3.9, 4.5, 1.1], [4.5, 5.2, 1.75], [5.2, 10, 2.5]] as const;

/**
 * What is solid or shut up for good, so that nobody ever looks into it and nothing is drawn there: under the flights
 * that reach the floor, the boarded-up stairwells, the foot of the attic stairs behind its locked door, and the
 * walled-up corner over the drain of the vault.
 */
function shutUp(boxes: readonly MapBox[]): Box[] {
  const of = (slot: string) => boxes.filter((b) => b.slot === slot);
  /** A flight in steps of five, from the floor `base` up. */
  const under = (slot: string, base?: number) => {
    const treads = of(slot).filter((b) => b.kind === "floor");
    return Array.from({ length: Math.ceil(treads.length / 5) }, (_, n) => treads.slice(n * 5, n * 5 + 5)).map(
      (five): Box => ({
        min: [0, 1, 2].map((i) => (i === 1 && base !== undefined ? base : Math.min(...five.map((b) => b.min[i]!)))) as Vec3,
        max: [0, 1, 2].map((i) => Math.max(...five.map((b) => b.max[i]!))) as Vec3,
      }),
    );
  };
  const foot = (room: string, [x0, z0, x1, z1]: Rect): Box[] => (of(`attic-shut-${room}`).length ? [{ min: [x0, U, z0 - 0.05], max: [x1, U + H, z1] }] : []);
  return [
    ...["stairs-attic-e", "stairs-attic-w", "stairs-cellar", "stairs-pantry"].flatMap((slot) => under(slot)),
    ...(of("cellar-shut").length ? under("stairs-main", G) : []),
    ...foot("landing", ATTIC_WELL_E),
    ...foot("library", ATTIC_WELL_W),
    ...["vault-shut", "boiler-shut"].flatMap(of),
    ...(of("floor-vault").length ? [{ min: [13.05, C, 7], max: [14, C + H, 10] } satisfies Box] : []),
  ];
}

/** The open rooms as ghosts know them, with the floors between two of them: a ghost flies through those. */
function ghostSpace(rooms: readonly MapRoom[], boxes: readonly MapBox[]): Box[] {
  const air = rooms.flatMap(({ id, min, max }) =>
    id === "attic"
      ? EAVES.map(([z0, z1, h]): Box => ({ min: [min[0], min[1], z0], max: [max[0], min[1] + h, z1] }))
      : FLOORS[id].map(([x0, z0, x1, z1]): Box => ({ min: [x0, min[1], z0], max: [x1, max[1], z1] })),
  );
  const floors = air.flatMap((a) =>
    air.flatMap((b): Box[] => {
      const [x0, z0, x1, z1] = [Math.max(a.min[0], b.min[0]), Math.max(a.min[2], b.min[2]), Math.min(a.max[0], b.max[0]), Math.min(a.max[2], b.max[2])];
      return Math.abs(b.min[1] - a.max[1] - SLAB) < 1e-6 && x0 < x1 && z0 < z1 ? [{ min: [x0, a.max[1], z0], max: [x1, b.min[1], z1] }] : [];
    }),
  );
  return shrink([...air, ...floors], BODY.ghostRadius, shutUp(boxes));
}

/** Places in a flight belong to the way between two rooms, not to a room. */
function fits(open: ReadonlySet<RoomId>, id: string): boolean {
  if (id.startsWith("V-stair") && id !== "V-stair-foot") return open.has("stairs") && open.has("vault");
  if (/^P-stair\d/.test(id)) return open.has("pantry") && open.has("boiler");
  if (id.startsWith("A-up-e")) return open.has("attic") && open.has("landing");
  if (id.startsWith("A-up-w")) return open.has("attic") && open.has("library");
  return true;
}

const CHEESE_ROUTE = { min: 10, max: 40 };
export const ALL_ROOMS: readonly RoomId[] = ROOMS.map((r) => r.id);
const cache = new Map<string, MapDef>();

/** The house with some rooms open, as a playable map; built once per variant. */
export function houseOf(v: Pick<HouseVariant, "id" | "rooms" | "cat" | "holes">): MapDef {
  const known = cache.get(v.id);
  if (known) return known;
  const open: ReadonlySet<RoomId> = new Set(v.rooms);
  const here = <T extends { room: RoomId }>(list: readonly T[]) => list.filter((x) => open.has(x.room));
  const m = build(open);
  const waypoints = here(HOUSE_WAYPOINTS).filter((x) => fits(open, x.id));
  const ids = new Set(waypoints.map((x) => x.id));
  const rooms = ROOMS.filter((r) => open.has(r.id)).map((r) => ({ ...r, floors: FLOORS[r.id] }));
  const edge = (i: 0 | 1 | 2, of: "min" | "max") => Math[of](...rooms.map((r) => r[of][i]));
  const map: MapDef = {
    id: houseId(v),
    version: 1,
    // The top lies over the ceiling slab: the client draws a plain ceiling there, which must not show, and the glass
    // roof of the winter garden goes far into its slab.
    bounds: { min: [edge(0, "min"), edge(1, "min"), edge(2, "min")], max: [edge(0, "max"), edge(1, "max") + SLAB / 2 + 0.02, edge(2, "max")] },
    ghostSpace: ghostSpace(rooms, m.boxes),
    boxes: m.boxes,
    placements: m.placements.flatMap((p) => {
      const boxes = m.boxes.filter((b) => b.slot === p.slot);
      return boxes.length ? [{ ...p, ...(p.class === "roomkit" ? { pos: shellFrame(p.slot, boxes) } : {}), rooms: roomsOf(p, m.rooms) }] : [];
    }),
    windows: here(WINDOWS).flatMap(({ x, y }) => panes(x, y)),
    rooms,
    catSpawn: CAT_STARTS[v.cat],
    mouseSpawns: here(MOUSE_SPAWNS).map(({ pos, yaw }) => ({ pos, yaw })),
    hidingSpots: here(HOUSE_SPOTS),
    cheeseSpots: [],
    mouseHoles: v.holes.map((r) => HOUSE_HOLES.find((h) => h.room === r)!),
    cords: here(HOUSE_CORDS),
    fuseBox: here(HOUSE_FUSE_BOXES)[0] ?? null,
    waypoints: waypoints.map(({ id, pos }) => ({ id, pos })),
    links: HOUSE_LINKS.filter((l) => ids.has(l.a) && ids.has(l.b)),
    seekingMs: (players) => HOUSE_SEEKING_MS[houseSizeFor(players)],
  };
  map.placements.push(...v.holes.map((r) => mouseHome(HOUSE_HOLES.find((h) => h.room === r)!, m.boxes)));
  map.placements.push(...dressing(rooms));
  // Cheese lies only where the way home is long enough to be a risk and short enough to be worth it.
  map.cheeseSpots = here(HOUSE_CHEESE).filter((c) => {
    const d = cheeseRoute(map, c);
    return d > CHEESE_ROUTE.min && d < CHEESE_ROUTE.max;
  });
  cache.set(v.id, map);
  return map;
}

/**
 * The little house front round a mouse hole: art only, on the face of the wall nearest to the hole, looking
 * into the room. It has no boxes, so nobody walks against it.
 */
function mouseHome(hole: Spot & { room: RoomId }, boxes: readonly MapBox[]): Placement {
  const [x, y, z] = hole.pos;
  let best = { gap: Infinity, pos: hole.pos, yaw: 0 };
  for (const b of boxes) {
    if (b.kind !== "wall" || b.min[1] > y + 0.01 || b.max[1] < y + 0.8) continue;
    if (b.min[2] <= z && b.max[2] >= z)
      for (const [at, gap, yaw] of [[b.max[0], x - b.max[0], Math.PI / 2], [b.min[0], b.min[0] - x, -Math.PI / 2]] as const) if (gap >= 0 && gap < best.gap) best = { gap, pos: [at, y, z], yaw };
    if (b.min[0] <= x && b.max[0] >= x)
      for (const [at, gap, yaw] of [[b.max[2], z - b.max[2], 0], [b.min[2], b.min[2] - z, Math.PI]] as const) if (gap >= 0 && gap < best.gap) best = { gap, pos: [x, y, at], yaw };
  }
  if (best.gap > 0.4) throw new Error(`${hole.id} has no wall`);
  return { slot: `home-${hole.id}`, asset: "house/mouse-home", class: "small", pos: best.pos, yaw: best.yaw, color: 0xf7c531, castsShadow: false, rooms: [hole.room] };
}

/** Metres a mouse carries the cheese to the nearest hole, Infinity if there is no way. */
export function cheeseRoute(map: MapDef, c: Spot): number {
  return Math.min(...map.mouseHoles.map((h) => {
    const way = findPath(map, "carrier", c.near, h.near);
    return way ? pathLength(map, way) : Infinity;
  }));
}

/** The house with every room open: what links, checks and the asset list are made from. */
export const wholeHouse = (): MapDef => houseOf({ id: "all", rooms: ALL_ROOMS, cat: "gallery", holes: ["hall", "stairs"] });

/** The living room alone, for the view behind the menu; no round is played in it. */
export const menuRoom = (): MapDef => houseOf({ id: "menu", rooms: ["living"], cat: "living", holes: ["living", "living"] });

/** The house by its map id, as `nextHouse` gives it; null for an id that is no variant. */
export function houseById(id: string): MapDef | null {
  const variant = HOUSE_VARIANTS.find((v) => houseId(v) === id);
  return variant ? houseOf(variant) : null;
}

/** The house by its development name (`DEV_MAP`): "house:cellar" is a variant, "house:all" the whole house. */
export function houseNamed(name: string): MapDef {
  const id = /^house(?::(.+))?$/.exec(name)?.[1] ?? HOUSE_VARIANTS[0]!.id;
  if (id === "all") return wholeHouse();
  const variant = HOUSE_VARIANTS.find((v) => v.id === id);
  if (!variant) throw new Error(`unknown house variant "${id}"`);
  return houseOf(variant);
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
