// `npm run assets:check-level` (rich-house-art D4, task 1.5): the art must agree with the collision.
// 1. Bounds: a solid item's art lies within 5 cm of the union of its colliders; nothing solid lacks
//    colliders; decor-only items stay below the mouse step height or on a wall.
// 2. Gaps: along every nav move (the physics trace of each allowed body, crouched for crouch
//    moves) the body capsule must not hit art triangles: art may not block a passage.
// 3. False gaps: rays at mouse height towards every furniture collider must hit art within 5 cm.
// 4. Sightlines: from five mouse samples at every hide spot to the seeker eye at every nav node
//    within 16 m, collision and art must agree (at most 2% mismatches per zone, 10% per spot);
//    segments through windows are skipped (glass blocks the net by design).
// 5. What is drawn: per quality, only the viewer's zone and its neighbours, each item's LOD for
//    the distance, and decor-only items within the clutter distance; cover is never culled.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { readFileSync } from "node:fs";
import { KITCHEN_DECOR } from "../../src/shared/art/decor";
import { backSide, fitMatrix, multiply, placeItem, rotationY, transformPoint, translation, type Mat4, type PartBounds } from "../../src/shared/art/placement";
import { BODY, MOVE, PROP_SIZE } from "../../src/shared/constants";
import { compileLevel, instanceBoxes, zoneAt } from "../../src/shared/level/compile";
import { KITCHEN_PILOT } from "../../src/shared/level/kitchen-pilot";
import type { InstanceDef, LevelDef, OpeningDef } from "../../src/shared/level/types";
import { runMove } from "../../src/shared/level/walk";
import { capsuleSamples, segmentBlocked } from "../../src/shared/los";
import type { Box, GameMap, Vec3 } from "../../src/shared/map";
import { QUALITY, type QualityLevel } from "../../src/client/art/quality";
import { archPanels } from "../../src/shared/art/arch";
import { primitivesOf, type Manifest } from "./build";
import { p } from "./lock";

export interface ArtItem {
  id: string;
  /** Level instance id (solid furniture and decor), prop id, door id or architecture. */
  kind: "solid" | "decor" | "prop" | "door" | "lamp" | "arch";
  zone: string;
  /** World triangles, 9 floats each. */
  tris: Float32Array;
  min: Vec3;
  max: Vec3;
  /** Lower LODs from a distance (metres), if any. */
  lods?: { from: number; tris: Float32Array }[];
  /** For solid items: their colliders. */
  colliders?: Box[];
}

export interface ArtScene {
  def: LevelDef;
  map: GameMap;
  items: ArtItem[];
  /** Soft decor placed by the art (defaults to the kitchen's). */
  decor?: InstanceDef[];
}

export interface LevelArtIssue {
  check: "bounds" | "gaps" | "falseGaps" | "sightlines" | "drawn";
  message: string;
}

export interface SightReport {
  segments: number;
  skippedWindow: number;
  mismatches: number;
  /** Segments that only disguise props occlude (props are decorative and do not block the net, by design). */
  propOccluded: number;
  perZone: Record<string, { segments: number; mismatches: number }>;
  worst: { spot: string; mismatches: number; segments: number; items: string[] }[];
}

const SIGHT_RANGE = 16;
const BOUNDS_TOL = 0.05;
const EYE = BODY.seeker.height * 0.9;

/** Distance from a point to a box (0 inside). */
function boxDistance(p: Vec3, b: Box): number {
  let d2 = 0;
  for (let k = 0; k < 3; k++) {
    const v = p[k]! < b.min[k]! ? b.min[k]! - p[k]! : p[k]! > b.max[k]! ? p[k]! - b.max[k]! : 0;
    d2 += v * v;
  }
  return Math.sqrt(d2);
}

/** The art vertex farthest from the union of the colliders, and its distance. */
export function farthestVertex(tris: Float32Array, boxes: Box[]): { p: Vec3; d: number } {
  let best: { p: Vec3; d: number } = { p: [0, 0, 0], d: 0 };
  for (let i = 0; i < tris.length; i += 3) {
    const p: Vec3 = [tris[i]!, tris[i + 1]!, tris[i + 2]!];
    let d = Infinity;
    for (const b of boxes) {
      d = Math.min(d, boxDistance(p, b));
      if (d === 0) break;
    }
    if (d > best.d) best = { p, d };
  }
  return best;
}

function aabb(tris: Float32Array): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k]!, tris[i + k]!);
    max[k] = Math.max(max[k]!, tris[i + k]!);
  }
  return { min, max };
}

export function boxTris(b: { min: Vec3; max: Vec3 }): Float32Array {
  const [x0, y0, z0] = b.min;
  const [x1, y1, z1] = b.max;
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const f = [[0, 1, 2, 0, 2, 3], [4, 6, 5, 4, 7, 6], [0, 4, 5, 0, 5, 1], [3, 2, 6, 3, 6, 7], [0, 3, 7, 0, 7, 4], [1, 5, 6, 1, 6, 2]].flat();
  return Float32Array.from(f.flatMap((i) => v[i]!));
}

export function item(id: string, kind: ArtItem["kind"], zone: string, tris: Float32Array, extra: Partial<ArtItem> = {}): ArtItem {
  return { id, kind, zone, tris, ...aabb(tris), ...extra };
}

/** Möller-Trumbore: hit distance along the unit direction, or null. */
function rayTri(o: Vec3, d: Vec3, t: Float32Array, i: number, maxT: number): number | null {
  const ax = t[i]!, ay = t[i + 1]!, az = t[i + 2]!;
  const e1x = t[i + 3]! - ax, e1y = t[i + 4]! - ay, e1z = t[i + 5]! - az;
  const e2x = t[i + 6]! - ax, e2y = t[i + 7]! - ay, e2z = t[i + 8]! - az;
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return null;
  const inv = 1 / det;
  const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az;
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return null;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
  if (v < 0 || u + v > 1) return null;
  const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return tt > 1e-6 && tt < maxT ? tt : null;
}

function rayAabb(o: Vec3, d: Vec3, min: Vec3, max: Vec3, maxT: number): boolean {
  let t0 = 0;
  let t1 = maxT;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]!) < 1e-12) {
      if (o[k]! < min[k]! - 1e-6 || o[k]! > max[k]! + 1e-6) return false;
      continue;
    }
    let a = (min[k]! - o[k]!) / d[k]!;
    let b = (max[k]! - o[k]!) / d[k]!;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t1 < t0) return false;
  }
  return true;
}

/** First art hit along a segment among the given items; returns the item id or null. */
function artBlocks(a: Vec3, b: Vec3, items: { item: ArtItem; tris: Float32Array }[]): string | null {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  if (len < 1e-9) return null;
  const u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
  for (const { item: it, tris } of items) {
    if (!rayAabb(a, u, it.min, it.max, len)) continue;
    for (let i = 0; i < tris.length; i += 9) if (rayTri(a, u, tris, i, len - 1e-4) !== null) return it.id;
  }
  return null;
}

/** Squared distance from a point to a triangle. */
function pointTri2(p: Vec3, t: Float32Array, i: number): number {
  // Ericson, Real-Time Collision Detection 5.1.5.
  const a: Vec3 = [t[i]!, t[i + 1]!, t[i + 2]!], b: Vec3 = [t[i + 3]!, t[i + 4]!, t[i + 5]!], c: Vec3 = [t[i + 6]!, t[i + 7]!, t[i + 8]!];
  const sub = (x: Vec3, y: Vec3): Vec3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  const dot = (x: Vec3, y: Vec3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  const near = (q: Vec3) => dot(sub(p, q), sub(p, q));
  const lerp = (x: Vec3, y: Vec3, s: number): Vec3 => [x[0] + (y[0] - x[0]) * s, x[1] + (y[1] - x[1]) * s, x[2] + (y[2] - x[2]) * s];
  if (d1 <= 0 && d2 <= 0) return near(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return near(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return near(lerp(a, b, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return near(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return near(lerp(a, c, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return near(lerp(b, c, (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return near([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

const inWindow = (a: Vec3, b: Vec3, windows: OpeningDef[]): boolean =>
  windows.some((w) => {
    if (w.at === undefined || !w.span) return false;
    const axis = w.wall === "x" ? 0 : 2;
    const along = w.wall === "x" ? 2 : 0;
    const da = a[axis]! - w.at;
    const db = b[axis]! - w.at;
    if (da * db > 0 || da === db) return false;
    const s = da / (da - db);
    const y = a[1] + (b[1] - a[1]) * s;
    const u = a[along]! + (b[along]! - a[along]!) * s;
    return u >= w.span[0] && u <= w.span[1] && y >= (w.sill ?? 0) && y <= (w.top ?? 3);
  });

/** Items drawn for a viewer in `zone` at `eye` at a quality (zone culling, LOD, clutter distance). */
export function drawnItems(scene: ArtScene, zone: string | null, eye: Vec3, q: QualityLevel): { item: ArtItem; tris: Float32Array }[] {
  const z = scene.def.zones.find((x) => x.id === zone);
  const visibleZones = new Set(z ? [z.id, ...z.neighbours] : scene.def.zones.map((x) => x.id));
  const out: { item: ArtItem; tris: Float32Array }[] = [];
  for (const it of scene.items) {
    if (!visibleZones.has(it.zone)) continue;
    const cx = (it.min[0] + it.max[0]) / 2;
    const cz = (it.min[2] + it.max[2]) / 2;
    const d = Math.hypot(cx - eye[0], cz - eye[2]);
    if (it.kind === "decor" && d > QUALITY[q].clutterDistance) continue;
    const lod = (it.lods ?? []).filter((l) => d >= l.from).sort((a, b) => b.from - a.from)[0];
    out.push({ item: it, tris: lod ? lod.tris : it.tris });
  }
  return out;
}

export function checkLevelArt(scene: ArtScene, qualities: QualityLevel[] = ["low", "medium", "high"]): { issues: LevelArtIssue[]; sight: Record<string, SightReport> } {
  const issues: LevelArtIssue[] = [];
  const { def, map } = scene;
  const byId = new Map(scene.items.map((i) => [i.id, i]));
  const coverIds = new Set(def.spots.flatMap((s) => s.cover ?? []));
  const zoneRect = new Map(def.zones.map((z) => [z.id, z.rect]));

  // 1. Bounds.
  for (const inst of [...def.instances, ...(scene.decor ?? KITCHEN_DECOR).filter((d) => def.zones.some((z) => z.id === d.zone))]) {
    const art = byId.get(inst.id);
    if (!art) continue;
    if (inst.solid) {
      const boxes = art.colliders ?? [];
      if (!boxes.length) {
        issues.push({ check: "bounds", message: `${inst.id}: solid art without colliders` });
        continue;
      }
      const cmin: Vec3 = [Math.min(...boxes.map((b) => b.min[0])), Math.min(...boxes.map((b) => b.min[1])), Math.min(...boxes.map((b) => b.min[2]))];
      const cmax: Vec3 = [Math.max(...boxes.map((b) => b.max[0])), Math.max(...boxes.map((b) => b.max[1])), Math.max(...boxes.map((b) => b.max[2]))];
      const out = [0, 1, 2].filter((k) => art.min[k]! < cmin[k]! - BOUNDS_TOL || art.max[k]! > cmax[k]! + BOUNDS_TOL);
      if (out.length) issues.push({ check: "bounds", message: `${inst.id}: art bounds exceed the colliders by more than 5 cm on ${out.map((k) => "xyz"[k]).join(", ")}` });
      else {
        // Every art vertex within 5 cm of the actual union of colliders, not just their enclosing
        // box (art between the shelves of a bookcase or under a table top looks solid there).
        const far = farthestVertex(art.tris, boxes);
        if (far.d > BOUNDS_TOL) issues.push({ check: "bounds", message: `${inst.id}: art vertex [${far.p.map((v) => v.toFixed(3)).join(", ")}] is ${(far.d * 100).toFixed(0)} cm from the nearest collider (more than 5 cm)` });
      }
    } else {
      const rect = zoneRect.get(inst.zone);
      const back = rect ? backSide(inst.rect, rect) : null;
      const onWall = !!rect && [inst.rect[0] - rect[0], rect[2] - inst.rect[2], inst.rect[1] - rect[1], rect[3] - inst.rect[3]].some((d) => d <= 0.15);
      if (art.max[1] - art.min[1] > MOVE.stepUp && !(onWall && back)) issues.push({ check: "bounds", message: `${inst.id}: decor-only art is taller than the step height and not on a wall` });
      if (coverIds.has(inst.id)) {
        for (const q of qualities) issues.push({ check: "drawn", message: `${inst.id}: cover item is decor-only and is culled beyond ${QUALITY[q].clutterDistance} m at ${q}` });
      }
    }
  }

  // 2. Gaps: physics traces of every nav move.
  const nodes = new Map(def.nav.nodes.map((n) => [n.id, n]));
  const solidArt = scene.items.filter((i) => i.kind !== "arch");
  for (const m of def.nav.moves) {
    const a = nodes.get(m.from);
    const b = nodes.get(m.to);
    if (!a || !b) continue;
    for (const body of m.bodies) {
      const dims = body === "mouse" ? BODY.hider : BODY.seeker;
      const run = runMove(map, body, a.pos, b.pos, { move: m.move });
      if (!run.ok) continue;
      const h = m.move === "crouch" ? dims.crouchHeight : dims.height;
      const r = dims.radius - 0.01;
      let hit: string | null = null;
      for (const pos of run.trace) {
        const feet = pos[1];
        const centres: Vec3[] = [];
        for (let y = feet + r; y <= feet + h - r + 1e-6; y += r * 0.75) centres.push([pos[0], y, pos[2]]);
        centres.push([pos[0], feet + h - r, pos[2]]);
        for (const it of solidArt) {
          if (it.max[0] < pos[0] - r || it.min[0] > pos[0] + r || it.max[2] < pos[2] - r || it.min[2] > pos[2] + r || it.max[1] < feet + 0.05 || it.min[1] > feet + h) continue;
          for (let i = 0; i < it.tris.length && !hit; i += 9) {
            // Ground clutter below 5 cm above the feet is walked over.
            if (Math.max(it.tris[i + 1]!, it.tris[i + 4]!, it.tris[i + 7]!) < feet + 0.05) continue;
            for (const c of centres) if (pointTri2(c, it.tris, i) < r * r) {
              hit = it.id;
              break;
            }
          }
          if (hit) break;
        }
        if (hit) break;
      }
      if (hit) issues.push({ check: "gaps", message: `${m.move} ${m.from} -> ${m.to} (${body}): art of ${hit} blocks a passage the collision allows` });
    }
  }

  // 3. False gaps: rays at mouse height towards each furniture collider must hit its art within 5 cm.
  const furniture = scene.items.filter((i) => i.kind === "solid" && i.colliders);
  for (const it of furniture) {
    for (const c of it.colliders!) {
      const y = Math.min(c.max[1] - 0.01, Math.max(c.min[1] + 0.01, c.min[1] + 0.15));
      const at = (f: number, a: number, b: number) => a + (b - a) * f;
      const probes: [Vec3, Vec3, string][] = [];
      for (const f of [0.3, 0.7]) {
        probes.push([[c.min[0] - 0.1, y, at(f, c.min[2], c.max[2])], [1, 0, 0], "-x"]);
        probes.push([[c.max[0] + 0.1, y, at(f, c.min[2], c.max[2])], [-1, 0, 0], "+x"]);
        probes.push([[at(f, c.min[0], c.max[0]), y, c.min[2] - 0.1], [0, 0, 1], "-z"]);
        probes.push([[at(f, c.min[0], c.max[0]), y, c.max[2] + 0.1], [0, 0, -1], "+z"]);
      }
      let misses = 0;
      const sides = new Set<string>();
      for (const [o, d, side] of probes) {
        // Faces against a wall or another collider are not visible: skip probes starting inside one.
        if (map.boxes.some((b) => b !== c && o[0] > b.min[0] - 1e-6 && o[0] < b.max[0] + 1e-6 && o[1] > b.min[1] && o[1] < b.max[1] && o[2] > b.min[2] - 1e-6 && o[2] < b.max[2] + 1e-6)) continue;
        let hitT = Infinity;
        for (let i = 0; i < it.tris.length; i += 9) {
          const tt = rayTri(o, d, it.tris, i, 0.2);
          if (tt !== null) hitT = Math.min(hitT, tt);
        }
        if (hitT > 0.15 + 1e-6) {
          misses++;
          sides.add(`${side}@y${y.toFixed(2)}`);
        }
      }
      if (misses) issues.push({ check: "falseGaps", message: `${it.id}: collider [${c.min.map((v) => v.toFixed(2))}]..[${c.max.map((v) => v.toFixed(2))}] shows no art within 5 cm at mouse height on ${[...sides].join(", ")} (a false opening)` });
    }
  }

  // 4-5. Sightlines per quality.
  const windows = def.openings.filter((o) => o.kind === "window");
  const sight: Record<string, SightReport> = {};
  const hides = def.spots.filter((s) => s.kind === "hide");
  for (const q of qualities) {
    const rep: SightReport = { segments: 0, skippedWindow: 0, mismatches: 0, propOccluded: 0, perZone: {}, worst: [] };
    for (const s of hides) {
      let seg = 0;
      let mis = 0;
      const involved = new Set<string>();
      for (const n of def.nav.nodes) {
        const eye: Vec3 = [n.pos[0], n.pos[1] + EYE, n.pos[2]];
        if (Math.hypot(eye[0] - s.pos[0], eye[2] - s.pos[2]) > SIGHT_RANGE) continue;
        const viewerZone = zoneAt(def, n.pos)?.id ?? null;
        const drawn = drawnItems(scene, viewerZone, eye, q);
        const drawnZones = new Set(drawn.map((d) => d.item.zone));
        for (const sample of capsuleSamples(s.pos, BODY.hider.radius, BODY.hider.crouchHeight, eye)) {
          if (inWindow(eye, sample, windows)) {
            rep.skippedWindow++;
            continue;
          }
          seg++;
          const server = !segmentBlocked(eye, sample, map.grid ?? map.boxes);
          if (server && !drawnZones.has(s.zone) && viewerZone !== s.zone) {
            issues.push({ check: "drawn", message: `${q}: hide spot ${s.id} is in line of sight from ${n.id} (zone ${viewerZone}) but its zone ${s.zone} is not drawn there` });
            continue;
          }
          // Disguise props are decorative and transparent to the net (game-map): not cover.
          const blocker = artBlocks(eye, sample, drawn.filter((d) => d.item.kind !== "prop"));
          if (server && blocker === null && artBlocks(eye, sample, drawn.filter((d) => d.item.kind === "prop")) !== null) rep.propOccluded++;
          const art = blocker === null;
          if (server !== art) {
            mis++;
            if (blocker) involved.add(blocker);
          }
        }
      }
      rep.segments += seg;
      rep.mismatches += mis;
      const pz = (rep.perZone[s.zone] ??= { segments: 0, mismatches: 0 });
      pz.segments += seg;
      pz.mismatches += mis;
      rep.worst.push({ spot: s.id, mismatches: mis, segments: seg, items: [...involved] });
      if (seg && mis / seg > 0.1) issues.push({ check: "sightlines", message: `${q}: hide spot ${s.id}: ${mis} of ${seg} sightlines disagree between collision and art (max 10%); items: ${[...involved].join(", ") || "-"}` });
    }
    for (const [z, v] of Object.entries(rep.perZone)) if (v.segments && v.mismatches / v.segments > 0.02) issues.push({ check: "sightlines", message: `${q}: zone ${z}: ${v.mismatches} of ${v.segments} sightlines disagree (max 2%)` });
    rep.worst.sort((a, b) => b.mismatches - a.mismatches);
    sight[q] = rep;
  }
  // LODs may not change any sightline result compared with the full model.
  for (const it of scene.items.filter((i) => i.lods?.length)) {
    for (const s of hides) {
      for (const n of def.nav.nodes) {
        const eye: Vec3 = [n.pos[0], n.pos[1] + EYE, n.pos[2]];
        const d = Math.hypot((it.min[0] + it.max[0]) / 2 - eye[0], (it.min[2] + it.max[2]) / 2 - eye[2]);
        const lod = it.lods!.filter((l) => d >= l.from).sort((a, b) => b.from - a.from)[0];
        if (!lod) continue;
        for (const sample of capsuleSamples(s.pos, BODY.hider.radius, BODY.hider.crouchHeight, eye)) {
          const full = artBlocks(eye, sample, [{ item: it, tris: it.tris }]) !== null;
          const low = artBlocks(eye, sample, [{ item: it, tris: lod.tris }]) !== null;
          if (full !== low) {
            issues.push({ check: "drawn", message: `${it.id}: the LOD from ${lod.from} m ${full ? "opens" : "closes"} a sightline from ${n.id} to ${s.id}` });
            break;
          }
        }
      }
    }
  }
  return { issues: dedupe(issues), sight };
}

function dedupe(issues: LevelArtIssue[]): LevelArtIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = i.check + i.message;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The shipped kitchen: placed art from the built GLB and the manifest. */
export async function kitchenArtScene(): Promise<ArtScene> {
  return levelArtScene(KITCHEN_PILOT, KITCHEN_DECOR);
}

/** The art of a level as the client would place it: every instance, soft decor item and prop. */
export async function levelArtScene(def: LevelDef, decor: InstanceDef[]): Promise<ArtScene> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const manifest = JSON.parse(readFileSync(p("public/assets/manifest.json"), "utf8")) as Manifest;
  const doc = await io.read(p(`public/assets/${manifest.glb.file}`));
  const parts = new Map(doc.getRoot().listScenes()[0]!.listChildren().map((n) => [n.getName(), n]));
  const map = compileLevel(def, "S");
  const bounds = (part: string): PartBounds => manifest.parts[part]!.bounds;
  const partTris = (part: string, m: Mat4): number[] => {
    const out: number[] = [];
    for (const { prim, matrix } of primitivesOf(parts.get(part)!)) {
      const mm = multiply(m, matrix);
      const pos = prim.getAttribute("POSITION")!;
      const idx = prim.getIndices();
      const v: number[] = [];
      const n = idx ? idx.getCount() : pos.getCount();
      for (let k = 0; k < n; k++) {
        pos.getElement(idx ? idx.getScalar(k) : k, v);
        out.push(...transformPoint(mm, v as Vec3));
      }
    }
    return out;
  };
  const items: ArtItem[] = [];
  const zone = def.zones[0]!;
  const zoneOf = (id: string) => def.zones.find((z) => z.id === id) ?? zone;
  const placeInst = (inst: InstanceDef, kind: ArtItem["kind"]) => {
    const it = manifest.items[inst.artId];
    if (!it) return;
    const z = zoneOf(inst.zone);
    const fy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    const box = { min: [inst.rect[0], fy + inst.y[0], inst.rect[1]] as Vec3, max: [inst.rect[2], fy + inst.y[1], inst.rect[3]] as Vec3 };
    const tris = placeItem(it, inst.variant, box, backSide(inst.rect, z.rect), bounds).flatMap((pp) => partTris(pp.part, pp.matrix));
    items.push(item(inst.id, kind, inst.zone, Float32Array.from(tris), kind === "solid" ? { colliders: instanceBoxes(inst, fy, z.rect) } : {}));
  };
  for (const inst of def.instances) placeInst(inst, inst.solid ? "solid" : "decor");
  for (const inst of decor.filter((d) => def.zones.some((z) => z.id === d.zone))) placeInst(inst, "decor");
  for (const pr of map.props) {
    const it = manifest.items[`prop/${pr.kind}`];
    if (!it) continue;
    const [sx, sy, sz] = PROP_SIZE[pr.kind];
    const placed = placeItem(it, pr.variant ?? "a", { min: [-sx / 2, 0, -sz / 2], max: [sx / 2, sy, sz / 2] }, null, bounds);
    const toWorld: Mat4 = multiply([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, pr.pos[0], pr.pos[1], pr.pos[2], 1], [Math.cos(pr.yaw), 0, -Math.sin(pr.yaw), 0, 0, 1, 0, 0, Math.sin(pr.yaw), 0, Math.cos(pr.yaw), 0, 0, 0, 0, 1]);
    items.push(item(pr.id, "prop", pr.id.startsWith("kitchen") ? "kitchen" : zone.id, Float32Array.from(placed.flatMap((pp) => partTris(pp.part, multiply(toWorld, pp.matrix))))));
  }
  // Doors as the client draws them (open against the wall, or shut across the doorway when the
  // door is closed: a gate or a door to a zone outside the compiled level).
  const doorItem = manifest.items["door"];
  if (doorItem) {
    for (const d of map.doors) {
      const yaw = d.closed ? (d.closedYaw ?? 0) : d.openYaw;
      const toWorld = multiply(translation(d.hinge[0], d.hinge[1], d.hinge[2]), rotationY(yaw));
      const tris = placeItem(doorItem, "a", { min: [0, 0, -0.05], max: [d.width, d.height, 0.05] }, null, bounds).flatMap((pp) => partTris(pp.part, multiply(toWorld, pp.matrix)));
      const z = def.zones.find((zz) => d.hinge[0] >= zz.rect[0] - 0.2 && d.hinge[0] <= zz.rect[2] + 0.2 && d.hinge[2] >= zz.rect[1] - 0.2 && d.hinge[2] <= zz.rect[3] + 0.2) ?? zone;
      items.push(item(d.id, "door", z.id, Float32Array.from(tris)));
    }
  }
  // Architecture: the inner wall faces the client draws (with holes for doors and windows), so
  // walls between zones block art sightlines as their colliders block the server's.
  for (const panel of archPanels(def, map)) {
    if (panel.kind !== "wall") continue;
    const tris: number[] = [];
    for (const i of panel.indices) tris.push(...panel.positions[i]!);
    items.push(item(panel.id, "arch", panel.id.split(":")[0]!, Float32Array.from(tris)));
  }
  void fitMatrix;
  return { def, map, items, decor };
}

async function main(): Promise<void> {
  const t0 = performance.now();
  const scene = await kitchenArtScene();
  const r = checkLevelArt(scene);
  console.log(`assets:check-level on ${scene.def.id}: ${scene.items.length} art items, ${(performance.now() - t0).toFixed(0)} ms`);
  for (const [q, s] of Object.entries(r.sight)) {
    console.log(`${q}: ${s.segments} sightline segments (${s.skippedWindow} through windows skipped), ${s.mismatches} mismatches (${((s.mismatches / Math.max(1, s.segments)) * 100).toFixed(1)}%), ${s.propOccluded} occluded only by disguise props`);
    for (const w of s.worst.slice(0, 3)) console.log(`  ${w.spot}: ${w.mismatches}/${w.segments}${w.items.length ? ` (${w.items.join(", ")})` : ""}`);
  }
  for (const i of r.issues) console.log(`ERROR [${i.check}] ${i.message}`);
  if (r.issues.length) process.exit(1);
  console.log("assets:check-level: art agrees with the collision");
}

if (process.argv[1]?.endsWith("check-level.ts")) void main();
