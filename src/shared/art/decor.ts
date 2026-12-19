// Soft decor the art adds to the kitchen (zones.md: "soft decor is art-only, no collider, no
// line-of-sight blocking; the art change may add it freely as long as D11 holds"). Flat on the
// floor below the mouse step height or attached to a wall.
import type { InstanceDef } from "../level/types";

const decor = (id: string, artId: string, rect: [number, number, number, number], y: [number, number]): InstanceDef => ({
  id,
  zone: "kitchen",
  artId,
  variant: "a",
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
