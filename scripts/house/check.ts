// Checks the house by size: node scripts/run-ts.mjs scripts/house/check.ts S|M|L|core+garden+… [--json file]
// Routes (carrier, exits, the cat's tour), how far every hiding spot is seen, and dead spots: places
// a mouse can stand where no net reaches from anywhere the cat can stand.
import { writeFileSync } from "node:fs";
import { BODY, NET } from "../../src/shared/constants";
import { yawTo, type Box, type Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { house, houseWith, HOUSE_WAYPOINTS, type HouseSize, type Wing } from "../../src/shared/maps/house";
import type { BodyTag } from "../../src/shared/maps/types";
import { findPath, linksFor, pathLength, walkLink } from "../../src/shared/nav";
import { swingCatches } from "../../src/shared/net-check";
import { bodyBlocked } from "../../src/shared/physics";

const size = process.argv[2] ?? "L";
const map = /^[SML]$/.test(size) ? house(size as HouseSize) : houseWith(size.split("+").filter((w) => w !== "core") as Wing[]);
const N = 1000;
const wp = new Map(map.waypoints.map((w) => [w.id, w.pos]));
const roomOfWp = new Map(HOUSE_WAYPOINTS.map((w) => [w.id, w.room]));
const len = (tag: BodyTag, a: string, b: string) => {
  const p = findPath(map, tag, a, b, N);
  return p ? pathLength(map, p) : null;
};
const say = (s: string) => console.log(s);

// ---- Reachability and exits ----------------------------------------------------------------------
const nearestWp = (p: Vec3) => [...map.waypoints].sort((a, b) => Math.hypot(a.pos[0] - p[0], (a.pos[1] - p[1]) * 4, a.pos[2] - p[2]) - Math.hypot(b.pos[0] - p[0], (b.pos[1] - p[1]) * 4, b.pos[2] - p[2]))[0]!.id;
const start = nearestWp(map.catSpawn.pos);
const catWps = map.waypoints.filter((w) => linksFor(map, "cat").get(w.id)!.length);
for (const w of catWps) if (len("cat", start, w.id) === null) say(`! cat cannot reach ${w.id}`);
for (const w of map.waypoints) {
  if (len("mouse", start, w.id) === null) say(`! mouse cannot reach ${w.id}`);
  if (len("mouse", w.id, start) === null) say(`! mouse cannot leave ${w.id}`);
}
const exits = new Map<string, { cat: Set<string>; mouse: Set<string> }>();
for (const r of map.rooms) exits.set(r.id, { cat: new Set(), mouse: new Set() });
for (const l of map.links) {
  const [ra, rb] = [roomOfWp.get(l.a)!, roomOfWp.get(l.b)!];
  if (ra === rb) continue;
  const e = exits.get(ra)!;
  if (l.bodies.includes("cat")) (e.cat.add(rb), exits.get(rb)!.cat.add(ra));
  else e.mouse.add(rb), !l.drop && !l.jump && exits.get(rb)!.mouse.add(ra);
}
const exitRows = [...exits].map(([id, e]) => ({ id, cat: [...e.cat], mouseOnly: [...e.mouse].filter((x) => !e.cat.has(x) || true) }));
for (const e of exitRows) say(`${e.id}: cat ${e.cat.join(",")} | mouse only ${e.mouseOnly.join(",")}`);

// ---- Cheese ---------------------------------------------------------------------------------------
const cheese = map.cheeseSpots.map((c) => {
  const lead = walkLink(map, "carrier", c.pos, wp.get(c.near)!, false).ok;
  const to = map.mouseHoles.map((h) => {
    const d = len("carrier", c.near, h.near);
    return d === null ? null : Math.round((d + Math.hypot(c.pos[0] - wp.get(c.near)![0], c.pos[2] - wp.get(c.near)![2]) + Math.hypot(h.pos[0] - wp.get(h.near)![0], h.pos[2] - wp.get(h.near)![2])) * 10) / 10;
  });
  say(`cheese ${c.id}: ${to.join(" / ")} m${lead ? "" : "  ! no lead"}`);
  return { id: c.id, to };
});

// ---- The cat's tour ---------------------------------------------------------------------------------
const view = map.hidingSpots.map((s) => {
  const t: Vec3 = [s.pos[0], s.pos[1] + 0.18, s.pos[2]];
  const near = catWps.filter((w) => Math.abs(w.pos[1] - s.pos[1]) < 1.5).sort((a, b) => Math.hypot(a.pos[0] - t[0], a.pos[2] - t[2]) - Math.hypot(b.pos[0] - t[0], b.pos[2] - t[2]));
  return (near.slice(0, 6).find((w) => lineOfSight([w.pos[0], w.pos[1] + 0.88, w.pos[2]], t, map.boxes)) ?? near[0]!).id;
});
const stops = [...new Set(view)];
const D = new Map<string, number>();
for (const a of [start, ...stops]) for (const b of stops) D.set(`${a}|${b}`, len("cat", a, b) ?? 999);
let tour = [start];
const left = new Set(stops);
while (left.size) {
  const at = tour[tour.length - 1]!;
  const n = [...left].sort((a, b) => D.get(`${at}|${a}`)! - D.get(`${at}|${b}`)!)[0]!;
  tour.push(n), left.delete(n);
}
const total = (t: string[]) => t.slice(1).reduce((s, x, i) => s + D.get(`${t[i]}|${x}`)!, 0);
for (let better = true; better; ) {
  better = false;
  for (let i = 1; i < tour.length - 1; i++)
    for (let j = i + 1; j < tour.length; j++) {
      const t = [...tour.slice(0, i), ...tour.slice(i, j + 1).reverse(), ...tour.slice(j + 1)];
      if (total(t) < total(tour) - 1e-6) (tour = t), (better = true);
    }
}
const tourLen = Math.round(total(tour));
say(`tour ${tourLen} m over ${stops.length} stops for ${map.hidingSpots.length} spots: ${Math.round(tourLen / 3.4)} s running + ${map.hidingSpots.length} s looking`);

// ---- Dead spots ------------------------------------------------------------------------------------
const CELL = 1;
const grid = new Map<number, Box[]>();
const key = (i: number, k: number) => (i + 50) * 1000 + k + 50;
for (const b of map.boxes)
  for (let i = Math.floor(b.min[0] - 0.3); i <= Math.floor(b.max[0] + 0.3); i++)
    for (let k = Math.floor(b.min[2] - 0.3); k <= Math.floor(b.max[2] + 0.3); k++) grid.set(key(i, k), [...(grid.get(key(i, k)) ?? []), b]);
const near = (x: number, z: number) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
const STEP = 0.1;
interface Cell { p: Vec3; seen: boolean }
function flood(tag: "mouse" | "cat", starts: Vec3[]): Map<string, Cell> {
  const dims = BODY[tag];
  const nx = (v: number) => Math.round((v - map.bounds.min[0]) / STEP);
  const nz = (v: number) => Math.round((v - map.bounds.min[2]) / STEP);
  const X = (i: number) => map.bounds.min[0] + i * STEP;
  const Z = (i: number) => map.bounds.min[2] + i * STEP;
  const tops = new Map<number, number[]>();
  const all = new Map<number, number[]>();
  const support = (i: number, k: number, y: number) => (levels(i, k), Math.max(-99, ...all.get(i * 10000 + k)!.filter((t) => t <= y + 1e-6)));
  const levels = (i: number, k: number): number[] => {
    const id = i * 10000 + k;
    let t = tops.get(id);
    if (t) return t;
    const x = X(i);
    const z = Z(k);
    const bs = near(x, z);
    const r = dims.radius - 1e-3;
    const at = new Set<number>();
    for (const b of bs) {
      const dx = Math.max(b.min[0] - x, 0, x - b.max[0]);
      const dz = Math.max(b.min[2] - z, 0, z - b.max[2]);
      if (dx * dx + dz * dz < r * r) at.add(Math.round(b.max[1] * 1000) / 1000);
    }
    all.set(id, [...at]);
    const inside = x >= map.bounds.min[0] + dims.radius - 1e-6 && x <= map.bounds.max[0] - dims.radius + 1e-6 && z >= map.bounds.min[2] + dims.radius - 1e-6 && z <= map.bounds.max[2] - dims.radius + 1e-6;
    t = inside ? [...at].filter((y) => y + dims.height <= map.bounds.max[1] && !bodyBlocked(bs, [x, y, z], dims)) : [];
    tops.set(id, t);
    return t;
  };
  const free = (x: number, y: number, z: number) => !bodyBlocked(near(x, z), [x, y, z], dims);
  const out = new Map<string, Cell>();
  const queue: [number, number, number][] = [];
  const push = (i: number, k: number, y: number) => {
    const id = `${i},${k},${y}`;
    if (out.has(id)) return;
    out.set(id, { p: [X(i), y, Z(k)], seen: false });
    queue.push([i, k, y]);
  };
  for (const from of starts) for (const y of levels(nx(from[0]), nz(from[2]))) if (Math.abs(y - from[1]) < 0.05) push(nx(from[0]), nz(from[2]), y);
  const J: [number, number][] = [];
  for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) if ((a || b) && a * a + b * b <= 64) J.push([a, b]);
  for (let q = 0; q < queue.length; q++) {
    const [i, k, y] = queue[q]!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ls = levels(i + a, k + b);
      const up = ls.filter((t) => t > y + 1e-6 && t <= y + 0.121);
      if (up.length) push(i + a, k + b, Math.max(...up));
      // Straight on or down: the first floor under it, if the body passes the edge.
      if (free(X(i + a), y, Z(k + b))) {
        // The highest top under it, which has to be a place it fits.
        const top = support(i + a, k + b, y);
        if (ls.includes(top)) push(i + a, k + b, top);
      }
    }
    for (const [a, b] of J) {
      for (const t of levels(i + a, k + b)) {
        if (t <= y + 0.121 || t > y + 0.68) continue;
        if (out.has(`${i + a},${k + b},${t}`)) continue;
        const n = Math.ceil(Math.hypot(a, b));
        let ok = free(X(i), t + 0.02, Z(k)) && free(X(i), (y + t) / 2, Z(k));
        for (let s = 1; ok && s <= n; s++) ok = free(X(i) + (a * STEP * s) / n, t + 0.02, Z(k) + (b * STEP * s) / n);
        if (ok) push(i + a, k + b, t);
      }
    }
  }
  return out;
}
const t0 = Date.now();
const mice = flood("mouse", map.mouseSpawns);
const cats = [...flood("cat", [map.catSpawn.pos]).values()];
const catGrid = new Map<number, Vec3[]>();
for (const c of cats) {
  const id = key(Math.floor(c.p[0]), Math.floor(c.p[2]));
  catGrid.set(id, [...(catGrid.get(id) ?? []), c.p]);
}
const catCoarse = new Map([...catGrid].map(([id, l]) => [id, l.filter((_, i) => i % 8 === 0)]));
const boxesNear = new Map<number, Box[]>();
const around = (x: number, z: number) => {
  const id = key(Math.floor(x), Math.floor(z));
  let l = boxesNear.get(id);
  if (!l) boxesNear.set(id, (l = map.boxes.filter((b) => b.max[0] > Math.floor(x) - 2.2 && b.min[0] < Math.floor(x) + 3.2 && b.max[2] > Math.floor(z) - 2.2 && b.min[2] < Math.floor(z) + 3.2)));
  return l;
};
const dead: Vec3[] = [];
/** Whether some cat place nets a mouse at `p`; every eighth place first, all of them if that finds none. */
function netted(p: Vec3, every: number): boolean {
  const cand: { c: Vec3; d: number }[] = [];
  for (let i = Math.floor(p[0]) - 2; i <= Math.floor(p[0]) + 2; i++)
    for (let k = Math.floor(p[2]) - 2; k <= Math.floor(p[2]) + 2; k++)
      for (const c of (every > 1 ? catCoarse : catGrid).get(key(i, k)) ?? []) {
        const d = Math.hypot(c[0] - p[0], c[2] - p[2]);
        if (d <= NET.reach + 0.1 && c[1] - p[1] > -1.0 - 0.3 && c[1] - p[1] < 0.6 + 1) cand.push({ c, d });
      }
  // The likeliest first: the closest, then the ones half a net away (they see further under things).
  cand.sort((a, b) => Math.abs(a.d - 0.9) - Math.abs(b.d - 0.9));
  const bs = around(p[0], p[2]);
  return cand.some(({ c }) => swingCatches(c, yawTo(c[0], c[2], p[0], p[2]), p, bs, false));
}
for (const { p } of mice.values()) if (!netted(p, 8) && !netted(p, 1)) dead.push(p);
const roomAt = (p: Vec3) => map.rooms.find((r) => p.every((v, i) => v >= r.min[i]! - 0.11 && v <= r.max[i]! + 0.11))?.id ?? "?";
// Group the dead cells into places.
const groups: { room: string; n: number; min: Vec3; max: Vec3 }[] = [];
const todo = new Set(dead);
while (todo.size) {
  const first = [...todo][0]!;
  todo.delete(first);
  const stack = [first];
  const g = { room: roomAt(first), n: 0, min: [...first] as Vec3, max: [...first] as Vec3 };
  while (stack.length) {
    const p = stack.pop()!;
    g.n++;
    for (let i = 0; i < 3; i++) (g.min[i] = Math.min(g.min[i]!, p[i]!)), (g.max[i] = Math.max(g.max[i]!, p[i]!));
    for (const q of todo) if (Math.abs(q[0] - p[0]) < 0.15 && Math.abs(q[2] - p[2]) < 0.15 && Math.abs(q[1] - p[1]) < 0.13) todo.delete(q), stack.push(q);
  }
  groups.push(g);
}
groups.sort((a, b) => b.n - a.n);
say(`mouse cells ${mice.size}, cat cells ${cats.length}, out of the net's reach ${dead.length} (${((100 * dead.length) / mice.size).toFixed(1)}%) in ${groups.length} places, ${Date.now() - t0} ms`);
for (const g of groups.slice(0, 40)) say(`  dead ${g.room} ${g.n} cells  x ${g.min[0].toFixed(1)}..${g.max[0].toFixed(1)}  z ${g.min[2].toFixed(1)}..${g.max[2].toFixed(1)}  y ${g.min[1].toFixed(2)}..${g.max[1].toFixed(2)}`);

// ---- How far each spot is seen ----------------------------------------------------------------------
const eyes = cats.filter((_, i) => i % 10 === 0);
const seen = map.hidingSpots.map((s, i) => {
  const t: Vec3 = [s.pos[0], s.pos[1] + 0.2, s.pos[2]];
  let n = 0;
  let far = 0;
  const inWay = map.boxes.filter((b) => b.max[1] > s.pos[1] - 3.4 && b.min[1] < s.pos[1] + 4.4);
  for (const { p } of eyes) {
    const d = Math.hypot(p[0] - t[0], p[2] - t[2]);
    if (d > 12 || Math.abs(p[1] - s.pos[1]) > 3.2) continue;
    if (lineOfSight([p[0], p[1] + 0.88, p[2]], t, inWay)) (n += 10 * STEP * STEP), (far = Math.max(far, d));
  }
  const reach = swingable(s.pos);
  return { id: s.id, area: Math.round(n * 10) / 10, far: Math.round(far * 10) / 10, reach, view: view[i] };
});
function swingable(p: Vec3): boolean {
  return cats.some(({ p: c }) => Math.hypot(c[0] - p[0], c[2] - p[2]) <= NET.reach && Math.abs(c[1] - p[1]) < 1.4 && swingCatches(c, yawTo(c[0], c[2], p[0], p[2]), p, around(p[0], p[2]), false));
}
for (const s of seen) say(`  ${s.id}: seen from ${s.area} m2, up to ${s.far} m${s.reach ? "" : "  ! NOT REACHABLE BY THE NET"}`);
const j = process.argv.indexOf("--json");
if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify({ size, exits: exitRows, cheese, tour: { length: tourLen, path: tour }, dead: { cells: dead.length, of: mice.size, groups }, seen }));
