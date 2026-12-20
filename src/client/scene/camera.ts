// Role cameras (rebuild-on-babylon D2, spec player-controls): mice in third person behind the
// avatar, pulled in front of walls by a ray against the map boxes; the cat in first person with the
// net in view; ghosts free-fly.
import type { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import type { Box, Vec3 } from "../../shared/geom";
import { firstHitFraction } from "../../shared/los";

export type CameraMode = "mouse" | "cat" | "ghost";

/** Third-person distance behind a mouse and the pivot height above its feet. */
export const MOUSE_CAM = { distance: 1.3, pivot: 0.42, margin: 0.12, min: 0.18 } as const;
/** First-person eye height of the cat above its feet. */
export const CAT_EYE = 0.88;

/** Unit view direction for yaw and pitch (pitch > 0 looks down), Babylon convention. */
export function viewDir(yaw: number, pitch: number): Vec3 {
  return [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
}

/**
 * Where the third-person camera stands: `distance` behind the pivot along the view, pulled in so it
 * stays `margin` in front of the first box between the pivot and it.
 */
export function thirdPersonEye(pivot: Vec3, yaw: number, pitch: number, boxes: readonly Box[], distance: number = MOUSE_CAM.distance): Vec3 {
  const d = viewDir(yaw, pitch);
  const want: Vec3 = [pivot[0] - d[0] * distance, pivot[1] - d[1] * distance, pivot[2] - d[2] * distance];
  const t = firstHitFraction(pivot, want, boxes);
  const dist = t < 1 ? Math.max(MOUSE_CAM.min, t * distance - MOUSE_CAM.margin) : distance;
  return [pivot[0] - d[0] * dist, pivot[1] - d[1] * dist, pivot[2] - d[2] * dist];
}

export function placeCamera(camera: UniversalCamera, mode: CameraMode, feet: Vec3, yaw: number, pitch: number, boxes: readonly Box[]): void {
  let eye: Vec3;
  if (mode === "mouse") eye = thirdPersonEye([feet[0], feet[1] + MOUSE_CAM.pivot, feet[2]], yaw, pitch, boxes);
  else if (mode === "cat") eye = [feet[0], feet[1] + CAT_EYE, feet[2]];
  else eye = feet;
  camera.position.set(eye[0], eye[1], eye[2]);
  camera.rotation.set(pitch, yaw, 0);
}
