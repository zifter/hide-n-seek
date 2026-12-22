// Role cameras (rebuild-on-babylon D2, spec player-controls): mice in third person behind the
// avatar, pulled in front of walls by a ray against the map boxes; the cat in first person with the
// net in view; ghosts free-fly.
import type { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { BODY } from "../../shared/constants";
import type { Box, Vec3 } from "../../shared/geom";
import { firstHitFraction } from "../../shared/los";

export type CameraMode = "mouse" | "cat" | "ghost";

/**
 * Third-person distance behind a mouse and the pivot height above its feet. The pivot is inside the
 * mouse's own body (0.36 m), so it is always in free space, also under a 0.40 m table.
 */
export const MOUSE_CAM = { distance: 1.3, pivot: 0.3, margin: 0.12 } as const;
/** Free space the camera wants around itself, m: edges beside the line of sight count too. */
const ROOM = 0.14;
/** Nearer than the first the mouse would fill the view and is not drawn; farther than the second it is again. */
const BODY_SHOWN = { hideAt: 0.5, showAt: 0.58 } as const;
/**
 * With less room than `from` behind the mouse the camera starts to rise over it, and with `full` or
 * less it is `height` higher, m: it looks over the mouse and over small things beside it instead of
 * being pressed against them. Half a metre behind, the mouse is still in the picture. It takes about `time` s, so a chair leg passing by hardly moves it.
 */
export const LIFT = { from: 0.8, full: 0.25, height: 0.6, time: 0.18 } as const;
/** First-person eye height of the cat above its feet. */
export const CAT_EYE = 0.88;

/** Unit view direction for yaw and pitch (pitch > 0 looks down), Babylon convention. */
export function viewDir(yaw: number, pitch: number): Vec3 {
  return [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
}

/**
 * Where the third-person camera stands: `distance` behind the pivot along the view, pulled in so it
 * stays `margin` in front of the first box between the pivot and it. With a wall right behind, the
 * camera may come all the way to the pivot (inside the mouse, whose back faces are culled).
 */
export function thirdPersonEye(pivot: Vec3, yaw: number, pitch: number, boxes: readonly Box[], distance: number = MOUSE_CAM.distance): Vec3 {
  const d = viewDir(yaw, pitch);
  const want: Vec3 = [pivot[0] - d[0] * distance, pivot[1] - d[1] * distance, pivot[2] - d[2] * distance];
  const t = firstHitFraction(pivot, want, boxes);
  const dist = t < 1 ? Math.max(0, t * distance - MOUSE_CAM.margin) : distance;
  return [pivot[0] - d[0] * dist, pivot[1] - d[1] * dist, pivot[2] - d[2] * dist];
}

/**
 * How far behind the pivot the camera has free room: like the line of sight above, but for a cone as
 * wide as the camera, so an edge beside the line does not cut into the view.
 */
export function roomBehind(pivot: Vec3, yaw: number, pitch: number, boxes: readonly Box[]): number {
  const d = viewDir(yaw, pitch);
  const right: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up: Vec3 = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  const D = MOUSE_CAM.distance;
  let free: number = D;
  for (const [r, u] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) {
    const end = [0, 1, 2].map((i) => pivot[i]! - d[i]! * D + (right[i]! * r + up[i]! * u) * ROOM) as Vec3;
    const t = firstHitFraction(pivot, end, boxes);
    if (t < 1) free = Math.min(free, Math.max(0, t * D - MOUSE_CAM.margin));
  }
  return free;
}

/** How far the camera should rise over the mouse for the room it has behind, m. */
export function liftFor(room: number): number {
  const k = Math.max(0, Math.min(1, (LIFT.from - room) / (LIFT.from - LIFT.full)));
  return LIFT.height * k * k * (3 - 2 * k);
}

/** How far the pivot can go up from where it is, at most `LIFT.height`, m. */
export function headroom(pivot: Vec3, boxes: readonly Box[]): number {
  const reach = LIFT.height + MOUSE_CAM.margin;
  return Math.max(0, firstHitFraction(pivot, [pivot[0], pivot[1] + reach, pivot[2]], boxes) * reach - MOUSE_CAM.margin);
}

/** What the camera needs to know about the body it follows. */
export interface Followed {
  feet: Vec3;
  yaw: number;
  pitch: number;
  /** Height the feet gained at once on a ledge this frame, m. */
  stepped?: number;
  /** Speed of a landing this frame, m/s. */
  landed?: number | null;
}

/**
 * The camera of one player over time. The view turns with the input at once; only the distance behind
 * a mouse, the rise over it, the height on ledges and the dip of a landing take time. It never lags into a wall.
 */
export class CameraRig {
  /** The distance behind a mouse now; null before the first frame. */
  distance: number | null = null;
  /** Whether the mouse the camera follows is drawn. */
  showsBody = true;
  /** How far the camera has risen over the mouse because there is no room behind, m. */
  private lift: number | null = null;
  private lag = 0;
  private dip = 0;
  private dipSpeed = 0;

  /** Forgets the past (a new round, a correction from the server). */
  reset(): void {
    this.distance = this.lift = null;
    this.showsBody = true;
    this.lag = this.dip = this.dipSpeed = 0;
  }

  update(camera: UniversalCamera, mode: CameraMode, b: Followed, boxes: readonly Box[], dt: number, still = false): void {
    if (mode === "ghost") {
      this.reset();
      placeCamera(camera, b.feet, b.yaw, b.pitch);
      return;
    }
    this.lag = (this.lag - (b.stepped ?? 0)) * Math.exp(-dt / 0.06);
    if (still) this.dip = this.dipSpeed = 0;
    else this.bounce(b.landed ?? 0, dt);
    if (mode === "cat") {
      placeCamera(camera, [b.feet[0], b.feet[1] + CAT_EYE + this.lag - this.dip, b.feet[2]], b.yaw, b.pitch);
      return;
    }
    // The pivot stays inside the mouse's body, which is always in free space.
    const height = Math.max(0.12, Math.min(BODY.mouse.height - 0.02, MOUSE_CAM.pivot + this.lag - this.dip * 0.6));
    const body: Vec3 = [b.feet[0], b.feet[1] + height, b.feet[2]];
    // Only a lack of room to the side counts: looking up from the floor does not raise the camera.
    const rise = liftFor(roomBehind(body, b.yaw, Math.max(0, b.pitch), boxes));
    const lifted = rise + ((this.lift ?? rise) - rise) * Math.exp(-dt / LIFT.time);
    this.lift = Math.min(lifted, headroom(body, boxes));
    const pivot: Vec3 = [body[0], body[1] + this.lift, body[2]];
    const eye = thirdPersonEye(pivot, b.yaw, b.pitch, boxes);
    const line = Math.hypot(eye[0] - pivot[0], eye[1] - pivot[1], eye[2] - pivot[2]);
    const want = Math.min(line, roomBehind(pivot, b.yaw, b.pitch, boxes));
    const was = this.distance ?? want;
    // Quickly in, slowly out: passing a chair leg does not make the view pump.
    const eased = want + (was - want) * Math.exp(-dt / (want < was ? 0.05 : 0.22));
    this.distance = Math.min(eased, line);
    const d = viewDir(b.yaw, b.pitch);
    const away = Math.hypot(d[0] * this.distance, this.lift - d[1] * this.distance, d[2] * this.distance);
    this.showsBody = away > (this.showsBody ? BODY_SHOWN.hideAt : BODY_SHOWN.showAt);
    placeCamera(camera, [pivot[0] - d[0] * this.distance, pivot[1] - d[1] * this.distance, pivot[2] - d[2] * this.distance], b.yaw, b.pitch);
  }

  /** A landing pushes the eye down a little; a damped spring brings it back. */
  private bounce(landed: number, dt: number): void {
    if (landed > 1.5) this.dipSpeed += Math.min(landed, 7) * 0.3;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.dipSpeed += (-420 * this.dip - 34 * this.dipSpeed) * h;
      this.dip += this.dipSpeed * h;
    }
  }
}

/** Puts the camera somewhere at once. */
export function placeCamera(camera: UniversalCamera, eye: Vec3, yaw: number, pitch: number): void {
  camera.position.set(eye[0], eye[1], eye[2]);
  camera.rotation.set(pitch, yaw, 0);
}
