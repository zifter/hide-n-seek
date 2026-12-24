// Marks over the scene: for the cheese heist where the pieces lie and, for a carrier, where the mouse
// holes are; for the cat a mouse in one of its traps or under its net and, at the edge, what its echo found. They show through walls, with the distance; a hole out of view waits at the edge of the
// screen on its side. The marks of the holes make way for the carrier itself, for the cage and for the thumbs.
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "../../../shared/geom";
import { h } from "../dom";
import { icon } from "../icons";

export interface Mark {
  id: string;
  kind: "cheese" | "hole" | "trap" | "tangled" | "echo" | "cage";
  at: Vec3;
  /** From the player, m. */
  distance: number;
  /** Stays on screen when its place is out of view. */
  keep: boolean;
  /** Only while its place is out of view: there it is drawn itself. */
  edge?: true;
  /** The one of its kind that stands out. */
  strong?: boolean;
  /** How clear it is, 0..1. */
  strength?: number;
}

/** Free of the timer, the pips and the controls: how far from the centre a kept mark goes (of half the screen). */
const EDGE = { left: -0.86, right: 0.86, bottom: -0.62, top: 0.62 } as const;
/** On a phone the thumbs and the buttons have the lower half, and the lamp's button the right side: for marks that only show a side. */
export const EDGE_TOUCH = { left: -0.86, right: 0.6, bottom: 0.06, top: 0.62 } as const;

/**
 * Where a point of the camera's space is on screen, -1..1 from the centre (y up): null when it is out
 * of view, or at the edge on its side with `keep`. `tan` is the tangent of half the vertical view.
 */
export function placeOnScreen(v: Vec3, tan: number, aspect: number, keep: boolean, edge: Record<keyof typeof EDGE, number> = EDGE): { x: number; y: number } | null {
  const [vx, vy, vz] = v;
  const front = vz > 0.05;
  let x = front ? vx / (vz * tan * aspect) : vx;
  let y = front ? vy / (vz * tan) : vy;
  if (!keep) return front && Math.abs(x) <= 1 && Math.abs(y) <= 1 ? { x, y } : null;
  if (!front) {
    // Behind: to the side it is on, as a turn of the head would find it.
    x = vx < 0 ? edge.left : edge.right;
    y = 0;
  }
  x = Math.max(edge.left, Math.min(edge.right, x));
  y = Math.max(edge.bottom, Math.min(edge.top, y));
  return { x, y };
}

/** On a phone a mark over the scene may also be low between the thumbs, or high beside the buttons. */
const THUMBS = { left: -0.45, right: 0.3, below: EDGE_TOUCH.bottom, buttons: 0.34 } as const;

/** Moves a mark out from under the thumbs and the buttons. */
export function offThumbs({ x, y }: { x: number; y: number }): { x: number; y: number } {
  if (y < THUMBS.below && (x < THUMBS.left || x > THUMBS.right)) y = THUMBS.below;
  return { x: y < THUMBS.buttons ? Math.min(EDGE_TOUCH.right, x) : x, y };
}

/** A place on screen: its middle and size, px. */
export interface Plate {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GAP = 4;
const EPS = 1e-6;
/** One that was just moved to the gap does not meet the other any more, however its place was rounded. */
const NEAR = GAP - 0.01;
const meet = (a: Plate, b: Plate) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + NEAR && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + NEAR;

/**
 * Moves a mark up until it covers none of `taken`; down or to a side where that is much nearer, or where up is no place that is
 * `free` for it. It stays where there is none.
 */
export function clearOf(p: Plate, taken: readonly Plate[], free: (at: Plate) => boolean): Plate {
  let best: { at: Plate; cost: number } | null = null;
  for (const [dx, dy, dear] of [[0, -1, 1], [0, 1, 2], [-1, 0, 2], [1, 0, 2]] as const) {
    let at = p;
    for (let i = 0, hit; i <= taken.length && (hit = taken.find((q) => meet(at, q))); i++)
      at = { ...at, ...(dy ? { y: hit.y + dy * ((hit.h + at.h) / 2 + GAP) } : { x: hit.x + dx * ((hit.w + at.w) / 2 + GAP) }) };
    const cost = dear * (Math.abs(at.x - p.x) + Math.abs(at.y - p.y));
    if ((cost === 0 || free(at)) && !taken.some((q) => meet(at, q)) && (!best || cost < best.cost)) best = { at, cost };
  }
  return best?.at ?? p;
}

/** About how large a mark is, px, and a mouse with cheese over its head, m. */
const MARK = { w: 58, h: 28 } as const;
const STRONG = { w: 66, h: 32 } as const;
const CARRIER = { w: 0.42, h: 0.6 } as const;

/**
 * On a phone, what is not so high on the screen as a part of it but by its size (hud.css): the pause button and the resting stick,
 * each as wide as the places a notch may move it to.
 */
const controls = (width: number, height: number): Plate[] => [
  { x: width - 61, y: 32, w: 98, h: 48 },
  { x: 118, y: height - 96, w: 164, h: 120 },
];

export class Marks {
  private els = new Map<string, { el: HTMLElement; text: HTMLElement; shown: string }>();

  constructor(private readonly layer: HTMLElement) {}

  /** `me`: the feet of the mouse with cheese, which the marks of the holes leave free. */
  update(marks: readonly Mark[], camera: Camera, width: number, height: number, touch = false, me: Vec3 | null = null): void {
    const live = new Set(marks.map((m) => m.id));
    for (const [id, m] of this.els)
      if (!live.has(id)) {
        m.el.remove();
        this.els.delete(id);
      }
    if (!marks.length) return;
    const view = camera.getViewMatrix();
    const tan = Math.tan(camera.fov / 2);
    const aspect = width / Math.max(1, height);
    const plate = ({ x, y }: { x: number; y: number }, w: number, h: number): Plate => ({ x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height, w, h });
    /** Within the edges, and on a phone not under a thumb or a button. */
    const free = (at: Plate) => {
      const [x, y] = [(at.x / width) * 2 - 1, 1 - (at.y / height) * 2];
      if (x < EDGE.left - EPS || x > EDGE.right + EPS || y < EDGE.bottom - EPS || y > EDGE.top + EPS) return false;
      const off = offThumbs({ x, y });
      return !touch || (Math.abs(off.x - x) < EPS && Math.abs(off.y - y) < EPS);
    };
    const taken = touch ? controls(width, height) : [];
    const middle = me && Vector3.TransformCoordinates(new Vector3(me[0], me[1] + CARRIER.h / 2, me[2]), view);
    const seenMe = middle && placeOnScreen([middle.x, middle.y, middle.z], tan, aspect, false);
    if (seenMe) {
      const px = height / 2 / (middle.z * tan);
      taken.push(plate(seenMe, CARRIER.w * px, CARRIER.h * px));
    }
    // The nearest hole first: the others make way for it.
    for (const m of [...marks].sort((a, b) => rank(a) - rank(b))) {
      let e = this.els.get(m.id);
      if (!e) {
        const text = h("span", {});
        const el = h("span", { class: "map-mark", "data-mark": m.kind }, icon(m.kind), text);
        this.els.set(m.id, (e = { el, text, shown: "" }));
        this.layer.append(el);
      }
      const v = Vector3.TransformCoordinates(new Vector3(m.at[0], m.at[1], m.at[2]), view);
      const p = placeOnScreen([v.x, v.y, v.z], tan, aspect, m.keep, m.edge && touch ? EDGE_TOUCH : EDGE);
      const seen = m.edge && placeOnScreen([v.x, v.y, v.z], tan, aspect, false);
      e.el.hidden = !p || !!seen;
      if (!p || seen) continue;
      const shown = String(Math.max(1, Math.round(m.distance)));
      if (shown !== e.shown) e.text.textContent = e.shown = shown;
      const hole = m.kind === "hole";
      const size = m.strong ? STRONG : MARK;
      let at = plate(hole && touch ? offThumbs(p) : p, size.w, size.h);
      if (hole) at = clearOf(at, taken, free);
      if (hole || m.kind === "cage") taken.push(at);
      e.el.classList.toggle("strong", !!m.strong);
      e.el.style.opacity = m.strength === undefined ? "" : m.strength.toFixed(2);
      e.el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}

/** What is placed first and keeps its place. */
const rank = (m: Mark): number => (m.kind !== "hole" ? 0 : m.strong ? 1 : 2);
