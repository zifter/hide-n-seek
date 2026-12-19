// LevelDef -> GameMap compiler (redesign-house-level D10, D12). Kitchen pilot subset: floor and
// ceiling slabs, walls with door gaps and lintels, mouse gaps, closed doors and gates, and the
// instance shapes the kitchen uses (block, table, raised, shelves, hang; steps and bush too).
// Pure and deterministic: the client, the server and the validator compile the same boxes.
import { CHEESE } from "../constants";
import type { Box, BoxTag, DoorInstance, GameMap, Spot, Vec3 } from "../map";
import { Broadphase } from "./broadphase";
import type { InstanceDef, LevelDef, OpeningDef, TierId, ZoneDef, ZoneTier } from "./types";

export const WALL_HALF = 0.1;
export const DOOR_HEIGHT = 2.1;
/** Mouse gaps are cut from the floor up to this height (a standing mouse is 0.36 m). */
export const MOUSE_GAP_HEIGHT = 0.45;
export const SLAB = 0.05;

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

function mk(tag: BoxTag, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box {
  return {
    tag,
    min: [r4(Math.min(x0, x1)), r4(Math.min(y0, y1)), r4(Math.min(z0, z1))],
    max: [r4(Math.max(x0, x1)), r4(Math.max(y0, y1)), r4(Math.max(z0, z1))],
  };
}

export function tierDef(def: LevelDef, tier: TierId) {
  const t = def.tiers.find((x) => x.id === tier);
  if (!t) throw new Error(`level ${def.id}: unknown tier ${tier}`);
  return t;
}

/** Zones open in the tier (their class is opened by the tier). */
export function openZones(def: LevelDef, tier: TierId): ZoneDef[] {
  const opens = new Set<ZoneTier>(tierDef(def, tier).opens);
  return def.zones.filter((z) => opens.has(z.tier));
}

/** Zone that contains the point (bounds are a union of boxes), or null. */
export function zoneAt(def: Pick<LevelDef, "zones">, p: Vec3): ZoneDef | null {
  for (const z of def.zones) {
    for (const b of z.bounds) {
      if (p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] - 0.01 && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2]) return z;
    }
  }
  return null;
}

/** Zones containing the point (the validator requires exactly one). */
export function zonesAt(def: Pick<LevelDef, "zones">, p: Vec3): ZoneDef[] {
  return def.zones.filter((z) => z.bounds.some((b) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] - 0.01 && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2]));
}

/** An opening is open when the zones on both sides are compiled and open (and a gate's class is open). */
function openingIsOpen(def: LevelDef, tier: TierId, o: OpeningDef, open: ZoneDef[]): boolean {
  if (o.kind === "window") return false;
  const opens = new Set<ZoneTier>(tierDef(def, tier).opens);
  if (o.gate && !opens.has(o.gate)) return false;
  if (o.wall === undefined || o.at === undefined || !o.span) return true;
  const mid = (o.span[0] + o.span[1]) / 2;
  const floor = def.floors.find((f) => f.id === o.floor);
  const y = (floor?.y ?? 0) + 0.1;
  const probe = (d: number): Vec3 => (o.wall === "x" ? [o.at! + d, y, mid] : [mid, y, o.at! + d]);
  const sides = [probe(-0.3), probe(0.3)].map((p) => open.find((z) => z.bounds.some((b) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2])));
  return !!sides[0] && !!sides[1] && sides[0] !== sides[1];
}

interface Interval {
  a: number;
  b: number;
}

function unionIntervals(list: Interval[]): Interval[] {
  const s = [...list].sort((p, q) => p.a - q.a);
  const out: Interval[] = [];
  for (const i of s) {
    const last = out[out.length - 1];
    if (last && i.a <= last.b + 1e-9) last.b = Math.max(last.b, i.b);
    else out.push({ ...i });
  }
  return out;
}

/** Instance colliders from its shape (y relative to the zone floor `fy`). */
export function instanceBoxes(inst: InstanceDef, fy: number, zoneRect?: [number, number, number, number]): Box[] {
  if (!inst.solid) return [];
  const [x0, z0, x1, z1] = inst.rect;
  const y0 = fy + inst.y[0];
  const y1 = fy + inst.y[1];
  const w = x1 - x0;
  const d = z1 - z0;
  const out: Box[] = [];
  const tag: BoxTag = "furniture";
  switch (inst.shape) {
    case "block":
    case "raised":
    case "hang":
    case "bush":
      out.push(mk(tag, x0, y0, z0, x1, y1, z1));
      break;
    case "table": {
      const small = Math.max(w, d) <= 0.6;
      const top = small ? 0.04 : 0.05;
      const leg = small ? 0.04 : 0.07;
      out.push(mk(tag, x0, y1 - top, z0, x1, y1, z1));
      for (const [lx, lz] of [
        [x0, z0],
        [x1 - leg, z0],
        [x0, z1 - leg],
        [x1 - leg, z1 - leg],
      ] as const) {
        out.push(mk(tag, lx, y0, lz, lx + leg, y1 - top, lz + leg));
      }
      break;
    }
    case "shelves": {
      const t = 0.03;
      // Back panel on the side nearest the zone wall; side panels across the depth.
      const along = w >= d ? "x" : "z";
      let back: "x0" | "x1" | "z0" | "z1";
      if (along === "z") back = zoneRect && Math.abs(zoneRect[2] - x1) < Math.abs(x0 - zoneRect[0]) ? "x1" : "x0";
      else back = zoneRect && Math.abs(zoneRect[3] - z1) < Math.abs(z0 - zoneRect[1]) ? "z1" : "z0";
      if (back === "x0") out.push(mk(tag, x0, y0, z0, x0 + t, y1, z1));
      if (back === "x1") out.push(mk(tag, x1 - t, y0, z0, x1, y1, z1));
      if (back === "z0") out.push(mk(tag, x0, y0, z0, x1, y1, z0 + t));
      if (back === "z1") out.push(mk(tag, x0, y0, z1 - t, x1, y1, z1));
      if (along === "z") {
        out.push(mk(tag, x0, y0, z0, x1, y1, z0 + t));
        out.push(mk(tag, x0, y0, z1 - t, x1, y1, z1));
      } else {
        out.push(mk(tag, x0, y0, z0, x0 + t, y1, z1));
        out.push(mk(tag, x1 - t, y0, z0, x1, y1, z1));
      }
      for (const lv of [...(inst.levels ?? []), inst.y[1]]) out.push(mk(tag, x0, fy + lv - t, z0, x1, fy + lv, z1));
      break;
    }
    case "steps": {
      const lv = inst.levels?.length ? inst.levels : [inst.y[1]];
      const n = lv.length;
      const dir = inst.ascend ?? "+x";
      for (let i = 0; i < n; i++) {
        const f0 = i / n;
        const top = fy + lv[i]!;
        if (dir === "+x") out.push(mk(tag, x0 + w * f0, y0, z0, x1, top, z1));
        if (dir === "-x") out.push(mk(tag, x0, y0, z0, x1 - w * f0, top, z1));
        if (dir === "+z") out.push(mk(tag, x0, y0, z0 + d * f0, x1, top, z1));
        if (dir === "-z") out.push(mk(tag, x0, y0, z0, x1, top, z1 - d * f0));
      }
      break;
    }
  }
  return out;
}

export interface CompileStats {
  boxes: number;
  ms: number;
}

/** Compiles the level for a tier. Boxes include the tier's closed gates and closed doors. */
export function compileLevel(def: LevelDef, tier: TierId): GameMap {
  const open = openZones(def, tier);
  const boxes: Box[] = [];
  const doors: DoorInstance[] = [];
  const floorY = (id: string) => def.floors.find((f) => f.id === id)?.y ?? 0;
  const ceiling = (id: string) => def.floors.find((f) => f.id === id)?.ceiling ?? 2.8;

  // Floor and ceiling slabs per open zone.
  for (const z of open) {
    const [x0, z0, x1, z1] = z.rect;
    const fy = floorY(z.floor);
    boxes.push(mk("floor", x0 - WALL_HALF, fy - SLAB, z0 - WALL_HALF, x1 + WALL_HALF, fy, z1 + WALL_HALF));
    boxes.push(mk("ceiling", x0 - WALL_HALF, fy + ceiling(z.floor), z0 - WALL_HALF, x1 + WALL_HALF, fy + ceiling(z.floor) + SLAB, z1 + WALL_HALF));
  }

  // Walls on every edge of every open zone rect, merged per line and floor.
  const lines = new Map<string, { axis: "x" | "z"; at: number; floor: string; spans: Interval[] }>();
  const addLine = (axis: "x" | "z", at: number, floor: string, a: number, b: number) => {
    const key = `${floor}|${axis}|${at}`;
    const l = lines.get(key) ?? lines.set(key, { axis, at, floor, spans: [] }).get(key)!;
    l.spans.push({ a: Math.min(a, b), b: Math.max(a, b) });
  };
  for (const z of open) {
    const [x0, z0, x1, z1] = z.rect;
    addLine("z", z0, z.floor, x0, x1);
    addLine("z", z1, z.floor, x0, x1);
    addLine("x", x0, z.floor, z0, z1);
    addLine("x", x1, z.floor, z0, z1);
  }
  for (const l of [...lines.values()].sort((p, q) => (p.floor + p.axis + p.at < q.floor + q.axis + q.at ? -1 : 1))) {
    const fy = floorY(l.floor);
    const top = fy + ceiling(l.floor);
    const spans = unionIntervals(l.spans);
    const ops = def.openings.filter((o) => o.floor === l.floor && o.wall === l.axis && o.at === l.at && o.span && o.kind !== "window");
    // Cut each span at the openings, as (from, to, bottom, top) pieces.
    for (const s of spans) {
      let cur = s.a;
      const here = ops.filter((o) => o.span![1] > s.a && o.span![0] < s.b).sort((p, q) => p.span![0] - q.span![0]);
      const wall = (a: number, b: number, y0: number, y1: number, tag: BoxTag = "wall") => {
        if (b - a <= 1e-6 || y1 - y0 <= 1e-6) return;
        boxes.push(l.axis === "z" ? mk(tag, a, y0, l.at - WALL_HALF, b, y1, l.at + WALL_HALF) : mk(tag, l.at - WALL_HALF, y0, a, l.at + WALL_HALF, y1, b));
      };
      for (const o of here) {
        const [a, b] = o.span!;
        wall(cur, a, fy, top);
        const isOpen = openingIsOpen(def, tier, o, open);
        const gapTop = o.kind === "mouseGap" ? MOUSE_GAP_HEIGHT : o.kind === "door" || o.kind === "gate" ? DOOR_HEIGHT : top - fy;
        if (isOpen) {
          wall(a, b, fy + gapTop, top);
        } else if (o.kind === "door" || o.kind === "gate") {
          // A closed door: the panel is the collider (thinner than the wall), lintel above.
          boxes.push(l.axis === "z" ? mk("door", a, fy, l.at - 0.03, b, fy + DOOR_HEIGHT, l.at + 0.03) : mk("door", l.at - 0.03, fy, a, l.at + 0.03, fy + DOOR_HEIGHT, b));
          wall(a, b, fy + DOOR_HEIGHT, top);
        } else {
          wall(a, b, fy, top);
        }
        if (o.kind === "door" || o.kind === "gate") {
          const hinge: Vec3 = l.axis === "z" ? [a, fy, l.at] : [l.at, fy, a];
          // Panel along local +x; closed across the gap, open folded against the wall.
          const closedYaw = l.axis === "z" ? 0 : -Math.PI / 2;
          doors.push({ id: o.id, hinge, width: r4(b - a), height: DOOR_HEIGHT, openYaw: closedYaw + Math.PI / 2, swingSign: 1, closed: !isOpen, closedYaw });
        }
        cur = b;
      }
      wall(cur, s.b, fy, top);
    }
  }

  // Instances in open zones.
  const zoneById = new Map(def.zones.map((z) => [z.id, z]));
  const openIds = new Set(open.map((z) => z.id));
  for (const inst of def.instances) {
    if (!openIds.has(inst.zone)) continue;
    const z = zoneById.get(inst.zone)!;
    boxes.push(...instanceBoxes(inst, floorY(z.floor), z.rect));
  }

  // Map bounds: the open zones, with the walls.
  let bmin: Vec3 = [Infinity, Infinity, Infinity];
  let bmax: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const z of open) {
    for (const b of z.bounds) {
      for (let i = 0; i < 3; i++) {
        bmin[i] = Math.min(bmin[i]!, b.min[i]!);
        bmax[i] = Math.max(bmax[i]!, b.max[i]!);
      }
    }
  }
  bmin = [bmin[0] - WALL_HALF, bmin[1] - 0.5, bmin[2] - WALL_HALF];
  bmax = [bmax[0] + WALL_HALF, bmax[1] + 1, bmax[2] + WALL_HALF];

  const spot = (s: LevelDef["spots"][number]): Spot => ({ id: s.id, area: s.zone, pos: [...s.pos] as Vec3 });
  const spots = def.spots.filter((s) => openIds.has(s.zone));
  const seeker = spots.find((s) => s.kind === "seekerSpawn");
  if (!seeker) throw new Error(`level ${def.id}: no seeker spawn in tier ${tier}`);
  return {
    version: def.version,
    bounds: { min: bmin, max: bmax },
    boxes,
    areas: open.flatMap((z) => z.bounds.map((b) => ({ name: z.id, min: [...b.min] as Vec3, max: [...b.max] as Vec3 }))),
    props: def.props.filter((p) => openIds.has(p.zone)).map((p) => ({ id: p.id, kind: p.kind, pos: [...p.pos] as Vec3, yaw: p.yaw, artId: p.artId, variant: p.variant })),
    doors,
    lamps: def.lamps.filter((l) => openIds.has(l.zone)).map((l) => ({ id: l.id, pos: [...l.pos] as Vec3 })),
    cheeseSpots: spots.filter((s) => s.kind === "cheese").map(spot),
    mouseHoles: spots.filter((s) => s.kind === "hole").map(spot),
    seekerSpawn: { pos: [...seeker.pos] as Vec3, yaw: seeker.yaw ?? 0 },
    hiderSpawns: spots.filter((s) => s.kind === "hiderSpawn").map((s) => [...s.pos] as Vec3),
    level: { id: def.id, tier },
    grid: new Broadphase(boxes),
  };
}

/** Compile with timing (pilot measurement, task 1.3). */
export function compileWithStats(def: LevelDef, tier: TierId, now: () => number = () => performance.now()): { map: GameMap; stats: CompileStats } {
  const t0 = now();
  const map = compileLevel(def, tier);
  return { map, stats: { boxes: map.boxes.length, ms: now() - t0 } };
}

/** Delivery radius around a hole, re-exported for level checks. */
export const HOLE_ZONE = CHEESE.holeZone;
