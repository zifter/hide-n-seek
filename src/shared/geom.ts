// Geometry shared by the client, the room server and the bots: vectors and axis-aligned boxes.

export type Vec3 = [number, number, number];

/** An axis-aligned box. Map collision is only boxes (rebuild-on-babylon D3). */
export interface Box {
  min: Vec3;
  max: Vec3;
  /** Bars: they stop a body, but not a look, a net or anything thrown. */
  bars?: true;
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

/** What movement and line of sight need from a map. */
export interface Collision {
  boxes: readonly Box[];
  bounds: Bounds;
  /** Where a ghost may fly, when it is not all of the bounds: boxes that touch each other. */
  ghostSpace?: readonly Box[];
}

/** Horizontal forward (x, z) for a yaw in radians: 0 looks toward +z, as Babylon's rotation.y. */
export function forward(yaw: number): [number, number] {
  return [Math.sin(yaw), Math.cos(yaw)];
}

/** Yaw that faces from a to b in the horizontal plane. */
export function yawTo(ax: number, az: number, bx: number, bz: number): number {
  return Math.atan2(bx - ax, bz - az);
}

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  let x = a % (2 * Math.PI);
  if (x > Math.PI) x -= 2 * Math.PI;
  if (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}

export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({
  min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
  max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
});
