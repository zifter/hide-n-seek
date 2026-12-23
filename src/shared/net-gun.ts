// The net of the cat's net gun in flight (spec room-economy, OpenSpec net-gun): it flies straight, at one speed, up to the
// first thing in its way. The Worker decides whom it catches (src/worker/net-gun.ts); clients draw the same way by the same
// clock.
import { BODY, NET_GUN } from "./constants";
import { forward, type Box, type Vec3 } from "./geom";
import { firstHitFraction } from "./los";
import type { MapDef } from "./maps/types";

/** A net on its way. Times are server ms. */
export interface FlyingNet {
  id: string;
  from: Vec3;
  /** Where it ends if it catches nobody. */
  to: Vec3;
  at: number;
  endAt: number;
}

/** A net that caught nobody falls and lies for this long, ms: only to be looked at. */
export const NET_LIES_MS = 1300;

/** The way of a net shot from the eye along `yaw` and `pitch`. */
export function netWay(map: Pick<MapDef, "boxes" | "bounds">, eye: Vec3, yaw: number, pitch: number): { to: Vec3; ms: number } {
  const [fx, fz] = forward(yaw);
  const cos = Math.cos(pitch);
  const dir: Vec3 = [fx * cos, Math.sin(pitch), fz * cos];
  // The floor and the walls around the map are its bounds, not boxes.
  let far: number = NET_GUN.range;
  for (const i of [0, 1, 2]) {
    const room = dir[i]! > 0 ? map.bounds.max[i]! - eye[i]! : eye[i]! - map.bounds.min[i]!;
    if (Math.abs(dir[i]!) > 1e-9) far = Math.min(far, Math.max(0, room) / Math.abs(dir[i]!));
  }
  const at = (d: number) => eye.map((v, i) => v + dir[i]! * d) as Vec3;
  const free = far * firstHitFraction(eye, at(far), map.boxes);
  // A little short of what it hits.
  const d = free < NET_GUN.range ? Math.max(0, free - 0.02) : free;
  return { to: at(d), ms: (d / NET_GUN.speed) * 1000 };
}

/** Where a net is at `now`. */
export function netAt(n: Pick<FlyingNet, "from" | "to" | "at" | "endAt">, now: number): Vec3 {
  const k = n.endAt <= n.at ? 1 : Math.max(0, Math.min(1, (now - n.at) / (n.endAt - n.at)));
  return n.from.map((v, i) => v + (n.to[i]! - v) * k) as Vec3;
}

/** How far a point is from a box, m; 0 inside. */
export function fromBox(p: Vec3, b: Pick<Box, "min" | "max">): number {
  return Math.hypot(...p.map((v, i) => Math.max(b.min[i]! - v, 0, v - b.max[i]!)));
}

/** How far a point is from the body of a mouse at `pos`, m: it is round. */
export function fromMouse(p: Vec3, pos: Vec3): number {
  const up = Math.max(pos[1] - p[1], 0, p[1] - pos[1] - BODY.mouse.height);
  return Math.hypot(Math.max(0, Math.hypot(p[0] - pos[0], p[2] - pos[2]) - BODY.mouse.radius), up);
}
