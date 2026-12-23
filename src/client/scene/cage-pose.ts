// The cage for caught mice: the names of its nodes, its seats and pure poses, for whoever draws it. All in the frame of
// the model as `placeModel` stands it; how to turn a node: gadgets.ts. assets/blender/cage_gun.py makes it.
import type { Vec3 } from "../../shared/geom";

/** Origin on the floor in its middle; the door is at +z. Nodes: base, door, lock. */
export const CAGE_MODEL = "house/mouse-cage";

/** `door` turns about y, outwards; `lock`, a brass fish, turns about `lockAxis` until it is upright. Radians and s. */
export const CAGE_POSE = { door: 1.95, lock: Math.PI / 2, lockAxis: [-0.5, 0, Math.sqrt(3) / 2] as Vec3, swing: 0.55, bounce: 0.35 } as const;

const seat = (radius: number, y: number, degrees: number): { pos: Vec3; yaw: number } => {
  const yaw = (degrees * Math.PI) / 180;
  return { pos: [radius * Math.sin(yaw), y, radius * Math.cos(yaw)], yaw };
};
/** Where the feet of nine mice are and which way they look, out of the cage: six on cushions, three on the shelf. The best seen come first. */
export const CAGE_SEATS: readonly { pos: Vec3; yaw: number }[] = [
  ...[30, -30, 90, -90, 150, -150].map((a) => seat(0.3, 0.145, a)),
  ...[0, 120, -120].map((a) => seat(0.145, 0.6, a)),
];

export interface CagePose {
  /** The turn of `door` about y and of `lock` about `lockAxis`, radians. */
  door: number;
  lock: number;
}

/**
 * The cage while a friend opens it, `progress` from 0 to 1, or `opened` seconds after it was opened (null while it is
 * shut). The fish turns as far as they are and the door rattles; then the door swings open. `calm`: reduced motion.
 */
export function cagePose(progress: number, opened: number | null, calm = false): CagePose {
  if (opened !== null) {
    if (calm || opened >= CAGE_POSE.swing + CAGE_POSE.bounce) return { door: CAGE_POSE.door, lock: CAGE_POSE.lock };
    const k = Math.max(0, opened) / CAGE_POSE.swing;
    if (k < 1) return { door: CAGE_POSE.door * k * k * (3 - 2 * k), lock: CAGE_POSE.lock };
    const b = (opened - CAGE_POSE.swing) / CAGE_POSE.bounce;
    return { door: CAGE_POSE.door - 0.14 * Math.sin(b * Math.PI) * (1 - b), lock: CAGE_POSE.lock };
  }
  const p = Math.min(1, Math.max(0, progress));
  return { door: calm || p === 0 || p === 1 ? 0 : 0.035 * Math.max(0, Math.sin(p * 4 * 2 * Math.PI * 1.5)), lock: CAGE_POSE.lock * p };
}
