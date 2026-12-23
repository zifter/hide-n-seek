// The cat's items in a round (spec room-economy): what clients are told of them, and the rules both sides share. The Worker
// decides (src/worker/items.ts).
import { BODY, ECONOMY } from "./constants";
import { forward, type Vec3 } from "./geom";
import { firstHitFraction, segmentBlocked } from "./los";
import type { MapDef } from "./maps/types";
import type { FlyingNet } from "./net-gun";
import { bodyBlocked, supportBelow } from "./physics";

/** What the cat can use: the spare mask works by itself. */
export type UsableItem = "mousetrap" | "popper" | "netgun";
export const USABLE: readonly UsableItem[] = ["mousetrap", "popper", "netgun"];

export interface Trap {
  id: string;
  /** On what it lies on. */
  pos: Vec3;
  yaw: number;
}

/** A popper on its way or lying. Times are server ms. */
export interface Popper {
  id: string;
  from: Vec3;
  /** Where it comes to rest, on the surface. */
  to: Vec3;
  at: number;
  landAt: number;
  popAt: number;
}

/** The items as one player may know them. */
export interface ItemsView {
  traps: Trap[];
  poppers: Popper[];
  /** Nets of the net gun on their way; absent when there are none. */
  nets?: FlyingNet[];
  /**
   * Mice that cannot move, in a trap or under a net (until `net`): every one it can see for the cat, itself for a mouse. Mice and
   * ghosts see all nets.
   */
  held: { id: string; until: number; net?: number }[];
}

/** What just happened. `ids`: for the cat only, the mice a popper shows it. */
export interface ItemEvent {
  kind: "placed" | "snapped" | "disarmed" | "thrown" | "popped" | "fired" | "netted";
  id: string;
  pos: Vec3;
  at: number;
  ids?: string[];
}

export type ItemError = "none_left" | "near_hole" | "no_place" | "not_allowed" | "reload";

/** A trap lies where a cat could stand: never under a table. */
const TRAP_BODY = BODY.cat;
/** How much lower or higher than the cat's feet a trap can lie, m. */
const TRAP_STEP = 0.3;

/** Where a cat at `pos` that looks along `yaw` puts a trap, or why it cannot. */
export function trapPlace(map: Pick<MapDef, "boxes" | "bounds" | "mouseHoles">, pos: Vec3, yaw: number): Vec3 | "near_hole" | "no_place" {
  const [fx, fz] = forward(yaw);
  const x = pos[0] + fx * ECONOMY.trapForward;
  const z = pos[2] + fz * ECONOMY.trapForward;
  const { min, max } = map.bounds;
  const r = TRAP_BODY.radius;
  if (x < min[0] + r || x > max[0] - r || z < min[2] + r || z > max[2] - r) return "no_place";
  const top = pos[1] + TRAP_STEP;
  const floorAt = (dx: number, dz: number) => supportBelow(map.boxes, x + dx, z + dz, 0.02, top) ?? min[1];
  const y = supportBelow(map.boxes, x, z, r, top) ?? min[1];
  // Flat, and near the height of the feet: never half over an edge.
  if (Math.abs(y - pos[1]) > TRAP_STEP || [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => y - floorAt(dx!, dz!) > 0.03)) return "no_place";
  const at: Vec3 = [x, y, z];
  if (bodyBlocked(map.boxes, at, TRAP_BODY) || segmentBlocked([pos[0], top + 0.05, pos[2]], [x, y + 0.1, z], map.boxes)) return "no_place";
  return map.mouseHoles.some((h) => sameStorey(h.pos, at) && Math.hypot(h.pos[0] - x, h.pos[2] - z) < ECONOMY.trapHoleExclusion) ? "near_hole" : at;
}

export const sameStorey = (a: Vec3, b: Vec3): boolean => Math.abs(a[1] - b[1]) < 1.5;

/** Where a popper thrown from the eye along `yaw` and `pitch` comes to rest: below the first thing it meets, or 10 m ahead. */
export function popperPath(map: Pick<MapDef, "boxes" | "bounds">, eye: Vec3, yaw: number, pitch: number): Vec3 {
  const [fx, fz] = forward(yaw);
  const cos = Math.cos(pitch);
  const dir: Vec3 = [fx * cos, Math.sin(pitch), fz * cos];
  const { min, max } = map.bounds;
  const far = eye.map((v, i) => v + dir[i]! * ECONOMY.popperRange) as Vec3;
  // Its own size short of what it hits.
  const f = Math.max(0, firstHitFraction(eye, far, map.boxes) - POPPER_SIZE / ECONOMY.popperRange);
  const at = eye.map((v, i) => Math.max(min[i]! + (i === 1 ? 0 : POPPER_SIZE), Math.min(max[i]! - POPPER_SIZE, v + (far[i]! - v) * f))) as Vec3;
  return [at[0], supportBelow(map.boxes, at[0], at[2], 0.05, at[1]) ?? min[1], at[2]];
}
const POPPER_SIZE = 0.15;

/**
 * Where on the way from `a` to `b` a mouse comes closest to the middle of a trap with its paws in reach of it, or null.
 * The way counts, not only its ends: a fast one is not over the trap in any upload.
 */
export function crossesTrap(a: Vec3, b: Vec3, trap: Vec3): Vec3 | null {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const len2 = dx * dx + dz * dz;
  // The part of the way that is near enough from above, and the part that is low enough: they have to meet.
  const mid = len2 < 1e-9 ? 1 : ((trap[0] - a[0]) * dx + (trap[2] - a[2]) * dz) / len2;
  const off = Math.hypot(a[0] + dx * mid - trap[0], a[2] + dz * mid - trap[2]);
  const reach = ECONOMY.trapRadius + BODY.mouse.radius;
  if (off > reach) return null;
  const half = len2 < 1e-9 ? Infinity : Math.sqrt((reach * reach - off * off) / len2);
  const [below, rise] = [trap[1] - a[1], b[1] - a[1]];
  const [h0, h1] = Math.abs(rise) < 1e-9 ? (Math.abs(below) <= ECONOMY.trapHeight ? [0, 1] : [1, 0]) : [(below - ECONOMY.trapHeight) / rise, (below + ECONOMY.trapHeight) / rise].sort((x, y) => x - y);
  const [from, to] = [Math.max(0, mid - half, h0!), Math.min(1, mid + half, h1!)];
  if (from > to) return null;
  const k = Math.max(from, Math.min(to, mid));
  return [a[0] + dx * k, a[1] + rise * k, a[2] + dz * k];
}
