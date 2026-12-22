// The disguise rules (spec hider-disguise), shared by the room server, the client and the bots. A
// disguise copies one real object of the map as it stands there, so its size and facing come from
// that object's placement and collision box. Pure functions; the room server decides.
import { BODY, DISGUISE, PROP_KINDS, type PropKind } from "./constants";
import type { Box, Collision, Vec3 } from "./geom";
import type { MapDef, Placement } from "./maps/types";

/** A real object of the map that a mouse can copy. */
export interface PropSource {
  placement: Placement;
  kind: PropKind;
  /** Its box around its own bottom centre. */
  box: Box;
}

/** What everyone who may see a disguised mouse is told about the object. */
export interface PropState {
  /** The placement of the copied object. */
  slot: string;
  /** Seed of the wobble times: random for every disguise, never the player. */
  seed: number;
  /** Where the tail tip sticks out: a yaw in radians. */
  tail: number;
}

/** A disguised body: what it copies and where it is. */
export interface PropBody {
  slot: string;
  pos: Vec3;
}

const cache = new WeakMap<MapDef, Map<string, PropSource>>();

export function kindOf(p: Placement): PropKind | null {
  const name = p.asset.slice(p.asset.lastIndexOf("/") + 1);
  return PROP_KINDS.find((k) => k === name) ?? null;
}

/** Every object of the map a mouse can copy, by its slot. */
export function propSources(map: MapDef): ReadonlyMap<string, PropSource> {
  let out = cache.get(map);
  if (out) return out;
  cache.set(map, (out = new Map()));
  for (const placement of map.placements) {
    const kind = kindOf(placement);
    if (!kind) continue;
    const b = map.boxes.find((x) => x.slot === placement.slot);
    if (!b) continue;
    const [x, y, z] = placement.pos;
    out.set(placement.slot, { placement, kind, box: { min: [b.min[0] - x, b.min[1] - y, b.min[2] - z], max: [b.max[0] - x, b.max[1] - y, b.max[2] - z] } });
  }
  return out;
}

/** The nearest object a mouse at `pos` can copy, or null when none is in range. */
export function nearestSource(map: MapDef, pos: Vec3): PropSource | null {
  let best: PropSource | null = null;
  let bestD: number = DISGUISE.range;
  for (const s of propSources(map).values()) {
    const p = s.placement.pos;
    const d = Math.hypot(p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]);
    if (d <= bestD) (bestD = d), (best = s);
  }
  return best;
}

/** The object's box for a disguised body, or null for a slot the map does not have. */
export function propBox(map: MapDef, body: PropBody): Box | null {
  const s = propSources(map).get(body.slot);
  return s ? moved(s.box, body.pos) : null;
}

function moved(b: Box, p: Vec3): Box {
  return { min: [b.min[0] + p[0], b.min[1] + p[1], b.min[2] + p[2]], max: [b.max[0] + p[0], b.max[1] + p[1], b.max[2] + p[2]] };
}

/**
 * How far inside the exact limit an obstacle may start, m: a body circle of the mouse's radius that
 * stays clear of it also stays clear of the limit's corners.
 */
const INSET = BODY.mouse.radius / Math.SQRT2;

/**
 * What a disguised body collides with: the map, plus one box per object it must not overlap (every
 * loose object of the map and every other disguise), grown by the size of its own object. Walking the
 * mouse body among these keeps the two objects apart, lets it slide along them and land on them, and
 * the client and the server use the same `step()` and checks for it as for a mouse.
 */
export function disguisedCollision(map: MapDef, slot: string, others: readonly PropBody[]): Collision {
  const own = propSources(map).get(slot)?.box;
  if (!own) return map;
  // The body that walks among them is as high as a mouse: what the object is higher, they reach down.
  const over = Math.max(0, own.max[1] - BODY.mouse.height);
  const grown = (b: Box): Box => ({
    min: [b.min[0] - own.max[0] + INSET, b.min[1] - over, b.min[2] - own.max[2] + INSET],
    max: [b.max[0] - own.min[0] - INSET, b.max[1], b.max[2] - own.min[2] - INSET],
  });
  const boxes: Box[] = [...map.boxes];
  for (const b of map.boxes) if (b.kind === "prop") boxes.push(grown(b));
  for (const o of others) {
    const b = propBox(map, o);
    if (b) boxes.push(grown(b));
  }
  return { bounds: map.bounds, boxes };
}

/** The end of the tail tip of an object at `pos`, on the ground just outside its box. */
export function tailTip(map: MapDef, slot: string, pos: Vec3, tail: number): Vec3 {
  const d = tailEdge(propSources(map).get(slot)?.box, tail) + DISGUISE.tailLength;
  return [pos[0] + Math.sin(tail) * d, pos[1] + 0.03, pos[2] + Math.cos(tail) * d];
}

/** Distance from the object's origin to the side of its box in the direction of the tail. */
export function tailEdge(b: Box | undefined, tail: number): number {
  if (!b) return 0;
  const x = Math.sin(tail);
  const z = Math.cos(tail);
  const tx = Math.abs(x) < 1e-6 ? Infinity : (x > 0 ? b.max[0] : b.min[0]) / x;
  const tz = Math.abs(z) < 1e-6 ? Infinity : (z > 0 ? b.max[2] : b.min[2]) / z;
  return Math.min(tx, tz);
}

/** The tail direction for a new disguise: behind the mouse, or the nearest side where it is not inside something. */
export function pickTail(map: MapDef, slot: string, pos: Vec3, yaw: number): number {
  const back = yaw + Math.PI;
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const tail = back + (turn * Math.PI) / 4;
    const p = tailTip(map, slot, pos, tail);
    const inside = p.some((v, i) => v < map.bounds.min[i]! || v > map.bounds.max[i]!) || map.boxes.some((b) => p.every((v, i) => v > b.min[i]! && v < b.max[i]!));
    if (!inside) return tail;
  }
  return back;
}

// ---- The wobble ----------------------------------------------------------------------------------

/** A number in 0..1 from a seed and a counter. */
function noise(seed: number, k: number): number {
  let h = (seed ^ Math.imul(k, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The wobble at server time `now`: which one it is and how far into it, 0..1; null between wobbles.
 * There is one per slot with a random shift, so they come 3 to 7 s apart, at the same moments for
 * every client and every bot.
 */
export function wobbleAt(seed: number, now: number): { id: number; k: number } | null {
  const slot = Math.floor(now / DISGUISE.wobbleSlotMs);
  const start = (slot + 0.5) * DISGUISE.wobbleSlotMs + (noise(seed, slot) * 2 - 1) * DISGUISE.wobbleJitterMs;
  const k = (now - start) / DISGUISE.wobbleMs;
  return k >= 0 && k <= 1 ? { id: slot, k } : null;
}
