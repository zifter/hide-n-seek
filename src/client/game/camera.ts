// Role cameras (player-controls): hiders third-person with wall pull-in, the seeker first-person
// with the net in view, ghosts free-fly first-person, restricted spectators follow the seeker.
import * as THREE from "three";
import { BODY } from "../../shared/constants";
import { firstHitFraction } from "../../shared/los";
import type { Box, Vec3 } from "../../shared/map";
import { bodyHeight } from "../../shared/physics";
import type { Posture } from "../../shared/constants";

export const THIRD_PERSON = { distance: 1.5, height: 0.45, minDistance: 0.25, margin: 0.12 };

/** Third-person camera position behind the target, pulled in front of any wall. Pure. */
export function thirdPersonPosition(target: Vec3, yaw: number, pitch: number, boxes: readonly Box[], distance = THIRD_PERSON.distance): Vec3 {
  const cp = Math.cos(pitch);
  const back: Vec3 = [Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp];
  const want: Vec3 = [target[0] + back[0] * distance, target[1] + back[1] * distance + THIRD_PERSON.height * 0.3, target[2] + back[2] * distance];
  const f = firstHitFraction(target, want, boxes);
  const d = f >= 1 ? distance : Math.max(THIRD_PERSON.minDistance, f * distance - THIRD_PERSON.margin);
  const k = d / distance;
  return [target[0] + (want[0] - target[0]) * k, target[1] + (want[1] - target[1]) * k, target[2] + (want[2] - target[2]) * k];
}

export function placeCamera(
  camera: THREE.PerspectiveCamera,
  mode: "third" | "first" | "free",
  pos: Vec3,
  yaw: number,
  pitch: number,
  posture: Posture,
  seekerBody: boolean,
  boxes: readonly Box[],
): void {
  if (mode === "third") {
    const head: Vec3 = [pos[0], pos[1] + bodyHeight(BODY.hider, posture) + THIRD_PERSON.height * 0.5, pos[2]];
    const p = thirdPersonPosition(head, yaw, pitch, boxes);
    camera.position.set(p[0], p[1], p[2]);
    camera.lookAt(head[0], head[1], head[2]);
    return;
  }
  const eye = mode === "free" ? 0.35 : (seekerBody ? bodyHeight(BODY.seeker, posture) : bodyHeight(BODY.hider, posture)) * 0.9;
  camera.position.set(pos[0], pos[1] + eye, pos[2]);
  camera.rotation.set(pitch, yaw, 0, "YXZ");
}
