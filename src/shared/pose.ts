// Pose repair for state written by an older version (remove-crouch): the posture value 1 meant
// "crouching" and a crouched body could stand where the one body height no longer fits. Restore
// (cold start, hibernation wake) normalizes the posture and moves a body that does not fit to the
// nearest place where it does. Pure and deterministic.
import { Posture, type BodyDims } from "./constants";
import type { GameMap, Vec3 } from "./map";
import { bodyBlocked } from "./physics";
import { settle } from "./level/walk";

/** Standing or airborne; anything else (the old crouching value 1, garbage) becomes standing. */
export function normalizePosture(x: unknown): Posture {
  return x === Posture.airborne ? Posture.airborne : Posture.standing;
}

/** Ring step and search radius for a free spot, metres. */
const STEP = 0.05;
const MAX_R = 3;

/**
 * A pose where the body fits, as close to `pos` as possible: `pos` itself when the body is not
 * blocked there, else the nearest unblocked point on rings around it at the same height, settled
 * onto the surface below. Null when nothing within 3 m fits.
 */
export function fitPose(map: Pick<GameMap, "boxes" | "bounds" | "grid">, dims: BodyDims, pos: Vec3): Vec3 | null {
  const fits = (p: Vec3) => !bodyBlocked(map.boxes, p, dims.radius, dims.height);
  if (fits(pos)) return [pos[0], pos[1], pos[2]];
  for (let r = STEP; r <= MAX_R + 1e-9; r += STEP) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * r) / STEP));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const p: Vec3 = [pos[0] + Math.sin(a) * r, pos[1], pos[2] - Math.cos(a) * r];
      const { min, max } = map.bounds;
      if (p[0] < min[0] + dims.radius || p[0] > max[0] - dims.radius || p[2] < min[2] + dims.radius || p[2] > max[2] - dims.radius) continue;
      if (!fits(p)) continue;
      const s = settle(map, dims, p);
      if (fits(s.pos)) return s.pos;
    }
  }
  return null;
}
