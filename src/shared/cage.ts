// The cage for caught mice (OpenSpec cage-rescue): where it stands on each map, who sits where in it, and from where a
// friend opens it. The client, the room server and the bots share this; the room server decides.
import { BODY, CAGE } from "./constants";
import { forward, type Vec3 } from "./geom";
import { segmentBlocked } from "./los";
import { houseId } from "./maps/house-variants";
import type { CageSite, MapBox, MapDef } from "./maps/types";
import { bodyBlocked, supportBelow } from "./physics";

/** What a player may know of the cage now. */
export interface CageView {
  /** Somebody is opening it: since when, server ms, and who, where the receiver may know that. */
  opening: { at: number; by?: string } | null;
  /** To a mouse in it alone: when it may become a ghost, server ms. */
  ghostAt?: number;
  /** To a page that has just come: who was freed a moment ago, and until when nobody catches it, server ms. */
  safe?: { id: string; until: number }[];
}

/** What just happened: a mouse was put in, the door creaks, whoever opened it let go, or it is open. */
export interface CageEvent {
  kind: "in" | "creak" | "stop" | "opened";
  at: number;
  by?: string;
  /** Opened: who is free again. */
  ids?: string[];
}

const LIVING: CageSite = { pos: [5.9, 0, 4.6], yaw: -Math.PI / 2 };
const STAIRS: CageSite = { pos: [5.6, 0, 12.9], yaw: 0 };
const ATTIC: CageSite = { pos: [7.4, 5.76, 8.7], yaw: Math.PI };

/** The place on every map, by the map's id. */
export const CAGE_SITES: Readonly<Record<string, CageSite>> = {
  flat: { pos: [8.8, 0, 5.3], yaw: Math.PI },
  ...Object.fromEntries(
    (
      [
        [LIVING, ["garden-flat", "pantry-flat", "garden-stairs", "balcony", "chimney", "ground", "garden-upper", "big-cellar", "big-upper"]],
        [STAIRS, ["pantry-stairs", "cellar", "kitchen-cellar", "long-chute", "gallery", "big-attic"]],
        [ATTIC, ["attic", "attic-nursery"]],
        [{ pos: [7.7, 2.88, 9.4], yaw: Math.PI }, ["bedrooms"]],
      ] as const
    ).flatMap(([site, ids]) => ids.map((id) => [houseId({ id }), site])),
  ),
};

const walls = new WeakMap<MapDef, readonly MapBox[]>();
/** The boxes for the camera of a mouse outside the cage: it does not go in through the bars. */
export function cameraBoxes(map: MapDef): readonly MapBox[] {
  if (!map.cage) return map.boxes;
  let w = walls.get(map);
  if (!w) walls.set(map, (w = map.boxes.map(({ bars: _, ...b }) => b)));
  return w;
}

/** Its slot among the boxes of a map. */
export const CAGE_SLOT = "cage";

const made = new WeakMap<MapDef, MapDef>();
const bare = new WeakMap<MapDef, MapDef>();

/** The map with the cage in its place, or without it. The same map always gives the same one back. */
export function mapWithCage(map: MapDef, on: boolean): MapDef {
  const plain = bare.get(map) ?? map;
  const site = CAGE_SITES[plain.id];
  if (!on || !site) return plain;
  let m = made.get(plain);
  if (m) return m;
  const [x, y, z] = site.pos;
  const r = CAGE.size / 2;
  const box: MapBox = { kind: "furniture", slot: CAGE_SLOT, bars: true, min: [x - r, y, z - r], max: [x + r, y + CAGE.height, z + r] };
  const far = plain.mouseSpawns.filter((s) => Math.abs(s.pos[1] - y) > 1 || Math.hypot(s.pos[0] - x, s.pos[2] - z) >= CAGE.spawnDistance);
  m = { ...plain, boxes: [...plain.boxes, box], mouseSpawns: far, cage: site };
  made.set(plain, m);
  bare.set(m, plain);
  return m;
}

/** A place in the frame of the cage (its door is at +z) in the world. */
function at(site: CageSite, [x, y, z]: Vec3): Vec3 {
  const [s, c] = [Math.sin(site.yaw), Math.cos(site.yaw)];
  return [site.pos[0] + x * c + z * s, site.pos[1] + y, site.pos[2] - x * s + z * c];
}

const seat = (radius: number, y: number, deg: number): { pos: Vec3; yaw: number } => {
  const yaw = (deg * Math.PI) / 180;
  return { pos: [radius * Math.sin(yaw), y, radius * Math.cos(yaw)], yaw };
};
/** Where nine mice sit in the cage, in its frame, looking out: six on cushions, the best seen first, and three on the shelf in the middle. */
export const CAGE_SEATS: readonly { pos: Vec3; yaw: number }[] = [
  ...[30, -30, 90, -90, 150, -150].map((a) => seat(CAGE.seatRing, CAGE.cushion, a)),
  ...[0, 120, -120].map((a) => seat(CAGE.shelfRing, CAGE.shelf, a)),
];

export function seatAt(site: CageSite, seat: number): { pos: Vec3; yaw: number } {
  const s = CAGE_SEATS[seat % CAGE_SEATS.length]!;
  return { pos: at(site, s.pos), yaw: s.yaw + site.yaw };
}

/** From a body at `pos` over the floor to the side of the cage, m. */
export function toCage(site: CageSite, pos: Vec3): number {
  const r = CAGE.size / 2;
  return Math.hypot(Math.max(0, Math.abs(pos[0] - site.pos[0]) - r), Math.max(0, Math.abs(pos[2] - site.pos[2]) - r));
}

/** Whether a mouse at `pos` can open the cage: next to it, from any side, with no wall in between. */
export function atCage(map: Pick<MapDef, "boxes" | "cage">, pos: Vec3): boolean {
  const site = map.cage;
  if (!site || Math.abs(pos[1] - site.pos[1]) > CAGE.rangeUp || toCage(site, pos) > CAGE.range) return false;
  const y = pos[1] + BODY.mouse.height / 2;
  return !segmentBlocked([pos[0], y, pos[2]], [site.pos[0], y, site.pos[2]], map.boxes);
}

/** So far ahead there should be nothing in the way of a mouse that comes out, m. */
const CLEAR = 1.5;
const outs = new WeakMap<MapDef, { pos: Vec3; yaw: number }[]>();

/** Places beside the cage where a mouse fits, the ones in front of the door and with room ahead first: where freed mice stand. */
export function cageExits(map: MapDef): readonly { pos: Vec3; yaw: number }[] {
  let list = outs.get(map);
  if (list || !map.cage) return list ?? [];
  const site = map.cage;
  list = [];
  // Around the door first, then on along both sides.
  for (const deg of [0, 25, -25, 50, -50, 75, -75, 100, -100, 125, -125, 150, -150, 180]) {
    const yaw = site.yaw + (deg * Math.PI) / 180;
    const [fx, fz] = forward(yaw);
    // The way out of the square in this direction, and a body beyond it.
    const d = (CAGE.size / 2 + BODY.mouse.radius + CAGE.exitGap) / Math.max(Math.abs(fx), Math.abs(fz));
    const pos: Vec3 = [site.pos[0] + fx * d, site.pos[1], site.pos[2] + fz * d];
    const floor = supportBelow(map.boxes, pos[0], pos[2], BODY.mouse.radius, site.pos[1] + 0.05) ?? map.bounds.min[1];
    if (Math.abs(floor - site.pos[1]) < 0.02 && !bodyBlocked(map.boxes, pos, BODY.mouse) && atCage(map, pos)) list.push({ pos, yaw });
  }
  // Whoever comes out looks ahead: first the places from where that is not at a wall.
  const open = (p: { pos: Vec3; yaw: number }) => {
    const [fx, fz] = forward(p.yaw);
    const y = p.pos[1] + BODY.mouse.height;
    return !segmentBlocked([p.pos[0], y, p.pos[2]], [p.pos[0] + fx * CLEAR, y, p.pos[2] + fz * CLEAR], map.boxes);
  };
  list = [...list.filter(open), ...list.filter((p) => !open(p))];
  outs.set(map, list);
  return list;
}

/** How far the lock has turned, 0..1. */
export const openedPart = (since: number, now: number): number => Math.max(0, Math.min(1, (now - since) / CAGE.openMs));
