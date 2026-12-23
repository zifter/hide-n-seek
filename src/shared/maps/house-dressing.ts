// What makes a room look lived in and nobody can touch: pictures, washing on a line, papers, full shelves
// (house-alive). Art only. One model per room, with no collision boxes, so a round plays the same with and
// without it; test/client/house-dressing.test.ts keeps it out of everybody's way.
import type { MapRoom, Placement, RoomId } from "./types";

/** The rooms that have such a model, `house/life-<room>`. */
export const DRESSED: readonly RoomId[] = [
  "pantry",
  "hall",
  "living",
  "kitchen",
  "boiler",
  "vault",
  "garden",
  "landing",
  "library",
  "bedroom",
  "nursery",
  "bathroom",
  "stairs",
  "attic",
];

/** Its origin is the room's corner with the smallest x and z, at floor height; the axes are the map's. */
export function dressing(rooms: readonly MapRoom[]): Placement[] {
  return rooms.filter((r) => DRESSED.includes(r.id)).map((r) => ({
    slot: `life-${r.id}`, asset: `house/life-${r.id}`, class: "large", pos: [...r.min], yaw: 0, color: 0xdcc6a0, castsShadow: false, rooms: [r.id],
  }));
}
