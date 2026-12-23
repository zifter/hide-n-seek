// Walking along waypoint links with the shared movement (rebuild-on-babylon D8). Bots use the same
// steering as the map test that checks every link, so a link that passes the test is one a bot can
// walk.
import { BODY, MOVE, type BodyDims } from "./constants";
import type { Collision, Vec3 } from "./geom";
import { lineOfSight } from "./los";
import { step, type Body, type WalkInput } from "./physics";
import type { BodyTag, MapDef, Waypoint } from "./maps/types";

export function dimsOf(tag: BodyTag): BodyDims {
  return tag === "cat" ? BODY.cat : BODY.mouse;
}

export function speedOf(tag: BodyTag): number {
  return tag === "cat" ? MOVE.catSpeed : tag === "carrier" ? MOVE.carrierSpeed : MOVE.mouseSpeed;
}

/** How close (horizontally, m) a body has to come to a waypoint to have reached it. */
export const ARRIVE = 0.12;

/** The walking input that moves a body at `speed` straight toward `target` (horizontally). */
export function steer(body: Body, target: Vec3, speed: number, dt = MOVE.dt): WalkInput {
  const dx = target[0] - body.pos[0];
  const dz = target[2] - body.pos[2];
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return { vx: 0, vz: 0, jump: false };
  const v = Math.min(speed, d / dt);
  return { vx: (dx / d) * v, vz: (dz / d) * v, jump: false };
}

/** Whether a body stands at a waypoint: close horizontally, on the ground at its height. */
export function arrived(body: Body, target: Vec3): boolean {
  return body.onGround && Math.hypot(target[0] - body.pos[0], target[2] - body.pos[2]) < ARRIVE && Math.abs(body.pos[1] - target[1]) < 0.02;
}

export interface WalkResult {
  ok: boolean;
  body: Body;
  seconds: number;
}

/** Walks a body from `from` to `to` as a bot would, jumping at the start if asked. */
export function walkLink(map: Collision, tag: BodyTag, from: Vec3, to: Vec3, jump: boolean): WalkResult {
  if (jump && tag === "carrier") return { ok: false, body: { pos: [...from] as Vec3, vy: 0, onGround: true }, seconds: 0 };
  const dims = dimsOf(tag);
  const speed = speedOf(tag);
  let body: Body = { pos: [from[0], from[1], from[2]], vy: 0, onGround: true };
  const limit = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / speed + 2;
  let t = 0;
  for (let i = 0; t < limit; i++, t += MOVE.dt) {
    const input = steer(body, to, speed);
    if (i === 0 && jump) input.jump = true;
    body = step(body, input, MOVE.dt, map, dims);
    if (arrived(body, to)) return { ok: true, body, seconds: t };
  }
  return { ok: false, body, seconds: t };
}

const adjacency = new WeakMap<MapDef, Map<BodyTag, Map<string, { to: string; jump: boolean }[]>>>();

/** The waypoint graph as adjacency per body tag (jumps and drops one way, walks both ways); cached. */
export function linksFor(map: MapDef, tag: BodyTag): Map<string, { to: string; jump: boolean }[]> {
  let byTag = adjacency.get(map);
  if (!byTag) adjacency.set(map, (byTag = new Map()));
  const cached = byTag.get(tag);
  if (cached) return cached;
  const out = new Map<string, { to: string; jump: boolean }[]>();
  for (const w of map.waypoints) out.set(w.id, []);
  for (const l of map.links) {
    if (!l.bodies.includes(tag)) continue;
    out.get(l.a)!.push({ to: l.b, jump: !!l.jump });
    if (!l.jump && !l.drop) out.get(l.b)!.push({ to: l.a, jump: false });
  }
  byTag.set(tag, out);
  return out;
}

/** Path length in metres along a waypoint path. */
export function pathLength(map: MapDef, ids: readonly string[]): number {
  let d = 0;
  for (let i = 1; i < ids.length; i++) {
    const a = map.waypoints.find((w) => w.id === ids[i - 1])!.pos;
    const b = map.waypoints.find((w) => w.id === ids[i])!.pos;
    d += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  return d;
}

/**
 * Shortest path of waypoint ids by straight-line length (Dijkstra). The search stops after
 * `maxExpansions` nodes (spec bot-players, bounded bot work) and then reports no path.
 */
export function findPath(map: MapDef, tag: BodyTag, from: string, to: string, maxExpansions = 200): string[] | null {
  const adj = linksFor(map, tag);
  const pos = new Map(map.waypoints.map((w) => [w.id, w.pos]));
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const open = new Set([from]);
  let expansions = 0;
  while (open.size) {
    if (++expansions > maxExpansions) return null;
    let cur = "";
    let best = Infinity;
    for (const id of open) if (dist.get(id)! < best) (best = dist.get(id)!), (cur = id);
    open.delete(cur);
    if (cur === to) break;
    for (const { to: n } of adj.get(cur) ?? []) {
      const a = pos.get(cur)!;
      const b = pos.get(n)!;
      const nd = best + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (nd < (dist.get(n) ?? Infinity)) {
        dist.set(n, nd);
        prev.set(n, cur);
        open.add(n);
      }
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0]!)!);
  return path;
}

/** Every route from one waypoint: lengths (with penalties) and the way back to the start. */
export interface Routes {
  from: string;
  dist: Map<string, number>;
  prev: Map<string, string>;
}

/**
 * Routes from one waypoint to every waypoint a body can reach, in one bounded search (Dijkstra, at
 * most `maxExpansions` nodes): one search serves many goals in a tick. `penalty` makes a waypoint
 * dearer to pass, in metres; it may depend on where the way comes from.
 */
export function routesFrom(map: MapDef, tag: BodyTag, from: string, penalty?: (at: Vec3, from: Vec3) => number, maxExpansions = 200): Routes {
  const adj = linksFor(map, tag);
  const pos = new Map(map.waypoints.map((w) => [w.id, w.pos]));
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  for (let n = 0; n < maxExpansions; n++) {
    let cur = "";
    let best = Infinity;
    for (const [id, d] of dist) if (!done.has(id) && d < best) (best = d), (cur = id);
    if (!cur) break;
    done.add(cur);
    for (const { to } of adj.get(cur) ?? []) {
      const a = pos.get(cur)!;
      const b = pos.get(to)!;
      const nd = best + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + (penalty?.(b, a) ?? 0);
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, cur);
      }
    }
  }
  return { from, dist, prev };
}

/** The waypoint ids of a route found by `routesFrom`, or null when `to` was not reached. */
export function routeTo(r: Routes, to: string): string[] | null {
  if (!r.dist.has(to)) return null;
  const path = [to];
  while (path[0] !== r.from) path.unshift(r.prev.get(path[0]!)!);
  return path;
}

/**
 * Whether a body can walk straight from one point to another at the same height: nothing solid
 * between its shins and its head in a corridor as wide as the body.
 */
export function clearWalk(map: MapDef, tag: BodyTag, from: Vec3, to: Vec3): boolean {
  const dims = dimsOf(tag);
  const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
  if (d < 1e-3) return true;
  const ux = (to[0] - from[0]) / d;
  const uz = (to[2] - from[2]) / d;
  // A body that leans on a wall is a hair inside it.
  const half = dims.radius - 1e-3;
  const mx = (from[0] + to[0]) / 2;
  const mz = (from[2] + to[2]) / 2;
  // The corridor and a box are both rectangles from above: they overlap unless one of their four axes parts them.
  const wide = (Math.abs(ux) * d) / 2 + Math.abs(uz) * half;
  const deep = (Math.abs(uz) * d) / 2 + Math.abs(ux) * half;
  return !map.boxes.some((b) => {
    if (b.max[1] <= from[1] + MOVE.stepUp + 0.01 || b.min[1] >= from[1] + dims.height * 0.98) return false;
    const hx = (b.max[0] - b.min[0]) / 2;
    const hz = (b.max[2] - b.min[2]) / 2;
    const cx = b.min[0] + hx - mx;
    const cz = b.min[2] + hz - mz;
    if (Math.abs(cx) >= hx + wide || Math.abs(cz) >= hz + deep) return false;
    return Math.abs(cx * ux + cz * uz) < d / 2 + Math.abs(ux) * hx + Math.abs(uz) * hz && Math.abs(cx * uz - cz * ux) < half + Math.abs(uz) * hx + Math.abs(ux) * hz;
  });
}

/** Whether a body that walks at a point gets there. Only what is near the way is looked at: a body does not stray far from it. */
function slidesTo(map: MapDef, tag: BodyTag, from: Vec3, to: Vec3): boolean {
  const boxes = map.boxes.filter((b) => [0, 2].every((i) => b.max[i]! > Math.min(from[i]!, to[i]!) - 1 && b.min[i]! < Math.max(from[i]!, to[i]!) + 1));
  return walkLink({ bounds: map.bounds, boxes }, tag, from, to, false).ok;
}

/** The waypoints about at a body's height, nearest first. On top of something it walked up, like the toy castle, there is none: then those on the floor below. */
function waypointsAround(map: MapDef, p: Vec3, tag: BodyTag, exclude?: ReadonlySet<string>): Waypoint[] {
  const ids = linksFor(map, tag);
  const usable = map.waypoints.filter((w) => ids.get(w.id)!.length > 0 && !exclude?.has(w.id));
  const level = usable.filter((w) => Math.abs(w.pos[1] - p[1]) <= 0.3);
  return (level.length ? level : usable.filter((w) => w.pos[1] < p[1] && p[1] - w.pos[1] <= 0.9))
    .map((w) => ({ w, d: Math.hypot(w.pos[0] - p[0], w.pos[2] - p[2]) }))
    .sort((a, b) => a.d - b.d)
    .map(({ w }) => w);
}

/**
 * The nearest waypoint a body really gets to from where it stands, null if none: one it can walk straight to. In a corner there may
 * be no straight way: then one it gets to by sliding along what is in its way. At a closed door the near ones are all behind walls:
 * then one farther away it can walk straight to.
 */
export function wayOut(map: MapDef, p: Vec3, tag: BodyTag, exclude?: ReadonlySet<string>): Waypoint | null {
  const all = waypointsAround(map, p, tag, exclude);
  const straight = (w: Waypoint) => clearWalk(map, tag, p, w.pos);
  return all.slice(0, 6).find(straight) ?? all.slice(0, 6).find((w) => slidesTo(map, tag, p, w.pos)) ?? all.slice(6).find(straight) ?? null;
}

/** The waypoint to begin a way with: one the body really gets to, or the plain nearest if there is none. */
export function reachableWaypoint(map: MapDef, p: Vec3, tag: BodyTag, exclude?: ReadonlySet<string>): Waypoint | null {
  return wayOut(map, p, tag, exclude) ?? waypointsAround(map, p, tag, exclude)[0] ?? null;
}

/**
 * The waypoint nearest to a point at about the same height (within `dy` m), for a body tag. With
 * `dy = Infinity` the height is ignored (a cat looking up at a shelf).
 */
export function nearestWaypoint(map: MapDef, p: Vec3, tag?: BodyTag, dy = 0.3, exclude?: ReadonlySet<string>): Waypoint | null {
  const usable = tag ? new Set(map.links.filter((l) => l.bodies.includes(tag)).flatMap((l) => [l.a, l.b])) : null;
  let best: Waypoint | null = null;
  let bd = Infinity;
  for (const w of map.waypoints) {
    if (usable && !usable.has(w.id)) continue;
    if (exclude?.has(w.id)) continue;
    if (Math.abs(w.pos[1] - p[1]) > dy) continue;
    const d = Math.hypot(w.pos[0] - p[0], w.pos[2] - p[2]);
    if (d < bd) (bd = d), (best = w);
  }
  return best;
}
