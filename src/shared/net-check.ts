// What the nets of the cat catch (spec seeker-tagging): the hand net and the net of the net gun by one rule, on the server,
// for the bots and for where the client draws the hoop.
import { BODY, NET } from "./constants";
import type { Box, Vec3 } from "./geom";
import { lineOfSight } from "./los";

/** Five sample points of a mouse's body: head, centre, left, right (seen from `from`) and feet. */
export function mouseSamples(feet: Vec3, from: Vec3): Vec3[] {
  const r = BODY.mouse.radius * 0.9;
  const h = BODY.mouse.height;
  let dx = feet[0] - from[0];
  let dz = feet[2] - from[2];
  const d = Math.hypot(dx, dz) || 1;
  dx /= d;
  dz /= d;
  // Perpendicular in the ground plane.
  const px = -dz * r;
  const pz = dx * r;
  const mid = feet[1] + h / 2;
  return [
    [feet[0], feet[1] + h * 0.9, feet[2]],
    [feet[0], mid, feet[2]],
    [feet[0] + px, mid, feet[2] + pz],
    [feet[0] - px, mid, feet[2] - pz],
    [feet[0], feet[1] + 0.03, feet[2]],
  ];
}

/** Sample points of a disguised mouse's body, the object's box: centre, top, foot and the corners. */
export function boxSamples(b: Box): Vec3[] {
  const at = (i: number, k: number) => (b.min[i]! + b.max[i]!) / 2 + ((b.max[i]! - b.min[i]!) / 2) * k;
  const out: Vec3[] = [[at(0, 0), at(1, 0), at(2, 0)], [at(0, 0), at(1, 0.9), at(2, 0)], [at(0, 0), at(1, -0.8), at(2, 0)]];
  for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) out.push([at(0, x), at(1, 0.5), at(2, z)]);
  return out;
}

/** What a net can catch: a mouse by its feet, or the box of the object it is disguised as. */
export type Catchable = Vec3 | Box;
const isBox = (b: Catchable): b is Box => !Array.isArray(b);

/** The point of a body nearest to `p`; `p` itself inside it. A mouse is a cylinder. */
export function nearestOn(p: Vec3, body: Catchable): Vec3 {
  if (isBox(body)) return p.map((v, i) => Math.max(body.min[i]!, Math.min(body.max[i]!, v))) as Vec3;
  const [dx, dz] = [p[0] - body[0], p[2] - body[2]];
  const k = Math.min(1, BODY.mouse.radius / (Math.hypot(dx, dz) || 1e-9));
  return [body[0] + dx * k, Math.max(body[1], Math.min(body[1] + BODY.mouse.height, p[1])), body[2] + dz * k];
}

/** The way of a net is looked at in steps of this, m, */
const STEP = 0.02;
/** and the skin of a body in a grid this fine. It lies a little inside, so that what a body leans on does not hide it. */
const GRID = 0.02;
const INSIDE = 0.98;

/** `n` steps from -1 to 1 that are at most `GRID` apart on a length of twice `half`. */
const across = (half: number): number[] => {
  const n = Math.max(2, Math.ceil((2 * half) / GRID));
  return Array.from({ length: n + 1 }, (_, i) => (2 * i) / n - 1);
};

/** The skin of a body as far as it is turned to `from`. */
function* skin(body: Catchable, from: Vec3): Generator<Vec3> {
  const box = isBox(body);
  const r = BODY.mouse.radius;
  const mid: Vec3 = box ? (body.min.map((v, i) => (v + body.max[i]!) / 2) as Vec3) : [body[0], body[1] + BODY.mouse.height / 2, body[2]];
  const half = (box ? body.max.map((v, i) => ((v - body.min[i]!) / 2) * INSIDE) : [r, BODY.mouse.height / 2, r].map((v) => v * INSIDE)) as Vec3;
  const [dx, dz] = [from[0] - mid[0], from[2] - mid[2]];
  // The sides: the two of a box that face the net, or the near half of the round mouse.
  if (box) {
    for (const [i, k] of [[0, 2], [2, 0]] as const) {
      if (Math.abs(from[i]! - mid[i]!) <= half[i]!) continue;
      for (const y of across(half[1])) for (const u of across(half[k]!)) {
        const q: Vec3 = [...mid];
        q[i] = mid[i]! + Math.sign(from[i]! - mid[i]!) * half[i]!;
        q[1] += y * half[1];
        q[k] = mid[k]! + u * half[k]!;
        yield q;
      }
    }
  } else {
    const d = Math.hypot(dx, dz) || 1;
    for (const u of across(half[0])) {
      const v = Math.sqrt(1 - u * u);
      const [x, z] = [((dx * v - dz * u) / d) * half[0], ((dz * v + dx * u) / d) * half[0]];
      for (const y of across(half[1])) yield [mid[0] + x, mid[1] + y * half[1], mid[2] + z];
    }
  }
  // The top, or the bottom.
  const up = from[1] - mid[1];
  if (Math.abs(up) <= half[1]) return;
  for (const x of across(half[0])) for (const z of across(half[2])) if (box || Math.hypot(x, z) <= 1) yield [mid[0] + x * half[0], mid[1] + Math.sign(up) * half[1], mid[2] + z * half[2]];
}

/**
 * The one rule for both nets of the cat: a round net of radius `r` goes straight from `a` to `b`, open to the front. It gets
 * a body when some point of it comes through the net on the way and can be seen from `a`. How far along the way that is, m,
 * or null.
 */
export function netMeets(a: Vec3, b: Vec3, r: number, body: Catchable, boxes: readonly Box[]): number | null {
  const way = b.map((v, i) => v - a[i]!) as Vec3;
  const len = Math.hypot(...way);
  if (len < 1e-9) return null;
  const dir = way.map((v) => v / len) as Vec3;
  // Only what stands between the start and the body can hide it.
  const [lo, hi] = isBox(body) ? [body.min, body.max] : [body.map((v, i) => (i === 1 ? v : v - BODY.mouse.radius)), body.map((v, i) => v + (i === 1 ? BODY.mouse.height : BODY.mouse.radius))];
  const between = boxes.filter((o) => a.every((v, i) => o.min[i]! <= Math.max(v, hi[i]!) && o.max[i]! >= Math.min(v, lo[i]!)));
  const through = (q: Vec3): number | null => {
    const along = q.reduce((sum, v, i) => sum + (v - a[i]!) * dir[i]!, 0);
    if (along < -1e-6 || along > len + 1e-6) return null;
    return Math.hypot(...q.map((v, i) => v - a[i]! - dir[i]! * along)) <= r + 1e-6 && lineOfSight(a, q, between) ? along : null;
  };
  const steps = Math.ceil(len / STEP);
  for (let i = 0; i <= steps; i++) {
    const c = a.map((v, k) => v + (way[k]! * i) / steps) as Vec3;
    const q = nearestOn(c, body);
    if (Math.hypot(...q.map((v, k) => v - c[k]!)) > r) continue;
    const along = through(q);
    if (along !== null) return along;
  }
  // The part nearest to the middle of the net may be hidden while another one under it shows.
  for (const q of skin(body, a)) {
    const along = through(q);
    if (along !== null) return along;
  }
  return null;
}

/** Where the cat looks when its net comes down. A client that does not tell `pitch` (up is positive) is taken to look at the right height. */
export interface Aim {
  yaw: number;
  pitch?: number;
}

/** The way of the hoop: from the eye of the cat along its look, as far as the net reaches. */
export function hoopWay(cat: Vec3, yaw: number, pitch: number): [from: Vec3, to: Vec3] {
  const from: Vec3 = [cat[0], cat[1] + NET.eye, cat[2]];
  const cos = Math.cos(pitch);
  return [from, [from[0] + Math.sin(yaw) * cos * NET.reach, from[1] + Math.sin(pitch) * NET.reach, from[2] + Math.cos(yaw) * cos * NET.reach]];
}

/** How to look at a body from where the cat stands: at its middle, or among `boxes` at the first part of it that shows. */
export function aimAt(cat: Vec3, body: Catchable, boxes: readonly Box[] = []): Required<Aim> {
  const eye: Vec3 = [cat[0], cat[1] + NET.eye, cat[2]];
  const mid: Vec3 = isBox(body) ? (body.min.map((v, i) => (v + body.max[i]!) / 2) as Vec3) : [body[0], body[1] + BODY.mouse.height / 2, body[2]];
  // The side turned to the cat, low and at the middle: from under a bed only that much shows.
  const front = [mid[1], isBox(body) ? body.min[1] : body[1] + 0.03].map((y) => nearestOn([eye[0], y, eye[2]], body));
  const at = !boxes.length || lineOfSight(eye, mid, boxes) ? mid : ([...front, ...(isBox(body) ? boxSamples(body) : mouseSamples(body, eye))].find((q) => lineOfSight(eye, q, boxes)) ?? mid);
  const [dx, dz] = [at[0] - eye[0], at[2] - eye[2]];
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(at[1] - eye[1], Math.hypot(dx, dz)) };
}

/** Whether a swing of the hand net catches this body: the hoop comes down where the cat looks. */
export function swingCatches(cat: Vec3, aim: Aim, body: Catchable, boxes: readonly Box[]): boolean {
  const [from, to] = hoopWay(cat, aim.yaw, aim.pitch ?? aimAt(cat, body).pitch);
  return netMeets(from, to, NET.hoop, body, boxes) !== null;
}

/** Points for a hider: one per full sixth of seeking survived, plus the bonus for surviving it all. */
export function survivalPoints(survivedMs: number, seekingMs: number, survivedToEnd: boolean): number {
  const sixths = Math.min(6, Math.floor((survivedMs * 6) / seekingMs + 1e-9));
  return sixths + (survivedToEnd ? 2 : 0);
}
