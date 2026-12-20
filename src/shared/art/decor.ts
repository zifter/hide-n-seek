// Soft decor the art adds to the kitchen (zones.md: "soft decor is art-only, no collider, no
// line-of-sight blocking; the art change may add it freely as long as D11 holds"). Flat on the
// floor below the mouse step height or attached to a wall.
import type { InstanceDef } from "../level/types";

const decor = (id: string, artId: string, rect: [number, number, number, number], y: [number, number], zone = "kitchen", variant = "a"): InstanceDef => ({
  id,
  zone,
  artId,
  variant,
  transform: { pos: [(rect[0] + rect[2]) / 2, y[0], (rect[1] + rect[3]) / 2], yaw: 0, size: [rect[2] - rect[0], y[1] - y[0], rect[3] - rect[1]] },
  solid: false,
  colliders: [],
  shape: "block",
  rect,
  y,
  tags: ["soft"],
});

export const KITCHEN_DECOR: InstanceDef[] = [
  decor("k-rug", "decor/rug", [-7.4, -5.9, -3.6, -3.1], [0, 0.012]),
  decor("k-picture", "decor/picture", [-9.9, -5.0, -9.86, -4.2], [1.3, 1.9]),
];

/**
 * Soft decor for the living room and the hall (living-hall-art D4), in the world coordinates of
 * the redesigned layout (`redesign-house-level` zones.md). Dressed once those zones are ported to
 * the LevelDef (`redesign-house-level` 2.1); checked against the layout's colliders, navigation
 * and hide spots now: nothing sits on a hide spot, in a drop or jump path, or in front of cover.
 */
export const LIVING_HALL_DECOR: InstanceDef[] = [
  decor("lr-rug", "decor/rug-oval", [3.2, -5.6, 5.8, -3.6], [0, 0.012], "living"),
  decor("lr-clock", "decor/clock", [3.25, -7.92, 3.55, -7.8], [1.2, 1.44], "living"),
  decor("lr-frame-mantel", "decor/frame", [2.05, -7.95, 2.35, -7.82], [1.2, 1.45], "living", "b"),
  decor("lr-frame-wall", "decor/frame", [8.3, -7.99, 8.9, -7.95], [1.4, 1.9], "living"),
  decor("lr-pillow-1", "decor/pillow", [3.2, -2.62, 3.6, -2.36], [0.7, 0.95], "living"),
  decor("lr-pillow-2", "decor/pillow", [5.4, -2.62, 5.8, -2.36], [0.7, 0.95], "living", "b"),
  decor("lr-plant", "decor/plant", [9.5, -1.5, 9.9, -1.1], [0, 0.6], "living"),
  decor("lr-books", "decor/books", [8.3, -7.85, 8.6, -7.55], [0.9, 1.05], "living"),
  decor("h-runner", "decor/runner", [-5.0, -0.6, -4.2, 2.6], [0, 0.012], "hall"),
  decor("h-mirror", "decor/mirror", [-5.99, 0.6, -5.95, 1.2], [1.1, 1.9], "hall"),
  decor("h-phone", "decor/telephone", [-5.9, 1.2, -5.7, 1.45], [0.8, 0.92], "hall"),
  decor("h-shoes", "decor/shoes", [-5.95, 3.2, -5.69, 3.46], [0, 0.09], "hall"),
  decor("h-wellies", "decor/wellies", [-5.95, 4.9, -5.67, 5.18], [0, 0.28], "hall"),
  decor("h-plant", "decor/plant", [-1.5, 5.5, -1.1, 5.9], [0, 0.6], "hall", "b"),
];

/**
 * Wall and surface decor of the Branch-Line Halt, tier S (add-halt-art): the timetable board above
 * its shelf, an enamel sign on the platform wall, the station clock in the hall, and posters (the cafe
 * counter top is a cheese route, so it stays clear). Inner wall faces are WALL_HALF (0.1 m) inside the zone rects.
 */
export const HALT_DECOR: InstanceDef[] = [
  decor("p-timetable", "decor/timetable-board", [5.0, 3.86, 6.3, 3.9], [1.35, 2.15], "platform"),
  decor("p-sign", "decor/enamel-sign", [12.65, 3.86, 14.25, 3.9], [2.15, 2.55], "platform"),
  decor("h-clock", "decor/station-clock", [13.25, 4.1, 13.75, 4.22], [2.0, 2.5], "hall"),
  decor("h-poster", "decor/poster", [17.87, 6.0, 17.9, 6.6], [1.3, 2.1], "hall"),
  decor("c-poster", "decor/poster", [18.1, 6.2, 18.13, 6.8], [1.3, 2.1], "cafe", "b"),
];

/** Soft decor by level id (zone ids repeat between levels: the house and the halt both have a hall). */
export function decorFor(levelId: string): InstanceDef[] {
  if (levelId === "halt") return HALT_DECOR;
  if (levelId === "grandma-house") return [...KITCHEN_DECOR, ...LIVING_HALL_DECOR];
  return KITCHEN_DECOR;
}
