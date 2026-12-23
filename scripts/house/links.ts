// Finds the walks between the house's waypoints with the shared movement and writes house-links.ts:
// node scripts/run-ts.mjs scripts/house/links.ts
import { writeFileSync } from "node:fs";
import { bodyBlocked } from "../../src/shared/physics";
import { dimsOf, speedOf, walkLink as walkAmong } from "../../src/shared/nav";
import type { Vec3 } from "../../src/shared/geom";
import { HOUSE_CHEESE, HOUSE_HOLES, HOUSE_LEAPS, HOUSE_SPOTS, HOUSE_WAYPOINTS, wholeHouse } from "../../src/shared/maps/house";
import type { BodyTag, WaypointLink } from "../../src/shared/maps/types";

const map = wholeHouse();
const MAX = 6.5;
/** The walk among the boxes near it only (a body cannot stray 2 m from the line): the same result, faster. */
const walkLink = (m: typeof map, t: BodyTag, a: Vec3, b: Vec3, jump: boolean) => {
  const near = m.boxes.filter((x) => [0, 2].every((i) => x.max[i]! > Math.min(a[i]!, b[i]!) - 2 && x.min[i]! < Math.max(a[i]!, b[i]!) + 2));
  return walkAmong({ bounds: m.bounds, boxes: near }, t, a, b, jump);
};
/** How far off its middle a body may leave a waypoint, m: a little less than where it counts as arrived. */
const OFF = 0.1;
/** The most a walk may take, as a part of what it would take with nothing in the way: a body that slides along a wall is slow, and easily caught. */
const SLOW = 1.35;
/** Whether a body gets from one to the other without scraping along something, also when it does not start right in the middle. */
const goes = (t: BodyTag, a: Vec3, b: Vec3): boolean => {
  const most = (Math.hypot(a[0] - b[0], a[2] - b[2]) / speedOf(t)) * SLOW + 0.1;
  const from: Vec3[] = [a, ...[[OFF, 0], [-OFF, 0], [0, OFF], [0, -OFF]].map(([x, z]): Vec3 => [a[0] + x!, a[1], a[2] + z!])];
  return from.every((p, i) => {
    if (i > 0 && bodyBlocked(map.boxes, p, dimsOf(t))) return true;
    const r = walkLink(map, t, p, b, false);
    return r.ok && r.seconds <= most;
  });
};
const tags: BodyTag[] = ["mouse", "carrier", "cat"];
const wp = new Map(HOUSE_WAYPOINTS.map((w) => [w.id, w]));
const problems: string[] = [];
const fit = new Map(HOUSE_WAYPOINTS.map((w) => [w.id, new Set(tags.filter((t) => !bodyBlocked(map.boxes, w.pos, dimsOf(t))))]));
for (const w of HOUSE_WAYPOINTS) if (!fit.get(w.id)!.has("mouse")) problems.push(`${w.id} does not fit a mouse`);

type Edge = { a: string; b: string; d: number; bodies: Set<BodyTag> };
const edges: Edge[] = [];
for (let i = 0; i < HOUSE_WAYPOINTS.length; i++)
  for (let j = i + 1; j < HOUSE_WAYPOINTS.length; j++) {
    const a = HOUSE_WAYPOINTS[i]!;
    const b = HOUSE_WAYPOINTS[j]!;
    const flat = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
    const dy = Math.abs(a.pos[1] - b.pos[1]);
    if (flat > MAX || dy > flat * 0.65 + 0.01) continue;
    const bodies = new Set(tags.filter((t) => fit.get(a.id)!.has(t) && fit.get(b.id)!.has(t) && goes(t, a.pos, b.pos) && goes(t, b.pos, a.pos)));
    if (bodies.size) edges.push({ a: a.id, b: b.id, d: Math.hypot(flat, dy), bodies });
  }
// Keep a walk only if no two shorter ones do nearly as well for the same bodies.
edges.sort((p, q) => q.d - p.d);
const kept = new Set(edges);
const alt = (e: Edge, tag: BodyTag): number => {
  const dist = new Map([[e.a, 0]]);
  const done = new Set<string>();
  for (;;) {
    let cur = "";
    let best = Infinity;
    for (const [id, d] of dist) if (!done.has(id) && d < best) (best = d), (cur = id);
    if (!cur || cur === e.b || best > e.d * 1.2) return cur === e.b ? best : Infinity;
    done.add(cur);
    for (const k of kept) {
      if (k === e || !k.bodies.has(tag)) continue;
      const n = k.a === cur ? k.b : k.b === cur ? k.a : null;
      if (n && best + k.d < (dist.get(n) ?? Infinity)) dist.set(n, best + k.d);
    }
  }
};
for (const e of edges) if ([...e.bodies].every((t) => alt(e, t) <= e.d * 1.12)) kept.delete(e);

const links: WaypointLink[] = [...kept].sort((p, q) => (p.a + p.b < q.a + q.b ? -1 : 1)).map((e) => ({ a: e.a, b: e.b, bodies: tags.filter((t) => e.bodies.has(t)) }));
for (const l of HOUSE_LEAPS) {
  const a = wp.get(l.a);
  const b = wp.get(l.b);
  if (!a || !b) {
    problems.push(`leap ${l.a}>${l.b}: unknown waypoint`);
    continue;
  }
  const bodies: BodyTag[] = (l.how === "jump" ? (["mouse"] as BodyTag[]) : (["mouse", "carrier"] as BodyTag[])).filter((t) => walkLink(map, t, a.pos, b.pos, l.how === "jump").ok);
  if (!bodies.includes("mouse")) {
    const r = walkLink(map, "mouse", a.pos, b.pos, l.how === "jump");
    problems.push(`${l.how} ${l.a}>${l.b} fails, ends at ${r.body.pos.map((v) => v.toFixed(2))}`);
  }
  if (bodies.length) links.push({ a: l.a, b: l.b, bodies, [l.how]: true });
}
for (const s of [...HOUSE_SPOTS, ...HOUSE_CHEESE, ...HOUSE_HOLES]) {
  const n = wp.get(s.near);
  if (!n) problems.push(`${s.id}: unknown near ${s.near}`);
  else if (Math.hypot(n.pos[0] - s.pos[0], n.pos[2] - s.pos[2]) > 1.5) problems.push(`${s.id}: ${s.near} is ${Math.hypot(n.pos[0] - s.pos[0], n.pos[2] - s.pos[2]).toFixed(2)} m away`);
  else {
    if (bodyBlocked(map.boxes, s.pos, dimsOf("mouse"))) problems.push(`${s.id} is inside something`);
    const there = walkLink(map, "mouse", n.pos, s.pos, false);
    if (!there.ok) problems.push(`${s.near} → ${s.id} fails, ends at ${there.body.pos.map((v) => v.toFixed(2))}`);
    if (!walkLink(map, "mouse", s.pos, n.pos, false).ok) problems.push(`${s.id} → ${s.near} (back) fails`);
  }
}
writeFileSync("src/shared/maps/house-links.ts", `// Generated by scripts/house/links.ts from the house's boxes and waypoints; do not edit.
import type { WaypointLink } from "./types";

export const HOUSE_LINKS: WaypointLink[] = ${JSON.stringify(links).replace(/\},\{/g, "},\n  {").replace("[{", "[\n  {").replace(/\}\]$/, "},\n]")};
`);
console.log(`boxes ${map.boxes.length}; waypoints ${map.waypoints.length}; walks ${kept.size} of ${edges.length}, all links ${links.length}`);
console.log(problems.join("\n") || "no problems");
