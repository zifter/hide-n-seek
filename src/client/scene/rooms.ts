// Which rooms of the house can be seen (OpenSpec improve-rendering D12). Openings between rooms are found from the
// map's own walls and floors: doorways, mouse holes, stair wells. From the camera's room the view goes on
// only through openings that are on the screen, each time through what is left of the one before.
import type { Box, Vec3 } from "../../shared/geom";
import type { MapDef, MapRoom, RoomId } from "../../shared/maps/types";

export interface Opening extends Box {
  rooms: readonly [RoomId, RoomId];
}

/** Rooms on two sides of a wall or a floor are at most this far apart, m. */
const THICKEST = 0.35;
/** Openings are looked for with this step, m: the smallest one, a mouse hole, is 0.42 m. */
const STEP = 0.1;
/** What closes the way between rooms. Furniture never counts: its art may be smaller than its boxes. */
export const SHELL = /^(?:floor|walls|lid|locked)/;
/** Rooms this close to the eye count as the one it is in: it may stand in a doorway or in a stair well. */
const NEAR = 0.45;

const overlaps = (a: Box, b: Box, by = 0) => [0, 1, 2].every((i) => a.min[i]! < b.max[i]! + by && b.min[i]! < a.max[i]! + by);

/** The heights people walk at, lowest first: the rooms' floors and the galleries inside high rooms. */
export function storeys(map: Pick<MapDef, "rooms" | "boxes">): number[] {
  const tops = map.boxes.filter((b) => b.slot?.startsWith("floor-")).map((b) => b.max[1]);
  return [...new Set([...map.rooms.map((r) => r.min[1]), ...tops].map((y) => Math.round(y * 100) / 100))].sort((a, b) => a - b);
}

/** Every way between two rooms that light can take. */
export function openings(map: Pick<MapDef, "rooms" | "boxes">): Opening[] {
  const shell = map.boxes.filter((b) => b.slot && SHELL.test(b.slot));
  const out: Opening[] = [];
  map.rooms.forEach((a, i) => {
    for (const b of map.rooms.slice(i + 1)) out.push(...between(a, b, shell));
  });
  return out;
}

function between(a: MapRoom, b: MapRoom, shell: readonly Box[]): Opening[] {
  const rooms: [RoomId, RoomId] = [a.id, b.id];
  if (overlaps(a, b)) {
    // The plan's room boxes may overlap round a corner: that place belongs to the later one, so the earlier ends there.
    const cuts = [0, 1, 2].flatMap((i) => [
      { i, end: "max" as const, at: b.min[i]!, by: a.max[i]! - b.min[i]! },
      { i, end: "min" as const, at: b.max[i]!, by: b.max[i]! - a.min[i]! },
    ]);
    const { i, end, at } = cuts.reduce((x, y) => (y.by < x.by ? y : x));
    const cut: MapRoom = { ...a, min: [...a.min] as Vec3, max: [...a.max] as Vec3 };
    cut[end][i] = at;
    a = cut;
  }
  const lo = [0, 1, 2].map((i) => Math.max(a.min[i]!, b.min[i]!)) as Vec3;
  const hi = [0, 1, 2].map((i) => Math.min(a.max[i]!, b.max[i]!)) as Vec3;
  const apart = [0, 1, 2].filter((i) => hi[i]! - lo[i]! <= 1e-6);
  const axis = apart[0]!;
  if (apart.length > 1 || lo[axis]! - hi[axis]! > THICKEST) return [];
  // The gap between the rooms and a little of each: a wall may stand on either side of the line.
  const gap: Box = { min: [...lo] as Vec3, max: [...hi] as Vec3 };
  gap.min[axis] = hi[axis]! - 0.12;
  gap.max[axis] = lo[axis]! + 0.12;
  const near = shell.filter((s) => overlaps(s, gap));
  const [u, v] = [0, 1, 2].filter((i) => i !== axis) as [number, number];
  const [nu, nv] = [u, v].map((i) => Math.max(1, Math.round((hi[i]! - lo[i]!) / STEP))) as [number, number];
  const at = (i: number, k: number, n: number) => lo[i]! + ((k + 0.5) * (hi[i]! - lo[i]!)) / n;
  const free = Array.from({ length: nu * nv }, (_, k) => {
    const [x, y] = [at(u, k % nu, nu), at(v, Math.floor(k / nu), nv)];
    return !near.some((s) => s.min[u]! <= x && x <= s.max[u]! && s.min[v]! <= y && y <= s.max[v]!);
  });
  // One opening for each connected patch, a step larger on every side than the free points found.
  const out: Opening[] = [];
  for (let start = 0; start < free.length; start++) {
    if (!free[start]) continue;
    const todo = [start];
    free[start] = false;
    const patch = { u0: nu, u1: 0, v0: nv, v1: 0 };
    while (todo.length) {
      const k = todo.pop()!;
      const [x, y] = [k % nu, Math.floor(k / nu)];
      patch.u0 = Math.min(patch.u0, x);
      patch.u1 = Math.max(patch.u1, x);
      patch.v0 = Math.min(patch.v0, y);
      patch.v1 = Math.max(patch.v1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [x2, y2] = [x + dx, y + dy];
        if (x2 < 0 || y2 < 0 || x2 >= nu || y2 >= nv || !free[x2 + nu * y2]) continue;
        free[x2 + nu * y2] = false;
        todo.push(x2 + nu * y2);
      }
    }
    const o: Opening = { rooms, min: [...gap.min] as Vec3, max: [...gap.max] as Vec3 };
    o.min[u] = at(u, patch.u0 - 1, nu);
    o.max[u] = at(u, patch.u1 + 1, nu);
    o.min[v] = at(v, patch.v0 - 1, nv);
    o.max[v] = at(v, patch.v1 + 1, nv);
    out.push(o);
  }
  return out;
}

/** A part of the screen, from -1 to 1. */
type Rect = readonly [x0: number, y0: number, x1: number, y1: number];
const SCREEN: Rect = [-1, -1, 1, 1];

/** Corners of a box that share an edge, by the bits of their number: 1 for x, 2 for y, 4 for z. */
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [1, 2, 4].filter((bit) => !(i & bit)).map((bit) => [i, i | bit] as const));
/** Closer to the eye's plane than this is cut off. */
const CUT = 0.01;

/** The part of the screen a box covers; upside down when all of it is behind the eye. `m` is Babylon's view-projection matrix. */
function onScreen({ min, max }: Box, m: ArrayLike<number>): Rect {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number, w: number) => {
    x0 = Math.min(x0, x / w);
    x1 = Math.max(x1, x / w);
    y0 = Math.min(y0, y / w);
    y1 = Math.max(y1, y / w);
  };
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const [x, y, z] = [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
    const on = (k: number) => x * m[k]! + y * m[4 + k]! + z * m[8 + k]! + m[12 + k]!;
    return [on(0), on(1), on(3)] as const;
  });
  for (const [x, y, w] of corners) if (w >= CUT) add(x, y, w);
  for (const [i, k] of EDGES) {
    const [a, b] = [corners[i]!, corners[k]!];
    if (a[2] >= CUT === b[2] >= CUT) continue;
    const t = (CUT - a[2]) / (b[2] - a[2]);
    add(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, CUT);
  }
  return [x0, y0, x1, y1];
}

export class RoomSight {
  private readonly ways = new Map<RoomId, { to: RoomId; box: Box }[]>();

  constructor(private readonly rooms: readonly MapRoom[], open: readonly Opening[]) {
    for (const { rooms: [a, b], min, max } of open)
      for (const [from, to] of [[a, b], [b, a]] as const) this.ways.set(from, [...(this.ways.get(from) ?? []), { to, box: { min, max } }]);
  }

  /** The rooms that can be on the screen; all of them when the eye is outside every room. */
  from(eye: Vec3, viewProjection: ArrayLike<number>): Set<RoomId> {
    const at = (side: number, up: number) => this.rooms.filter((r) => eye.every((v, i) => v >= r.min[i]! - (i === 1 ? up : side) && v <= r.max[i]! + (i === 1 ? up : side)));
    // Inside a room, or in the floor between two of them (a stair well). A ghost beside the house is in neither.
    const inside = at(0, 0).length > 0 || at(0, THICKEST).length > 1;
    const start = at(NEAR, NEAR);
    if (!inside) return new Set(this.rooms.map((r) => r.id));
    const seen = new Set<RoomId>();
    const path: RoomId[] = [];
    const look = (room: RoomId, [x0, y0, x1, y1]: Rect): void => {
      seen.add(room);
      path.push(room);
      for (const { to, box } of this.ways.get(room) ?? []) {
        if (path.includes(to)) continue;
        const s = onScreen(box, viewProjection);
        const rest: Rect = [Math.max(x0, s[0]), Math.max(y0, s[1]), Math.min(x1, s[2]), Math.min(y1, s[3])];
        if (rest[0] < rest[2] && rest[1] < rest[3]) look(to, rest);
      }
      path.pop();
    };
    for (const r of start) look(r.id, SCREEN);
    return seen;
  }
}

/**
 * The rooms a piece's shadow can fall into: its box drawn out along the light down to the floor of its room.
 */
export function shadowRooms(piece: Box, light: Vec3, rooms: readonly MapRoom[]): Set<RoomId> {
  const out = new Set<RoomId>();
  const mid = piece.min.map((v, i) => (v + piece.max[i]!) / 2) as Vec3;
  const home = rooms.filter((r) => mid.every((v, i) => v > r.min[i]! - NEAR && v < r.max[i]! + NEAR));
  const floor = Math.min(piece.min[1], ...home.map((r) => r.min[1]));
  const t = (piece.max[1] - floor) / -light[1];
  const swept: Box = { min: [...piece.min] as Vec3, max: [...piece.max] as Vec3 };
  for (const i of [0, 2] as const) {
    swept.min[i] += Math.min(0, light[i] * t);
    swept.max[i] += Math.max(0, light[i] * t);
  }
  swept.min[1] = floor;
  for (const r of rooms) if (overlaps(swept, r)) out.add(r.id);
  return out;
}
