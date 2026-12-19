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
 * the LevelDef (`redesign-house-level` 2.1); checked against the layout's colliders now.
 */
export const LIVING_HALL_DECOR: InstanceDef[] = [
  decor("lr-rug", "decor/rug-oval", [3.2, -5.6, 5.8, -3.6], [0, 0.012], "living"),
  decor("lr-clock", "decor/clock", [2.65, -7.92, 2.95, -7.8], [1.2, 1.44], "living"),
  decor("lr-frame-mantel", "decor/frame", [2.15, -7.95, 2.45, -7.82], [1.2, 1.45], "living", "b"),
  decor("lr-frame-wall", "decor/frame", [8.3, -7.99, 8.9, -7.95], [1.4, 1.9], "living"),
  decor("lr-pillow-1", "decor/pillow", [3.2, -2.62, 3.6, -2.36], [0.7, 0.95], "living"),
  decor("lr-pillow-2", "decor/pillow", [5.4, -2.62, 5.8, -2.36], [0.7, 0.95], "living", "b"),
  decor("lr-plant", "decor/plant", [9.5, -1.5, 9.9, -1.1], [0, 0.6], "living"),
  decor("lr-books", "decor/books", [3.55, -4.95, 3.85, -4.65], [0.45, 0.6], "living"),
  decor("h-runner", "decor/runner", [-5.0, -0.6, -4.2, 2.6], [0, 0.012], "hall"),
  decor("h-mirror", "decor/mirror", [-5.99, 0.6, -5.95, 1.2], [1.1, 1.9], "hall"),
  decor("h-phone", "decor/telephone", [-5.9, 1.2, -5.7, 1.45], [0.8, 0.92], "hall"),
  decor("h-shoes", "decor/shoes", [-5.95, 3.2, -5.69, 3.46], [0, 0.09], "hall"),
  decor("h-wellies", "decor/wellies", [-5.4, 3.2, -5.12, 3.48], [0, 0.28], "hall"),
  decor("h-plant", "decor/plant", [-1.5, 5.5, -1.1, 5.9], [0, 0.6], "hall", "b"),
];
