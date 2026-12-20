// Small helpers to author a map: boxes in a piece's local frame, rotated by quarter turns and moved
// into place, all tagged with the piece's placement slot.
import type { Vec3 } from "../geom";
import type { AssetClass, BoxKind, MapBox, Placement } from "./types";

/** A box in a piece's local frame: x0..x1, y0..y1, z0..z1 around the piece's bottom centre. */
export type LocalBox = [number, number, number, number, number, number];

export class MapBuilder {
  readonly boxes: MapBox[] = [];
  readonly placements: Placement[] = [];

  /** A plain box in world coordinates. */
  box(kind: BoxKind, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, slot?: string): void {
    this.boxes.push({ kind, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], ...(slot ? { slot } : {}) });
  }

  /**
   * Places an asset at `pos` turned by `quarter` quarter turns of yaw
   * with its collision boxes given in the asset's local frame.
   */
  piece(slot: string, asset: string, cls: AssetClass, pos: Vec3, quarter: 0 | 1 | 2 | 3, color: number, local: LocalBox[], kind: BoxKind = cls === "small" ? "prop" : "furniture"): void {
    if (this.placements.some((p) => p.slot === slot)) throw new Error(`duplicate slot ${slot}`);
    this.placements.push({ slot, asset, class: cls, pos, yaw: (quarter * Math.PI) / 2, color, castsShadow: cls === "large" || cls === "character" });
    for (const [x0, y0, z0, x1, y1, z1] of local) {
      const [ax, az] = turn(x0, z0, quarter);
      const [bx, bz] = turn(x1, z1, quarter);
      this.box(kind, pos[0] + ax, pos[1] + y0, pos[2] + az, pos[0] + bx, pos[1] + y1, pos[2] + bz, slot);
    }
  }
}

/** Rotates (x, z) by quarter turns of yaw, the same way as Babylon's rotation.y. */
export function turn(x: number, z: number, quarter: 0 | 1 | 2 | 3): [number, number] {
  switch (quarter) {
    case 0:
      return [x, z];
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
  }
}

/** A table-like piece: a top slab and four square legs (local frame, centred). */
export function tableBoxes(w: number, d: number, top: number, slab = 0.05, leg = 0.06): LocalBox[] {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [-hw, top - slab, -hd, hw, top, hd],
    [-hw, 0, -hd, -hw + leg, top - slab, -hd + leg],
    [hw - leg, 0, -hd, hw, top - slab, -hd + leg],
    [-hw, 0, hd - leg, -hw + leg, top - slab, hd],
    [hw - leg, 0, hd - leg, hw, top - slab, hd],
  ];
}
