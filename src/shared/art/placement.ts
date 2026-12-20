// Art placement shared by the asset build (AO bake, level checks) and the client renderer
// (rich-house-art D4): where each part of an item's model goes for a placed instance. Pure math,
// no three.js. Matrices are column-major 4x4 arrays (three.js Matrix4.fromArray order).
import type { Vec3 } from "../map";

export type Mat4 = number[];

export interface PartBounds {
  min: Vec3;
  max: Vec3;
}

export interface CatalogVariant {
  /** Part names in the asset pack, e.g. "r:kitchencounter_straight_A" or "gen:mug_a". */
  parts: string[];
}

export interface CatalogItem {
  /** "fit": one part stretched to the instance box; "tile": parts repeated along the long axis. */
  layout: "fit" | "tile";
  /** Tile: nominal module length in metres, and an accent part at a module index. */
  module?: number;
  accent?: { part: string; index: number };
  /** "world": placed without turning (stepped items authored rising toward +x, add-halt-art). */
  orient?: "world";
  /** "ceiling": a lamp the dresser hangs from the ceiling at the lamp's position (add-halt-art). */
  mount?: "ceiling";
  variants: Record<string, CatalogVariant>;
}

export const identity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
}

export const translation = (x: number, y: number, z: number): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scaling = (x: number, y: number, z: number): Mat4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export function rotationY(t: number): Mat4 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  return [m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!, m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!, m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!];
}

/** Normal transform for a matrix of rotation and non-uniform scale (inverse transpose of the 3x3). */
export function transformNormal(m: Mat4, n: Vec3): Vec3 {
  const a = m[0]!, b = m[4]!, c = m[8]!, d = m[1]!, e = m[5]!, f = m[9]!, g = m[2]!, h = m[6]!, i = m[10]!;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const D = -(b * i - c * h), E = a * i - c * g, F = -(a * h - b * g);
  const G = b * f - c * e, H = -(a * f - c * d), I = a * e - b * d;
  // Inverse transpose (up to the determinant, which normalisation removes).
  const x = A * n[0] + B * n[1] + C * n[2];
  const y = D * n[0] + E * n[1] + F * n[2];
  const z = G * n[0] + H * n[1] + I * n[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Which side of the instance rect backs onto a wall of its zone (within 0.45 m), if any. */
export function backSide(rect: [number, number, number, number], zoneRect: [number, number, number, number]): "n" | "s" | "w" | "e" | null {
  const d = { n: rect[1] - zoneRect[1], s: zoneRect[3] - rect[3], w: rect[0] - zoneRect[0], e: zoneRect[2] - rect[2] };
  const best = (Object.entries(d) as ["n" | "s" | "w" | "e", number][]).sort((a, b) => a[1] - b[1])[0]!;
  return best[1] <= 0.45 ? best[0] : null;
}

/** Yaw that turns a model's front (+z) away from the wall at `back`. */
export function yawAway(back: "n" | "s" | "w" | "e" | null): number {
  switch (back) {
    case "s":
      return Math.PI;
    case "w":
      return Math.PI / 2;
    case "e":
      return -Math.PI / 2;
    default:
      return 0;
  }
}

/**
 * A model part fitted into a world box: rotated by `yaw` about its bottom centre, then scaled per
 * world axis so its rotated bounds fill the box exactly (silhouettes match colliders, D11).
 */
export function fitMatrix(b: PartBounds, yaw: number, boxMin: Vec3, boxMax: Vec3): Mat4 {
  const c: Vec3 = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  const quarter = Math.abs(Math.round(yaw / (Math.PI / 2))) % 2 === 1;
  const rw = quarter ? d : w;
  const rd = quarter ? w : d;
  const sx = (boxMax[0] - boxMin[0]) / Math.max(rw, 1e-6);
  const sy = (boxMax[1] - boxMin[1]) / Math.max(h, 1e-6);
  const sz = (boxMax[2] - boxMin[2]) / Math.max(rd, 1e-6);
  const pos: Vec3 = [(boxMin[0] + boxMax[0]) / 2, boxMin[1], (boxMin[2] + boxMax[2]) / 2];
  return multiply(translation(...pos), multiply(scaling(sx, sy, sz), multiply(rotationY(yaw), translation(-c[0], -c[1], -c[2]))));
}

export interface PlacedPart {
  part: string;
  matrix: Mat4;
}

/**
 * Yaw for an item away from walls: models are authored long along x, so a box that is clearly
 * longer along z turns the model a quarter (front to +x) instead of stretching it sideways.
 */
export function freeYaw(b: PartBounds, box: { min: Vec3; max: Vec3 }): number {
  const mw = b.max[0] - b.min[0];
  const md = b.max[2] - b.min[2];
  const bw = box.max[0] - box.min[0];
  const bd = box.max[2] - box.min[2];
  return mw > md * 1.2 && bd > bw * 1.2 ? Math.PI / 2 : 0;
}

/** Parts and matrices for a placed instance box. */
export function placeItem(item: CatalogItem, variant: string, box: { min: Vec3; max: Vec3 }, back: ReturnType<typeof backSide>, bounds: (part: string) => PartBounds): PlacedPart[] {
  const v = item.variants[variant] ?? Object.values(item.variants)[0]!;
  const yaw = yawAway(back);
  if (item.layout === "fit" || !item.module) return v.parts.map((part) => ({ part, matrix: fitMatrix(bounds(part), item.orient === "world" ? 0 : back ? yaw : freeYaw(bounds(part), box), box.min, box.max) }));
  const alongX = box.max[0] - box.min[0] >= box.max[2] - box.min[2];
  const len = alongX ? box.max[0] - box.min[0] : box.max[2] - box.min[2];
  const n = Math.max(1, Math.round(len / item.module));
  const out: PlacedPart[] = [];
  for (let i = 0; i < n; i++) {
    const part = item.accent && item.accent.index === i ? item.accent.part : v.parts[i % v.parts.length]!;
    const a = (len * i) / n;
    const b2 = (len * (i + 1)) / n;
    const min: Vec3 = alongX ? [box.min[0] + a, box.min[1], box.min[2]] : [box.min[0], box.min[1], box.min[2] + a];
    const max: Vec3 = alongX ? [box.min[0] + b2, box.max[1], box.max[2]] : [box.max[0], box.max[1], box.min[2] + b2];
    out.push({ part, matrix: fitMatrix(bounds(part), yaw, min, max) });
  }
  return out;
}

/** Gap between an open door panel and its wall line (wall half-thickness 0.1 + 2 cm). */
export const OPEN_DOOR_OFFSET = 0.12;

/**
 * Where the art draws a door (add-halt-art): a closed door spans its doorway; an open door is
 * folded flat against the wall beside the doorway, on the side it opened to, instead of standing
 * square into the room (the compiled `openYaw`), where it would block a walkway the collision keeps
 * free. The prank swing turns the panel away from the wall from this pose.
 */
export function doorArt(d: { hinge: Vec3; closed?: boolean; closedYaw?: number; openYaw: number }): { pos: Vec3; yaw: number } {
  const closed = d.closedYaw ?? 0;
  if (d.closed) return { pos: [...d.hinge] as Vec3, yaw: closed };
  const side: Vec3 = [Math.cos(d.openYaw), 0, -Math.sin(d.openYaw)];
  return { pos: [d.hinge[0] + side[0] * OPEN_DOOR_OFFSET, d.hinge[1], d.hinge[2] + side[2] * OPEN_DOOR_OFFSET], yaw: closed + Math.PI };
}

/**
 * The wall side of an instance's art: for shelves, the compiler's rule (the back panel is across
 * the long axis, on the side nearest the zone wall), so the art's back panel lands on the back
 * collider even when two walls are equally near; for other shapes, backSide.
 */
export function instanceBack(inst: { shape?: string; rect: [number, number, number, number] }, zoneRect: [number, number, number, number]): ReturnType<typeof backSide> {
  if (inst.shape !== "shelves") return backSide(inst.rect, zoneRect);
  const [x0, z0, x1, z1] = inst.rect;
  if (x1 - x0 >= z1 - z0) return Math.abs(zoneRect[3] - z1) < Math.abs(z0 - zoneRect[1]) ? "s" : "n";
  return Math.abs(zoneRect[2] - x1) < Math.abs(x0 - zoneRect[0]) ? "e" : "w";
}

/**
 * The door's yaw during a prank swing (`swing` >= 0, radians at the peak): a closed door rattles in
 * its frame; an open door, folded flat against the wall (doorArt), swings away from the wall into
 * the room it opened to, back toward its compiled open angle, never through the wall.
 */
export function doorPrankYaw(d: { hinge: Vec3; closed?: boolean; closedYaw?: number; openYaw: number; swingSign: number }, swing: number): number {
  if (d.closed) return (d.closedYaw ?? 0) + d.swingSign * swing * 0.08;
  return doorArt(d).yaw - Math.min(Math.abs(swing), Math.PI / 2);
}
