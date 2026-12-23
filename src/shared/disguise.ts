// The disguise rules (spec hider-disguise), shared by the room server, the client and the bots. A
// disguise copies one real object of the map as it stands there, so its size and facing come from
// that object's placement and collision box. Pure functions; the room server decides.
import { BODY, DISGUISE, PROP_KINDS, type PropKind } from "./constants";
import { bodyBlocked } from "./physics";
import { wrapAngle, type Box, type Collision, type Vec3 } from "./geom";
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
  /** Where the tail tip sticks out before any turning: a yaw in radians. */
  tail: number;
  /** How far the player has turned the object from the way the copied one faces, radians. */
  turn: number;
}

/** A disguised body: what it copies and where it is. */
export interface PropBody {
  slot: string;
  pos: Vec3;
  turn: number;
}

const cache = new WeakMap<MapDef, Map<string, PropSource>>();

export function kindOf(p: Pick<Placement, "asset">): PropKind | null {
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
  return s ? moved(turnedBox(s, body.turn), body.pos) : null;
}

/**
 * The box around an object turned by `turn`. Its footprint is a rectangle with rounded ends (a mug's
 * and a slipper's as round as they are wide, a jar's a circle, a book's square), so a round object
 * does not grow at its corners.
 */
function turnedBox({ box: b, kind }: PropSource, turn: number): Box {
  if (!turn) return b;
  const [hx, hz] = [(b.max[0] - b.min[0]) / 2, (b.max[2] - b.min[2]) / 2];
  const [cx, cz] = [(b.max[0] + b.min[0]) / 2, (b.max[2] + b.min[2]) / 2];
  const round = kind === "book" ? 0 : Math.min(hx, hz);
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  const x = cx * c + cz * s;
  const z = cz * c - cx * s;
  const wx = Math.abs((hx - round) * c) + Math.abs((hz - round) * s) + round;
  const wz = Math.abs((hx - round) * s) + Math.abs((hz - round) * c) + round;
  return { min: [x - wx, b.min[1], z - wz], max: [x + wx, b.max[1], z + wz] };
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
export function disguisedCollision(map: MapDef, { slot, turn }: Omit<PropBody, "pos">, others: readonly PropBody[]): Collision {
  const source = propSources(map).get(slot);
  return source ? among(map, turnedBox(source, turn), others) : map;
}

/**
 * The same for the way from one angle to another within one upload: only what the object would touch
 * at every angle on the way. Where it ends up is checked with the exact box.
 */
export function turningCollision(map: MapDef, slot: string, from: number, to: number, others: readonly PropBody[]): Collision {
  const source = propSources(map).get(slot);
  if (!source) return map;
  const boxes = Array.from({ length: TURN_SAMPLES + 1 }, (_, i) => turnedBox(source, from + (wrapAngle(to - from) * i) / TURN_SAMPLES));
  const least = (side: "min" | "max", i: number) => (side === "min" ? Math.max(...boxes.map((b) => b.min[i]!)) + 0.005 : Math.min(...boxes.map((b) => b.max[i]!)) - 0.005);
  return among(map, { min: [least("min", 0), source.box.min[1], least("min", 2)], max: [least("max", 0), source.box.max[1], least("max", 2)] }, others);
}

/** Angles looked at on the way of a turn. */
const TURN_SAMPLES = 8;

/** An object turning further than this is looked at in between too, rad. */
const TURN_STEP = 0.1;

/**
 * How far an object gets that turns the short way to `to` where it is: the last angle at which it is
 * not in another object and no deeper in the furniture than at the start (its body is a mouse's, so it
 * can stand closer than its own size). `slack` (m) is for the server, which knows the place only roughly.
 */
export function turnToward(map: MapDef, body: PropBody, to: number, others: readonly PropBody[], slack = 0): number {
  const d = wrapAngle(to - body.turn);
  const n = Math.ceil(Math.abs(d) / TURN_STEP);
  const was = propBox(map, body);
  if (!n || !was) return body.turn;
  const near = map.boxes.filter((b) => b.kind !== "prop" && Math.max(b.min[0] - body.pos[0], body.pos[0] - b.max[0], b.min[2] - body.pos[2], body.pos[2] - b.max[2]) < 1);
  const free = near.map((b) => Math.max(0, depth(was, b)) + slack + 1e-6);
  let last = body.turn;
  for (let i = 1; i <= n; i++) {
    const turn = i === n ? to : body.turn + (d * i) / n;
    const is = propBox(map, { ...body, turn })!;
    if (near.some((b, k) => depth(is, b) > free[k]!)) break;
    if (bodyBlocked(disguisedCollision(map, { slot: body.slot, turn }, others).boxes, body.pos, { ...BODY.mouse, radius: BODY.mouse.radius - slack })) break;
    last = turn;
  }
  return last;
}

/** Whether an object may turn all the way to `to` where it is. */
export function turnFits(map: MapDef, body: PropBody, to: number, others: readonly PropBody[], slack = 0): boolean {
  return Math.abs(wrapAngle(turnToward(map, body, to, others, slack) - to)) < 1e-9;
}

/** How deep two boxes are in each other over the floor, m; 0 or less when they are apart. */
function depth(a: Box, b: Box): number {
  if (a.min[1] >= b.max[1] - 1e-3 || a.max[1] <= b.min[1] + 1e-3) return 0;
  return Math.min(a.max[0] - b.min[0], b.max[0] - a.min[0], a.max[2] - b.min[2], b.max[2] - a.min[2]);
}

function among(map: MapDef, own: Box, others: readonly PropBody[]): Collision {
  // The body that walks among them is as high as a mouse. Of these boxes it should feel only what its
  // object touches: they reach down for a taller object and begin higher for a lower one, so a book
  // with a mug on it still slides (the bottom of such a box may even be above its top).
  const over = own.max[1] - BODY.mouse.height;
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

/** The end of the tail tip of an object, on the ground just outside it; `tail` turns with the object. */
export function tailTip(map: MapDef, { slot, pos, turn }: PropBody, tail: number): Vec3 {
  const d = tailEdge(propSources(map).get(slot)?.box, tail) + DISGUISE.tailLength;
  return [pos[0] + Math.sin(tail + turn) * d, pos[1] + 0.03, pos[2] + Math.cos(tail + turn) * d];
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
export function pickTail(map: MapDef, body: PropBody, yaw: number): number {
  const back = yaw + Math.PI - body.turn;
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const tail = back + (turn * Math.PI) / 4;
    const p = tailTip(map, body, tail);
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

/** How an object leans at `k` (0 to 1) of its wobble `id`, rad, about an axis of its own frame. Each wobble leans another way. */
export function leanAt(id: number, k: number): { axis: Vec3; angle: number } {
  return { axis: [Math.cos(id * 2.4), 0, Math.sin(id * 2.4)], angle: (Math.sin(k * Math.PI * 2) * DISGUISE.wobbleTiltDeg * Math.PI) / 180 };
}
export const UPRIGHT: { axis: Vec3; angle: number } = { axis: [1, 0, 0], angle: 0 };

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
