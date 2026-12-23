// The quiet background of the rooms (OpenSpec living-house D2): which sounds belong to a room, and how loud each is where
// the listener stands. It tells only where you are yourself: it knows nothing of the other players.
import type { Vec3 } from "../../shared/geom";
import type { MapDef, MapRoom, RoomId } from "../../shared/maps/types";
import { openings, type Opening } from "../scene/rooms";

export type Bed = "stove" | "leaves" | "street" | "cellar" | "wind" | "night";
export type Levels = Partial<Record<Bed, number>>;

/** 1 is the bed's own loudness (ui/room-tone.ts). */
export const ROOM_TONE: Record<RoomId, Levels> = {
  living: { street: 1 },
  kitchen: { street: 0.9 },
  hall: { street: 0.45 },
  garden: { leaves: 1 },
  pantry: { street: 0.2, cellar: 0.2 },
  stairs: { wind: 0.3 },
  boiler: { stove: 1 },
  vault: { cellar: 1 },
  landing: { wind: 0.35 },
  bedroom: { night: 1 },
  nursery: { leaves: 0.3, street: 0.3 },
  bathroom: { cellar: 0.35, wind: 0.2 },
  library: { wind: 0.3 },
  attic: { wind: 1 },
};

/** At an opening both rooms are heard at half, and this far from it only the listener's own, m. */
const OWN_FULL = 2.5;
const NEXT_GONE = 5;
/** How far it is to an opening. */
const away = (p: Vec3, o: Opening) => Math.hypot(...p.map((v, i) => Math.max(o.min[i]! - v, 0, v - o.max[i]!)));
const inside = (p: Vec3, r: MapRoom) => p.every((v, i) => v >= r.min[i]! - 0.2 && v <= r.max[i]! + 0.2);

const known = new WeakMap<MapDef, Opening[]>();
function ways(map: MapDef): Opening[] {
  let list = known.get(map);
  if (!list) known.set(map, (list = openings(map)));
  return list;
}

/** What is heard at `ear`. Nothing outside the rooms, where only a ghost gets. */
export function levelsAt(map: MapDef, ear: Vec3): Levels {
  // Where the plan's boxes overlap round a corner, the place belongs to the later room (rooms.ts).
  const own = map.rooms.filter((r) => inside(ear, r)).at(-1);
  if (!own) return {};
  /** The nearest way into each room next to this one. */
  const next = new Map<RoomId, number>();
  for (const o of ways(map)) {
    if (!o.rooms.includes(own.id)) continue;
    const to = o.rooms[0] === own.id ? o.rooms[1] : o.rooms[0];
    next.set(to, Math.min(next.get(to) ?? Infinity, away(ear, o)));
  }
  const nearest = Math.min(...next.values());
  const parts: [RoomId, number][] = [[own.id, 0.5 + 0.5 * Math.min(1, nearest / OWN_FULL)], ...[...next].map(([id, d]): [RoomId, number] => [id, 0.5 * Math.max(0, 1 - d / NEXT_GONE)])];
  const out: Levels = {};
  for (const [id, part] of parts)
    for (const [bed, level] of Object.entries(ROOM_TONE[id]) as [Bed, number][]) if (part > 0) out[bed] = Math.max(out[bed] ?? 0, level * part);
  return out;
}
