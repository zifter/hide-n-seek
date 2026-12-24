// The net of the cat's net gun in flight (spec room-economy, OpenSpec net-gun): it flies straight, at one speed, up to the
// first thing in its way. The Worker decides whom it catches (src/worker/net-gun.ts); clients draw the same way by the same
// clock.
import { NET_GUN } from "./constants";
import { forward, type Box, type Vec3 } from "./geom";
import { firstHitFraction } from "./los";
import type { MapDef } from "./maps/types";
import { netMeets, type Catchable } from "./net-check";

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

/** The way of a net shot from the eye along `yaw` and `pitch`, up to the first thing in its way. */
export function netWay(map: Pick<MapDef, "boxes" | "bounds">, eye: Vec3, yaw: number, pitch: number, range: number = NET_GUN.range): { to: Vec3; ms: number } {
  const [fx, fz] = forward(yaw);
  const cos = Math.cos(pitch);
  const dir: Vec3 = [fx * cos, Math.sin(pitch), fz * cos];
  // The floor and the walls around the map are its bounds, not boxes.
  let far = range;
  for (const i of [0, 1, 2]) {
    const room = dir[i]! > 0 ? map.bounds.max[i]! - eye[i]! : eye[i]! - map.bounds.min[i]!;
    if (Math.abs(dir[i]!) > 1e-9) far = Math.min(far, Math.max(0, room) / Math.abs(dir[i]!));
  }
  const at = (d: number) => eye.map((v, i) => v + dir[i]! * d) as Vec3;
  const free = far * firstHitFraction(eye, at(far), map.boxes);
  // A little short of what it hits.
  const d = free < range ? Math.max(0, free - 0.02) : free;
  return { to: at(d), ms: (d / NET_GUN.speed) * 1000 };
}

/** Where a net is at `now`. */
export function netAt(n: Pick<FlyingNet, "from" | "to" | "at" | "endAt">, now: number): Vec3 {
  const k = n.endAt <= n.at ? 1 : Math.max(0, Math.min(1, (now - n.at) / (n.endAt - n.at)));
  return n.from.map((v, i) => v + (n.to[i]! - v) * k) as Vec3;
}

/** How big a net is this long after the shot, 0..1: it opens on its way. */
export const netOpen = (ms: number): number => NET_GUN.packed + (1 - NET_GUN.packed) * Math.max(0, Math.min(1, ms / NET_GUN.openMs));

/** One look at a net takes in the last bit of its way, m, so that nothing between two looks is flown past. */
const LOOK_BACK = 0.1;

/** Whether a net comes over this body just before `at`: with its rim, as open as it is by then. `less` makes it smaller, m. */
export function netCatches(n: Pick<FlyingNet, "from" | "to" | "at" | "endAt">, at: number, body: Catchable, boxes: readonly Box[], less = 0): boolean {
  return netMeets(netAt(n, at - (LOOK_BACK / NET_GUN.speed) * 1000), netAt(n, at), NET_GUN.radius * netOpen(at - n.at) - less, body, boxes) !== null;
}
