// LevelDef -> GameMap compiler (redesign-house-level D10, D12, D17): floor and ceiling slabs with
// holes over open stairs, floor slots and chutes; walls with door gaps and lintels; mouse gaps;
// closed doors and gates (on zone walls or off them) solid at the full wall thickness; stairs as
// steps, or boxed in behind a closed gate; the attic roof as stepped bands; and the instance shapes.
// Pure and deterministic: the client, the server and the validator compile the same boxes.
import { CHEESE } from "../constants";
import type { Box, BoxTag, DoorInstance, GameMap, Spot, Vec3 } from "../map";
import { Broadphase } from "./broadphase";
import type { InstanceDef, LevelDef, OpeningDef, Rect, StairDef, TierId, ZoneDef, ZoneTier } from "./types";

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
    case "bush": {
      const b = mk(tag, x0, y0, z0, x1, y1, z1);
      if (inst.surface && inst.shape === "block") b.vel = [inst.surface[0], inst.surface[1]];
      out.push(b);
      break;
    }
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

/** Pieces of `r` outside `h` (axis-aligned rectangles, world [x0, z0, x1, z1]). */
export function subtractRect(r: Rect, h: Rect): Rect[] {
  const [x0, z0, x1, z1] = r;
  const [hx0, hz0, hx1, hz1] = h;
  if (hx1 <= x0 || hx0 >= x1 || hz1 <= z0 || hz0 >= z1) return [r];
  const out: Rect[] = [];
  if (hx0 > x0) out.push([x0, z0, hx0, z1]);
  if (hx1 < x1) out.push([hx1, z0, x1, z1]);
  const mx0 = Math.max(x0, hx0);
  const mx1 = Math.min(x1, hx1);
  if (hz0 > z0) out.push([mx0, z0, mx1, hz0]);
  if (hz1 < z1) out.push([mx0, hz1, mx1, z1]);
  return out;
}

const subtractAll = (r: Rect, holes: Rect[]): Rect[] => holes.reduce<Rect[]>((acc, h) => acc.flatMap((x) => subtractRect(x, h)), [r]);

/** The ends of a stair: the foot (at `from`) and the top (at `to`), as points just inside the rect. */
export function stairEnds(st: StairDef): { foot: [number, number]; top: [number, number] } {
  const [x0, z0, x1, z1] = st.rect;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const e = 0.05;
  switch (st.up) {
    case "N":
      return { foot: [cx, z1 - e], top: [cx, z0 + e] };
    case "S":
      return { foot: [cx, z0 + e], top: [cx, z1 - e] };
    case "E":
      return { foot: [x0 + e, cz], top: [x1 - e, cz] };
    case "W":
      return { foot: [x1 - e, cz], top: [x0 + e, cz] };
  }
}

/** Step boxes of an open stair: step k (1..n) rises (to - from) * k / n, nearest the top for the highest. */
export function stairBoxes(st: StairDef): Box[] {
  const [x0, z0, x1, z1] = st.rect;
  const n = st.steps;
  const rise = (st.to - st.from) / n;
  const out: Box[] = [];
  for (let k = 1; k <= n; k++) {
    const top = st.from + rise * k;
    // Band of step k along the up axis, counted from the foot.
    const f0 = (k - 1) / n;
    const f1 = k / n;
    if (st.up === "N") out.push(mk("stairs", x0, st.from, z1 - (z1 - z0) * f1, x1, top, z1 - (z1 - z0) * f0));
    if (st.up === "S") out.push(mk("stairs", x0, st.from, z0 + (z1 - z0) * f0, x1, top, z0 + (z1 - z0) * f1));
    if (st.up === "E") out.push(mk("stairs", x0 + (x1 - x0) * f0, st.from, z0, x0 + (x1 - x0) * f1, top, z1));
    if (st.up === "W") out.push(mk("stairs", x1 - (x1 - x0) * f1, st.from, z0, x1 - (x1 - x0) * f0, top, z1));
  }
  return out;
}

/**
 * How a stair compiles in a tier: "open" when the zones at both ends are open (steps, and holes in
 * the slabs between the floors), "boxed" when only its foot is open (a solid block up to that
 * floor's ceiling, behind its closed gate), "none" otherwise.
 */
export function stairState(def: LevelDef, st: StairDef, openIds: Set<string>): { state: "open" | "boxed" | "none"; bottom: ZoneDef | null; top: ZoneDef | null } {
  const { foot, top } = stairEnds(st);
  const bottom = zoneAt(def, [foot[0], st.from + 0.1, foot[1]]);
  // Just above the top step; a stair that ends within its own floor (the crate stair, up to the
  // ceiling slab under the pantry slot) belongs to the zone just below its top.
  const footFloor = bottom ? def.floors.find((f) => f.id === bottom.floor) : undefined;
  const within = !!footFloor && st.to <= footFloor.y + footFloor.ceiling + SLAB + 1e-6;
  const upper = zoneAt(def, [top[0], st.to + 0.02, top[1]]) ?? (within ? zoneAt(def, [top[0], st.to - 0.1, top[1]]) : null);
  const bOpen = !!bottom && openIds.has(bottom.id);
  const tOpen = !!upper && openIds.has(upper.id);
  return { state: bOpen && tOpen ? "open" : bOpen ? "boxed" : "none", bottom, top: upper };
}

/** Stepped roof bands (0.1 m across z) over a floor with a roof, from the roof surface up. */
export function roofBoxes(def: LevelDef, floorId: string, rect: Rect): Box[] {
  const f = def.floors.find((x) => x.id === floorId);
  if (!f?.roof) return [];
  const { ridgeZ, ridgeH, eaveH, eaveZ } = f.roof;
  const out: Box[] = [];
  const height = (zz: number) => {
    const half = zz < ridgeZ ? ridgeZ - eaveZ[0] : eaveZ[1] - ridgeZ;
    return eaveH + (ridgeH - eaveH) * Math.max(0, 1 - Math.abs(zz - ridgeZ) / half);
  };
  const za = Math.max(eaveZ[0], rect[1] - WALL_HALF);
  const zb = Math.min(eaveZ[1], rect[3] + WALL_HALF);
  for (let z = za; z < zb - 1e-9; z += 0.1) {
    const z1 = Math.min(z + 0.1, zb);
    // The band's lower edge is the lowest roof point across it (no mouse fits under a band edge).
    const low = Math.min(height(z), height(z1));
    out.push(mk("ceiling", rect[0] - WALL_HALF, f.y + low, z, rect[2] + WALL_HALF, f.y + ridgeH + SLAB, z1));
  }
  return out;
}

export interface CompileStats {
  boxes: number;
  ms: number;
}

/**
 * Holes between floors for a tier: open stairs whose top is a floor, and floor slots and chutes
 * between two open zones. A hole cuts the floor slabs of the upper floor and the ceiling slabs
 * below. Shared by the compiler and the renderer's architecture panels, so what you see has the
 * same holes as what you walk on (default-grandma-house review).
 */
export function slabHoles(def: LevelDef, tier: TierId): { floorHoles: Map<string, Rect[]>; ceilingHoles: Map<string, Rect[]>; stairPlans: ({ st: StairDef } & ReturnType<typeof stairState>)[] } {
  const open = openZones(def, tier);
  const openIds = new Set(open.map((z) => z.id));
  const floorHoles = new Map<string, Rect[]>();
  const ceilingHoles = new Map<string, Rect[]>();
  const hole = (m: Map<string, Rect[]>, floor: string, r: Rect) => (m.get(floor) ?? m.set(floor, []).get(floor)!).push(r);
  const floorAt = (y: number) => def.floors.find((f) => Math.abs(f.y - y) < 1e-6);
  const stairPlans = def.stairs.map((st) => ({ st, ...stairState(def, st, openIds) }));
  for (const p of stairPlans) {
    if (p.state !== "open") continue;
    const upper = floorAt(p.st.to);
    const lower = floorAt(p.st.from);
    if (upper && lower && upper.id !== lower.id) {
      hole(floorHoles, upper.id, p.st.rect);
      hole(ceilingHoles, lower.id, p.st.rect);
    }
  }
  for (const o of def.openings) {
    if ((o.kind !== "floorSlot" && o.kind !== "chute") || !o.rect) continue;
    const fl = def.floors.find((f) => f.id === o.floor);
    if (!fl) continue;
    const below = [...def.floors].filter((f) => f.y < fl.y - 1e-6).sort((p, q) => q.y - p.y)[0];
    const cx = (o.rect[0] + o.rect[2]) / 2;
    const cz = (o.rect[1] + o.rect[3]) / 2;
    const zu = zoneAt(def, [cx, fl.y + 0.1, cz]);
    const zl = below ? zoneAt(def, [cx, below.y + 0.1, cz]) : null;
    if (zu && zl && openIds.has(zu.id) && openIds.has(zl.id)) {
      hole(floorHoles, fl.id, o.rect);
      hole(ceilingHoles, below!.id, o.rect);
    }
  }

  return { floorHoles, ceilingHoles, stairPlans };
}

/** Compiles the level for a tier. Boxes include the tier's closed gates and closed doors. */
export function compileLevel(def: LevelDef, tier: TierId): GameMap {
  const open = openZones(def, tier);
  const boxes: Box[] = [];
  const doors: DoorInstance[] = [];
  const floorY = (id: string) => def.floors.find((f) => f.id === id)?.y ?? 0;
  const ceiling = (id: string) => def.floors.find((f) => f.id === id)?.ceiling ?? 2.8;

  const openIds = new Set(open.map((z) => z.id));
  const { floorHoles, ceilingHoles, stairPlans } = slabHoles(def, tier);

  // Floor and ceiling slabs per open zone (a roof floor gets stepped roof bands instead).
  for (const z of open) {
    const [x0, z0, x1, z1] = z.rect;
    const fy = floorY(z.floor);
    const slab: Rect = [x0 - WALL_HALF, z0 - WALL_HALF, x1 + WALL_HALF, z1 + WALL_HALF];
    for (const r of subtractAll(slab, floorHoles.get(z.floor) ?? [])) boxes.push(mk("floor", r[0], fy - SLAB, r[1], r[2], fy, r[3]));
    if (def.floors.find((f) => f.id === z.floor)?.roof) {
      boxes.push(...roofBoxes(def, z.floor, z.rect));
      continue;
    }
    const cy = fy + ceiling(z.floor);
    // The ceiling fills up to the floor above when the level has one, so there is no cavity between
    // floors (a mouse could stand in it, or on an open roof where no room above is built yet,
    // reached under a wall or a door bottom).
    const above = def.floors.filter((f) => f.y > fy + 1e-6).sort((p, q) => p.y - q.y)[0];
    const top = above && above.y > cy ? above.y : cy + SLAB;
    for (const r of subtractAll(slab, ceilingHoles.get(z.floor) ?? [])) boxes.push(mk("ceiling", r[0], cy, r[1], r[2], top, r[3]));
  }

  // Stairs: steps when open, a solid block behind the closed gate when only the foot is open.
  for (const p of stairPlans) {
    if (p.state === "open") boxes.push(...stairBoxes(p.st));
    // Only inside its foot room: a stair beyond a closed outer door (the bulkhead) is left out.
    const inside = (z: ZoneDef, st: StairDef) => st.rect[0] >= z.rect[0] - 1e-6 && st.rect[2] <= z.rect[2] + 1e-6 && st.rect[1] >= z.rect[1] - 1e-6 && st.rect[3] <= z.rect[3] + 1e-6;
    if (p.state === "boxed" && p.bottom && inside(p.bottom, p.st)) {
      const [x0, z0, x1, z1] = p.st.rect;
      const fy = floorY(p.bottom.floor);
      boxes.push(mk("stairs", x0, fy, z0, x1, fy + ceiling(p.bottom.floor), z1));
    }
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
    for (const s0 of spans) {
      // Each wall run reaches past its ends by the half thickness, so outer corners are closed
      // (no open square at a corner where a body could stand outside the house).
      const s = { a: s0.a - WALL_HALF, b: s0.b + WALL_HALF };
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
          // A closed door or gate is solid at the full wall thickness (no standable sliver behind a
          // thin panel, no gap for the mouse or the line of sight), with the lintel above.
          boxes.push(l.axis === "z" ? mk("door", a, fy, l.at - WALL_HALF, b, fy + DOOR_HEIGHT, l.at + WALL_HALF) : mk("door", l.at - WALL_HALF, fy, a, l.at + WALL_HALF, fy + DOOR_HEIGHT, b));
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

  // Doors and gates off the zone walls (a stair-foot gate, an attic hatch): solid at the full wall
  // thickness up to the ceiling while closed, nothing while open.
  const opensClass = new Set<ZoneTier>(tierDef(def, tier).opens);
  for (const o of def.openings) {
    if ((o.kind !== "door" && o.kind !== "gate") || !o.wall || o.at === undefined || !o.span) continue;
    if (lines.has(`${o.floor}|${o.wall}|${o.at}`)) continue;
    const fl = def.floors.find((f) => f.id === o.floor);
    if (!fl) continue;
    const [a, b] = o.span;
    const mid: Vec3 = o.wall === "z" ? [(a + b) / 2, fl.y + 0.1, o.at - 0.2] : [o.at - 0.2, fl.y + 0.1, (a + b) / 2];
    const zone = zoneAt(def, mid) ?? zoneAt(def, o.wall === "z" ? [(a + b) / 2, fl.y + 0.1, o.at + 0.2] : [o.at + 0.2, fl.y + 0.1, (a + b) / 2]);
    if (!zone || !openIds.has(zone.id)) continue;
    // Open when the tier opens the class behind it and a zone of that class is built and open.
    const isOpen = !o.gate || (opensClass.has(o.gate) && open.some((z) => z.tier === o.gate));
    const top = fl.y + ceiling(o.floor);
    if (!isOpen) {
      boxes.push(o.wall === "z" ? mk("door", a, fl.y, o.at - WALL_HALF, b, fl.y + DOOR_HEIGHT, o.at + WALL_HALF) : mk("door", o.at - WALL_HALF, fl.y, a, o.at + WALL_HALF, fl.y + DOOR_HEIGHT, b));
      boxes.push(o.wall === "z" ? mk("wall", a, fl.y + DOOR_HEIGHT, o.at - WALL_HALF, b, top, o.at + WALL_HALF) : mk("wall", o.at - WALL_HALF, fl.y + DOOR_HEIGHT, a, o.at + WALL_HALF, top, b));
    }
    const hinge: Vec3 = o.wall === "z" ? [a, fl.y, o.at] : [o.at, fl.y, a];
    const closedYaw = o.wall === "z" ? 0 : -Math.PI / 2;
    doors.push({ id: o.id, hinge, width: r4(b - a), height: DOOR_HEIGHT, openYaw: closedYaw + Math.PI / 2, swingSign: 1, closed: !isOpen, closedYaw });
  }

  // Instances in open zones.
  const zoneById = new Map(def.zones.map((z) => [z.id, z]));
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
