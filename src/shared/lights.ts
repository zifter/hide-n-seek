// Switching off the light (spec lights-out), shared by the room server, the client and the bots. Pure
// functions over what is dark; the room server decides.
import { BODY, LIGHTS } from "./constants";
import type { Box, Vec3 } from "./geom";
import { segmentBlocked } from "./los";
import type { LightSwitch, MapDef, MapRoom, RoomId } from "./maps/types";

/** The light of a round: lamps can only be switched off in the evening. */
export type Light = "day" | "evening";

export interface DarkRoom {
  room: RoomId;
  /** Server ms. */
  since: number;
  until: number;
}

/** The lamps as everybody knows them in an evening round. */
export interface LightsView {
  /** The rooms that are dark now, by their cord or by the fuse box. */
  dark: DarkRoom[];
  /** Cords that do nothing yet after their light came back, and until when, server ms. */
  resting: { id: string; until: number }[];
  /** The fuse box: not used yet, the whole house is out by it now, or used up; null where there is none. */
  fuse: "ready" | "out" | "used" | null;
}

/** off, on: a cord was pulled; back: a light returned by itself, or all of them (the box); fuse: the box put out the whole house. */
export interface LightsEvent {
  kind: "off" | "on" | "back" | "fuse";
  /** The cord or the box. */
  id: string;
  at: number;
}

/** Horizontal distance to a floor area, 0 on it. */
const aside = (pos: Vec3, [x0, z0, x1, z1]: readonly [number, number, number, number]) => Math.hypot(Math.max(x0 - pos[0], pos[0] - x1, 0), Math.max(z0 - pos[2], pos[2] - z1, 0));
const floorsOf = (r: MapRoom) => r.floors ?? ([[r.min[0], r.min[2], r.max[0], r.max[2]]] as const);

/** The open room a body at `pos` is in; on the way between two of them, stairs too, the nearer one. */
export function roomAt(map: Pick<MapDef, "rooms" | "boxes">, pos: Vec3): RoomId | null {
  let best: MapRoom | null = null;
  let least = Infinity;
  for (const r of map.rooms) {
    // A step may lie a hair under the floor.
    const dy = Math.max(r.min[1] - pos[1] - 0.05, pos[1] - r.max[1], 0);
    for (const f of floorsOf(r)) {
      const d = Math.hypot(aside(pos, f), dy);
      if (d < least) [best, least] = [r, d];
    }
  }
  if (!best) return null;
  // High up on a flight of stairs: nearer to the floor above, and no ceiling in between as over a shelf.
  const low = pos[1] - best.min[1];
  const up = map.rooms.find((r) => {
    const rise = r.min[1] - pos[1];
    return rise > 0 && rise < low && floorsOf(r).some((f) => aside(pos, f) === 0) && !segmentBlocked([pos[0], pos[1] + 0.05, pos[2]], [pos[0], r.min[1] + 0.05, pos[2]], map.boxes);
  });
  return (up ?? best).id;
}

/** Whether a body at `pos` stands in a dark room. */
export function isDark(lights: Pick<LightsView, "dark"> | null | undefined, map: Pick<MapDef, "rooms" | "boxes">, pos: Vec3): boolean {
  if (!lights?.dark.length) return false;
  const room = roomAt(map, pos);
  return lights.dark.some((d) => d.room === room);
}

/** Whether a body at `at` reaches a cord or the box: near enough, on the same floor, and nothing in between. */
export function reaches(boxes: readonly Box[], at: Vec3, s: Pick<LightSwitch, "pos" | "yaw">): boolean {
  if (Math.hypot(s.pos[0] - at[0], s.pos[2] - at[2]) > LIGHTS.range || Math.abs(s.pos[1] - at[1]) > LIGHTS.rangeUp) return false;
  // The end of the cord hangs a little off the wall.
  const y = BODY.mouse.height * 0.8;
  const end: Vec3 = [s.pos[0] + Math.sin(s.yaw) * 0.04, s.pos[1] + y, s.pos[2] + Math.cos(s.yaw) * 0.04];
  return !segmentBlocked([at[0], at[1] + y, at[2]], end, boxes);
}

/**
 * The cord a body at `at` can pull now: a mouse (in its own shape, with free paws) to put the light of a lit room out,
 * the cat to put that of a dark room on. For a mouse also the fuse box, once per round; no cord works while the house is
 * out by it. Null when there is none, or a pull would do nothing.
 */
export function pullable(map: Pick<MapDef, "boxes" | "cords" | "fuseBox">, lights: LightsView, as: "mouse" | "cat", at: Vec3, now: number): LightSwitch | null {
  if (lights.fuse === "out") return null;
  if (as === "mouse" && lights.fuse === "ready" && map.fuseBox && reaches(map.boxes, at, map.fuseBox)) return map.fuseBox;
  const cord = cordAt(map, at);
  if (!cord) return null;
  const dark = lights.dark.some((d) => d.room === cord.room);
  if (as === "cat") return dark ? cord : null;
  return dark || lights.resting.some((r) => r.id === cord.id && r.until > now) ? null : cord;
}

/** Where a body stands to pull it: right in front. */
export function standAt(s: LightSwitch, body: "mouse" | "cat"): Vec3 {
  const d = BODY[body].radius + 0.15;
  return [s.pos[0] + Math.sin(s.yaw) * d, s.pos[1], s.pos[2] + Math.cos(s.yaw) * d];
}

/** The nearest cord in reach, or null. */
export function cordAt(map: Pick<MapDef, "boxes" | "cords">, at: Vec3): LightSwitch | null {
  const far = (s: LightSwitch) => Math.hypot(s.pos[0] - at[0], s.pos[2] - at[2]);
  return map.cords.filter((s) => reaches(map.boxes, at, s)).sort((a, b) => far(a) - far(b))[0] ?? null;
}
