// How a small object falls on its side, for the ghosts' pranks (OpenSpec ghost-spectators). It rolls over its own
// outline: it never sinks into what it stands on, never slides, and rests on a flat of its side. The same numbers on
// the server and on every client, so only that it falls has to be sent. No Babylon here.
import { propSources } from "./disguise";
import type { Box, Vec3 } from "./geom";
import type { MapBox, MapDef } from "./maps/types";
import { OUTLINES } from "./topple-outlines";

/** Where an object is on its way down, in the frame of its placement (before its yaw). */
export interface Toppled {
  /** Added to the place it stands at. */
  pos: Vec3;
  /** What it turns about, through the origin of its model: Quaternion.RotationAxis(axis, angle) in Babylon. */
  axis: Vec3;
  angle: number;
}

type Way = (typeof OUTLINES)[keyof typeof OUTLINES][number];

const waysOf = (map: MapDef, slot: string): readonly Way[] => {
  const s = propSources(map).get(slot);
  return s ? OUTLINES[s.kind] : [];
};
const wayOf = (map: MapDef, slot: string, way: number): Way => {
  const w = waysOf(map, slot)[way];
  if (!w) throw new Error(`${slot} cannot fall by way ${way}`);
  return w;
};

/** The most an object leans away from its way, rad. */
const LEAN = 0.6;

/** The angle at which the edge from one corner of an outline to the next lies on the ground. */
const flatAt = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]) => Math.atan2(d - b, c - a);

/** [along, up] of the model's origin when the outline has rolled by `angle`; a negative one leans away. */
function rolled({ outline }: Way, angle: number): [number, number] {
  const n = outline.length;
  const back = angle < 0;
  // Leaning away starts at the other end of the foot.
  let i = back ? n - 1 : 0;
  while (back && outline[i]![1] > 0) i--;
  // Where the corner touches the ground: each edge that lay flat has moved it on by its length.
  let at = outline[i]![0];
  for (;;) {
    const next = (i + (back ? n - 1 : 1)) % n;
    const [a, b] = [outline[i]!, outline[next]!];
    const turn = back ? flatAt(b, a) : flatAt(a, b);
    if (back ? turn < angle : (turn < 0 ? turn + 2 * Math.PI : turn) > angle) break;
    at += (back ? -1 : 1) * Math.hypot(b[0] - a[0], b[1] - a[1]);
    i = next;
  }
  const [u, y] = outline[i]!;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  return [at - (u * c + y * s), u * s - y * c];
}

/** The first flat of the side that holds the object up: its middle is over it. */
function rest({ outline }: Way): { angle: number; from: number; to: number } {
  let [area, mu, my] = [0, 0, 0];
  outline.forEach(([u, y], i) => {
    const [v, z] = outline[(i + 1) % outline.length]!;
    const k = u * z - v * y;
    area += k;
    mu += (u + v) * k;
    my += (y + z) * k;
  });
  [mu, my] = [mu / (3 * area), my / (3 * area)];
  for (let i = 0; i + 1 < outline.length; i++) {
    const [a, b] = [outline[i]!, outline[i + 1]!];
    const angle = flatAt(a, b);
    if (angle < Math.PI / 4) continue;
    const [s, c] = [Math.sin(angle), Math.cos(angle)];
    const along = (u: number, y: number) => u * c + y * s;
    const [from, to, middle] = [along(...a), along(...b), along(mu, my)];
    if (middle <= to) {
      const at = rolled({ outline } as Way, angle)[0];
      return { angle, from: at + from, to: at + to };
    }
  }
  throw new Error("an outline without a side to lie on");
}

/** The angle at which this object lies on its side. */
export const restAngle = (map: MapDef, slot: string, way: number): number => rest(wayOf(map, slot, way)).angle;

/**
 * Where the object of `slot` is when it has turned by `angle` towards `way`: 0 is standing, `restAngle` is lying. Small
 * angles to both sides in turn are a wobble, for which way 0 always works. It stops at lying, and at LEAN the other way.
 */
export function toppled(map: MapDef, slot: string, way: number, turn: number): Toppled {
  const w = wayOf(map, slot, way);
  // `|| 0` is for NaN, which `rolled` would never come back from.
  const angle = Math.min(Math.max(turn || 0, -LEAN), rest(w).angle);
  const [s, c] = towards(w.quarter);
  const [along, up] = angle === 0 ? [0, 0] : rolled(w, angle);
  return { pos: [s * along + 0, up, c * along + 0], axis: [c, 0, 0 - s], angle };
}

/** x and z of a way: quarter turns from +z to +x. */
const towards = (quarter: number): [number, number] => [[0, 1], [1, 0], [0, -1], [-1, 0]][quarter]! as [number, number];

/** Kept clear between a falling object and everything else, m. */
const CLEAR = 0.005;
/** Steps on the way down that are looked at. */
const STEPS = 8;

const free = new WeakMap<MapDef, Map<string, number | null>>();

/**
 * The way this object can fall, as a number for `toppled`: nothing is in its way, and what it stands on also holds it
 * when it lies. null when it can only wobble. The same for everyone, and it says nothing about disguised mice.
 */
export function fallWay(map: MapDef, slot: string): number | null {
  let known = free.get(map);
  if (!known) free.set(map, (known = new Map()));
  let way = known.get(slot);
  if (way === undefined) known.set(slot, (way = findWay(map, slot)));
  return way;
}

function findWay(map: MapDef, slot: string): number | null {
  const source = propSources(map).get(slot);
  if (!source) return null;
  const { pos, yaw } = source.placement;
  const near = map.boxes.filter((b) => b.slot !== slot && [0, 1, 2].every((k) => b.min[k]! < pos[k]! + 0.7 && b.max[k]! > pos[k]! - 0.7));
  const ways = OUTLINES[source.kind];
  // Not all of a kind the same way.
  const first = [...slot].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ways.length;
  for (let k = 0; k < ways.length; k++) {
    const i = (first + k) % ways.length;
    if (fits(ways[i]!, pos, yaw, near)) return i;
  }
  return null;
}

function fits(way: Way, pos: Vec3, yaw: number, near: readonly MapBox[]): boolean {
  const [s, c] = towards(way.quarter);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  /** A place on the map, from along and across the way. */
  const place = (along: number, across: number): [number, number] => {
    const [x, z] = [s * along + c * across, c * along - s * across];
    return [pos[0] + x * cos + z * sin, pos[2] + z * cos - x * sin];
  };
  const { angle, from, to } = rest(way);
  for (let step = 1; step <= STEPS; step++) {
    const turn = (angle * step) / STEPS;
    const [at, up] = rolled(way, turn);
    const [ts, tc] = [Math.sin(turn), Math.cos(turn)];
    const along = way.outline.map(([u, y]) => at + u * tc + y * ts);
    const top = up + Math.max(...way.outline.map(([u, y]) => y * tc - u * ts));
    const corners = [Math.min(...along), Math.max(...along)].flatMap((a) => way.side.map((b) => place(a, b)));
    const [xs, zs] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
    const body: Box = { min: [Math.min(...xs) - CLEAR, pos[1] + CLEAR, Math.min(...zs) - CLEAR], max: [Math.max(...xs) + CLEAR, pos[1] + top + CLEAR, Math.max(...zs) + CLEAR] };
    if (near.some((b) => [0, 1, 2].every((k) => body.min[k]! < b.max[k]! && body.max[k]! > b.min[k]!))) return false;
  }
  // The flat it lies on, over something as high as where it stood.
  return [from, (from + to) / 2, to].every((a) =>
    way.side.every((b) => {
      const [x, z] = place(a, b * 0.6);
      return near.some((n) => Math.abs(n.max[1] - pos[1]) < 0.01 && x > n.min[0] && x < n.max[0] && z > n.min[2] && z < n.max[2]);
    }),
  );
}
