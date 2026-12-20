// Architecture panels of a compiled zone (floor, ceiling, inner wall faces with holes for
// doors and windows) as vertex grids. Shared by the AO bake and the client so the baked per-vertex
// AO lands on the same vertices (rich-house-art D5).
import type { Box, GameMap, Vec3 } from "../map";
import type { LevelDef, Rect, TierId } from "../level/types";
import { DOOR_HEIGHT, slabHoles, WALL_HALF } from "../level/compile";

export interface Panel {
  id: string;
  kind: "floor" | "ceiling" | "wall";
  normal: Vec3;
  positions: Vec3[];
  /** Triangles (indices into positions). */
  indices: number[];
  /** Per-vertex texture coordinates in metres (u along the panel, v up or along z). */
  uvs: [number, number][];
}

const GRID = 0.25;

function lines(a: number, b: number, extra: number[]): number[] {
  const out = new Set<number>();
  for (let x = a; x < b - 1e-6; x += GRID) out.add(Math.round(x * 1000) / 1000);
  out.add(b);
  for (const e of extra) if (e > a && e < b) out.add(Math.round(e * 1000) / 1000);
  return [...out].sort((p, q) => p - q);
}

/** A grid panel on a plane; `keep(u, v)` drops cells (holes). */
function grid(id: string, kind: Panel["kind"], normal: Vec3, us: number[], vs: number[], at: (u: number, v: number) => Vec3, keep: (u: number, v: number) => boolean = () => true, flip = false): Panel {
  const positions: Vec3[] = [];
  const uvs: [number, number][] = [];
  const index = new Map<string, number>();
  const vert = (i: number, j: number) => {
    const k = `${i},${j}`;
    let n = index.get(k);
    if (n === undefined) {
      n = positions.length;
      index.set(k, n);
      positions.push(at(us[i]!, vs[j]!));
      uvs.push([us[i]!, vs[j]!]);
    }
    return n;
  };
  const indices: number[] = [];
  for (let i = 0; i + 1 < us.length; i++) {
    for (let j = 0; j + 1 < vs.length; j++) {
      if (!keep((us[i]! + us[i + 1]!) / 2, (vs[j]! + vs[j + 1]!) / 2)) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      if (flip) indices.push(a, c, b, a, d, c);
      else indices.push(a, b, c, a, c, d);
    }
  }
  return { id, kind, normal, positions, indices, uvs };
}

/** Panels of every zone in the compiled map. */
export function archPanels(def: LevelDef, map: GameMap): Panel[] {
  const out: Panel[] = [];
  const zones = new Set(map.areas.map((a) => a.name));
  const holes0 = slabHoles(def, (map.level?.tier ?? "S") as TierId);
  for (const z of def.zones) {
    if (!zones.has(z.id)) continue;
    const floor = def.floors.find((f) => f.id === z.floor)!;
    const fy = floor.y;
    const cy = fy + floor.ceiling;
    const x0 = z.rect[0] + WALL_HALF;
    const z0 = z.rect[1] + WALL_HALF;
    const x1 = z.rect[2] - WALL_HALF;
    const z1 = z.rect[3] - WALL_HALF;
    // The compiled slab holes (open stairs, floor slots, chutes) are cut out of the floor and the
    // ceiling, exactly where the physics has no slab.
    // A smaller zone inside this one on the same floor (the garden shed inside the garden) draws its
    // own floor and ceiling: cut them out here, or the two coplanar slabs z-fight.
    const inner: Rect[] = def.zones
      .filter((o) => o !== z && zones.has(o.id) && o.floor === z.floor && rectArea(o.rect) < rectArea(z.rect) && overlap(o.rect, z.rect))
      .map((o) => [o.rect[0] + WALL_HALF, o.rect[1] + WALL_HALF, o.rect[2] - WALL_HALF, o.rect[3] - WALL_HALF]);
    const fh = [...(holes0.floorHoles.get(z.floor) ?? []), ...inner];
    const ch = [...(holes0.ceilingHoles.get(z.floor) ?? []), ...inner];
    const cut = (hs: Rect[]) => (u: number, v: number) => !hs.some((h) => u > h[0] && u < h[2] && v > h[1] && v < h[3]);
    const xsOf = (hs: Rect[]) => hs.flatMap((h) => [h[0], h[2]]);
    const zsOf = (hs: Rect[]) => hs.flatMap((h) => [h[1], h[3]]);
    out.push(grid(`${z.id}:floor`, "floor", [0, 1, 0], lines(x0, x1, xsOf(fh)), lines(z0, z1, zsOf(fh)), (u, v) => [u, fy, v], cut(fh), true));
    out.push(grid(`${z.id}:ceiling`, "ceiling", [0, -1, 0], lines(x0, x1, xsOf(ch)), lines(z0, z1, zsOf(ch)), (u, v) => [u, cy, v], cut(ch)));
    // Openings on each wall line: doors (closed or open) and windows are cut out of the panel.
    const holes = (axis: "x" | "z", at: number) =>
      def.openings
        .filter((o) => o.floor === z.floor && o.wall === axis && o.at === at && o.span)
        .map((o) => ({ a: o.span![0], b: o.span![1], y0: fy + (o.kind === "window" ? (o.sill ?? 0.9) : 0), y1: fy + (o.kind === "window" ? (o.top ?? 2.1) : o.kind === "mouseGap" ? 0 : DOOR_HEIGHT) }))
        .filter((h) => h.y1 > h.y0);
    const wall = (id: string, axis: "x" | "z", at: number, face: number, a: number, b: number, normal: Vec3, flip: boolean) => {
      const hs = holes(axis, at);
      const us = lines(a, b, hs.flatMap((h) => [h.a, h.b]));
      const vs = lines(fy, cy, hs.flatMap((h) => [h.y0, h.y1]));
      const keep = (u: number, v: number) => !hs.some((h) => u > h.a && u < h.b && v > h.y0 && v < h.y1);
      out.push(grid(id, "wall", normal, us, vs, (u, v) => (axis === "z" ? [u, v, face] : [face, v, u]), keep, flip));
    };
    wall(`${z.id}:wall-n`, "z", z.rect[1], z0, x0, x1, [0, 0, 1], false);
    wall(`${z.id}:wall-s`, "z", z.rect[3], z1, x0, x1, [0, 0, -1], true);
    wall(`${z.id}:wall-w`, "x", z.rect[0], x0, z0, z1, [1, 0, 0], true);
    wall(`${z.id}:wall-e`, "x", z.rect[2], x1, z0, z1, [-1, 0, 0], false);
  }
  return out;
}

/** Vertical inset of drawn stair boxes (2 mm): a step top level with a floor or a ceiling would z-fight with it. */
export const STAIR_DRAW_INSET = 0.002;

/**
 * Step boxes to draw (open stairs) and boxed stairwell blocks: the art has no stair models yet, so
 * the renderer draws the compiled step boxes themselves, never an invisible stair. Their tops and
 * bottoms are pulled in by STAIR_DRAW_INSET, so a step that ends level with a floor (the top step
 * of a stair under the landing, a cellar stair under the hall) never shares its plane.
 */
export function stairDrawBoxes(map: GameMap): Box[] {
  return map.boxes
    .filter((b) => b.tag === "stairs")
    .map((b) => ({ ...b, min: [b.min[0], b.min[1] + STAIR_DRAW_INSET, b.min[2]] as Vec3, max: [b.max[0], b.max[1] - STAIR_DRAW_INSET, b.max[2]] as Vec3 }));
}

const rectArea = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1]);
const overlap = (a: Rect, b: Rect) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
