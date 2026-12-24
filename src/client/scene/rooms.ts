// Which rooms of the house can be seen (OpenSpec improve-rendering D12). Openings between rooms are found from the
// map's own walls and floors: doorways, mouse holes, stair wells. From the camera's room the view goes on
// only through openings that are on the screen, each time through what is left of the one before (exact since D16).
import type { Box, Vec3 } from "../../shared/geom";
import type { MapDef, MapRoom, RoomId } from "../../shared/maps/types";

/** A rectangular window between two rooms, in the middle of the wall or the floor between them. */
export interface Opening extends Box {
  rooms: readonly [RoomId, RoomId];
  /** The direction from the first room to the second: 0 for x, 1 for y, 2 for z, always upwards. */
  axis: 0 | 1 | 2;
  /** Its place on that axis. */
  plane: number;
}

/** Rooms on two sides of a wall or a floor are at most this far apart, m. */
const THICKEST = 0.35;
/** Openings count as this much larger on every side than the walls say, m: the art is not exact to the millimetre. */
const MARGIN = 0.02;
/** What closes the way between rooms. Furniture never counts: its art may be smaller than its boxes. */
export const SHELL = /^(?:floor|walls|lid|locked)/;
/** Rooms this close to the eye count as the one it is in, m. */
const NEAR = 0.03;
/** An eye this close to a wall can be inside it, m: half of the wall and what the camera cuts off. A ghost there looks into both rooms. */
const IN_WALL = 0.08;
/** An opening closer than this is all round the eye, m: it cuts nothing off. */
const AT_IT = 0.1;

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
  const rooms: [RoomId, RoomId] = a.min[axis]! < b.min[axis]! ? [a.id, b.id] : [b.id, a.id];
  const plane = (lo[axis]! + hi[axis]!) / 2;
  // Cells between all the edges there are: each is wholly closed or wholly open.
  const lines = (i: number) => [...new Set([lo[i]!, hi[i]!, ...near.flatMap((s) => [s.min[i]!, s.max[i]!])])].filter((x) => x >= lo[i]! && x <= hi[i]!).sort((x, y) => x - y);
  const [us, vs] = [lines(u), lines(v)];
  const [nu, nv] = [us.length - 1, vs.length - 1];
  const free = Array.from({ length: nu * nv }, (_, k) => {
    const [x, y] = [k % nu, Math.floor(k / nu)];
    const [mx, my] = [(us[x]! + us[x + 1]!) / 2, (vs[y]! + vs[y + 1]!) / 2];
    // Narrower than a millimetre is rounding, not a gap.
    if (us[x + 1]! - us[x]! < 1e-3 || vs[y + 1]! - vs[y]! < 1e-3) return false;
    return !near.some((s) => s.min[u]! <= mx && mx <= s.max[u]! && s.min[v]! <= my && my <= s.max[v]!);
  });
  // Joined into rectangles: as wide as they go, then as high.
  const out: Opening[] = [];
  for (let k = 0; k < free.length; k++) {
    if (!free[k]) continue;
    const [x0, y0] = [k % nu, Math.floor(k / nu)];
    let x1 = x0;
    while (x1 + 1 < nu && free[k + x1 + 1 - x0]) x1++;
    const row = (y: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i + nu * y);
    let y1 = y0;
    while (y1 + 1 < nv && row(y1 + 1).every((c) => free[c])) y1++;
    for (let y = y0; y <= y1; y++) for (const c of row(y)) free[c] = false;
    const o: Opening = { rooms, axis: axis as 0 | 1 | 2, plane, min: [...gap.min] as Vec3, max: [...gap.max] as Vec3 };
    o.min[u] = us[x0]! - MARGIN;
    o.max[u] = us[x1 + 1]! + MARGIN;
    o.min[v] = vs[y0]! - MARGIN;
    o.max[v] = vs[y1 + 1]! + MARGIN;
    out.push(o);
  }
  return out;
}

/** What can be seen through the openings so far: the inside of planes through the eye, by their normals. */
type Cone = readonly Vec3[];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The four sides of the screen. `m` is Babylon's view-projection matrix. */
function screenCone(m: ArrayLike<number>): Cone {
  return ([[0, 1], [0, -1], [1, 1], [1, -1]] as const).map(([k, sign]) => [0, 4, 8].map((c) => m[c + 3]! + sign * m[c + k]!) as Vec3);
}

/** The cone that is left behind an opening, or null when nothing is. */
function through({ min, max, axis, plane }: Opening, eye: Vec3, cone: Cone): Cone | null {
  const [u, v] = [0, 1, 2].filter((i) => i !== axis) as [number, number];
  if (Math.abs(eye[axis] - plane) < AT_IT && [u, v].every((i) => eye[i]! > min[i]! - AT_IT && eye[i]! < max[i]! + AT_IT)) return cone;
  let shape = ([[min, min], [max, min], [max, max], [min, max]] as const).map(([a, b]) => {
    const p: Vec3 = [0, 0, 0];
    p[axis] = plane - eye[axis];
    p[u] = a[u]! - eye[u]!;
    p[v] = b[v]! - eye[v]!;
    return p;
  });
  for (const n of cone) {
    shape = shape.flatMap((p, i) => {
      const q = shape[(i + 1) % shape.length]!;
      const [a, b] = [dot(n, p), dot(n, q)];
      const kept = a >= 0 ? [p] : [];
      return a >= 0 === b >= 0 ? kept : [...kept, p.map((x, k) => x + ((q[k]! - x) * a) / (a - b)) as Vec3];
    });
    if (shape.length < 3) return null;
  }
  const middle = [0, 1, 2].map((k) => shape.reduce((sum, p) => sum + p[k]!, 0)) as Vec3;
  return shape.flatMap((p, i) => {
    const n = cross(p, shape[(i + 1) % shape.length]!);
    const side = dot(n, middle);
    // Two corners in one place, or an opening seen from its edge: no plane to be had, so nothing is cut off.
    return Math.abs(side) < 1e-9 ? [] : [side > 0 ? n : (n.map((x) => -x) as Vec3)];
  });
}

/** What can be on the screen in one frame. */
export interface View {
  readonly rooms: ReadonlySet<RoomId>;
  /** Whether a box that stands in one of these rooms can be seen through the openings. */
  sees(rooms: readonly RoomId[], box: Box): boolean;
}

/** Whether any of a box can be inside a cone; may say yes for one just beside a corner of it. */
function touches({ min, max }: Box, eye: Vec3, cone: Cone): boolean {
  return cone.every((n) => n[0] * ((n[0] > 0 ? max[0] : min[0]) - eye[0]) + n[1] * ((n[1] > 0 ? max[1] : min[1]) - eye[1]) + n[2] * ((n[2] > 0 ? max[2] : min[2]) - eye[2]) >= 0);
}

export class RoomSight {
  private readonly ways = new Map<RoomId, { to: RoomId; up: boolean; o: Opening }[]>();

  constructor(private readonly rooms: readonly MapRoom[], open: readonly Opening[]) {
    const add = (from: RoomId, to: RoomId, up: boolean, o: Opening) => this.ways.set(from, [...(this.ways.get(from) ?? []), { to, up, o }]);
    for (const o of open) {
      add(o.rooms[0], o.rooms[1], true, o);
      add(o.rooms[1], o.rooms[0], false, o);
    }
  }

  /** What can be on the screen; everything when the eye is outside every room. */
  from(eye: Vec3, viewProjection: ArrayLike<number>): View {
    const at = (side: number, up: number) => this.rooms.filter((r) => eye.every((v, i) => v >= r.min[i]! - (i === 1 ? up : side) && v <= r.max[i]! + (i === 1 ? up : side)));
    // Inside a room, or in the floor between two of them (a stair well). A ghost beside the house is in neither.
    const well = at(0, THICKEST);
    const inside = at(0, 0);
    if (!inside.length && well.length < 2) return { rooms: new Set(this.rooms.map((r) => r.id)), sees: () => true };
    const start = inside.length ? at(IN_WALL, NEAR) : well;
    /** The cones a room is seen in, one for each way there. */
    const seen = new Map<RoomId, Cone[]>();
    const path: RoomId[] = [];
    const look = (room: RoomId, cone: Cone): void => {
      seen.set(room, [...(seen.get(room) ?? []), cone]);
      path.push(room);
      for (const { to, up, o } of this.ways.get(room) ?? []) {
        // A straight look crosses each wall one way: out of the room, never back into it.
        const past = (eye[o.axis] - o.plane) * (up ? 1 : -1);
        if (path.includes(to) || past > NEAR) continue;
        const rest = through(o, eye, cone);
        if (rest) look(to, rest);
      }
      path.pop();
    };
    for (const r of start) look(r.id, screenCone(viewProjection));
    return {
      rooms: new Set(seen.keys()),
      sees: (rooms, box) => rooms.some((r) => seen.get(r)?.some((cone) => touches(box, eye, cone))),
    };
  }
}

/** Whether a box that belongs to no room, such as a character, can be on the screen: it is in every room it touches, or in none and drawn. */
export function seesBox(view: View, rooms: readonly MapRoom[], box: Box): boolean {
  const at = rooms.filter((r) => overlaps(box, r)).map((r) => r.id);
  return !at.length || view.sees(at, box);
}

/**
 * The rooms a piece's shadow can fall into: its box drawn out along the light down to the floor of its room.
 */
export function shadowRooms(piece: Box, light: Vec3, rooms: readonly MapRoom[]): Set<RoomId> {
  const out = new Set<RoomId>();
  const mid = piece.min.map((v, i) => (v + piece.max[i]!) / 2) as Vec3;
  const home = rooms.filter((r) => mid.every((v, i) => v > r.min[i]! - 0.45 && v < r.max[i]! + 0.45));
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
