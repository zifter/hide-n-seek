// Marks over the scene: for the cheese heist where the pieces lie and, for a carrier, where the mouse
// holes are; for the cat a mouse in one of its traps or under its net and, at the edge, what its echo found. They show through walls, with the distance; a hole out of view waits at the edge of the
// screen on its side. They make way for each other, the nearest first, and for the buttons, the thumbs, the lines of the
// HUD and a carrier itself.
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
  /** How much higher than my feet it is, m: far enough up or down has a small arrow. */
  rise?: number;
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
 * The nearest place for a mark where it covers none of `taken` and that is `free` for it: rather up than down or to a side.
 * Null when there is none.
 */
export function clearOf(p: Plate, taken: readonly Plate[], free: (at: Plate) => boolean): Plate | null {
  if (!taken.some((q) => meet(p, q))) return p;
  // Beside, over and under each of them: the nearest free place touches at least one.
  const steps = (from: number, sides: number[], dear: (d: number) => number) => [from, ...sides].map((v) => ({ v, cost: dear(v - from) })).sort((a, b) => a.cost - b.cost);
  const xs = steps(p.x, taken.flatMap((q) => [-1, 1].map((k) => q.x + k * ((q.w + p.w) / 2 + GAP))), (d) => 2 * Math.abs(d));
  const ys = steps(p.y, taken.flatMap((q) => [-1, 1].map((k) => q.y + k * ((q.h + p.h) / 2 + GAP))), (d) => (d > 0 ? 2 * d : -d));
  let best: { at: Plate; cost: number } | null = null;
  for (const x of xs)
    for (const y of ys) {
      const cost = x.cost + y.cost;
      if (best && cost >= best.cost) break;
      const at = { ...p, x: x.v, y: y.v };
      if (free(at) && !taken.some((q) => meet(at, q))) best = { at, cost };
    }
  return best?.at ?? null;
}

/** About how large a mark is, px, and a mouse with cheese over its head, m. */
const MARK = { w: 58, h: 28 } as const;
const STRONG = { w: 66, h: 32 } as const;
const CARRIER = { w: 0.42, h: 0.6 } as const;

/** The small arrow beside the distance, px. */
const SIGN = 16;
/** So much higher or lower than my feet a mark says "up" or "down": a table counts, a chair does not. Once said, it stays a little longer: a jump does not make it blink. */
const LEVEL = { from: 0.6, until: 0.4 } as const;

/** What is on the screen beside the marks: buttons, the stick, the lines of the HUD; and how wide the notch is on each side, px. */
export interface Around {
  plates: readonly Plate[];
  left: number;
  right: number;
}
const NOTHING: Around = { plates: [], left: 0, right: 0 };

type Sign = "up" | "down" | "";
const signOf = (rise: number, was: Sign): Sign => {
  const from = (way: Sign) => (was === way ? LEVEL.until : LEVEL.from);
  return rise > from("up") ? "up" : rise < -from("down") ? "down" : "";
};

export class Marks {
  private els = new Map<string, { el: HTMLElement; text: HTMLElement; sign: SVGSVGElement; way: Sign; shown: string }>();

  constructor(private readonly layer: HTMLElement) {}

  /** `me`: the feet of the mouse with cheese, which the marks leave free where they can. */
  update(marks: readonly Mark[], camera: Camera, width: number, height: number, touch = false, me: Vec3 | null = null, around: Around = NOTHING): void {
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
    /** Whole on the screen, and not under the notch. */
    const inside = (p: Plate): Plate => ({ ...p, x: Math.max(around.left + p.w / 2 + GAP, Math.min(width - around.right - p.w / 2 - GAP, p.x)), y: Math.max(p.h / 2 + GAP, Math.min(height - p.h / 2 - GAP, p.y)) });
    /** Within the edges, and on a phone not under a thumb or a button. */
    const free = (at: Plate) => {
      const [x, y] = [(at.x / width) * 2 - 1, 1 - (at.y / height) * 2];
      if (x < EDGE.left - EPS || x > EDGE.right + EPS || y < EDGE.bottom - EPS || y > EDGE.top + EPS) return false;
      const in_ = inside(at);
      if (Math.abs(in_.x - at.x) > EPS || Math.abs(in_.y - at.y) > EPS) return false;
      const off = offThumbs({ x, y });
      return !touch || (Math.abs(off.x - x) < EPS && Math.abs(off.y - y) < EPS);
    };
    const taken = [...around.plates];
    const middle = me && Vector3.TransformCoordinates(new Vector3(me[0], me[1] + CARRIER.h / 2, me[2]), view);
    const seenMe = middle && placeOnScreen([middle.x, middle.y, middle.z], tan, aspect, false);
    const px = middle ? height / 2 / (middle.z * tan) : 0;
    const carrier = seenMe ? [plate(seenMe, CARRIER.w * px, CARRIER.h * px)] : [];
    // The nearest first: the others make way for it, and where there is no room it is the one that stays.
    const order = [...marks].sort((a, b) => rank(a) - rank(b) || a.distance - b.distance);
    order.forEach((m, i) => {
      let e = this.els.get(m.id);
      if (!e) {
        const text = h("span", {});
        const sign = icon("up", "i mark-sign");
        const el = h("span", { class: "map-mark", "data-mark": m.kind }, icon(m.kind), text, sign);
        sign.toggleAttribute("hidden", true);
        this.els.set(m.id, (e = { el, text, sign, way: "", shown: "" }));
        this.layer.append(el);
      }
      const v = Vector3.TransformCoordinates(new Vector3(m.at[0], m.at[1], m.at[2]), view);
      const p = placeOnScreen([v.x, v.y, v.z], tan, aspect, m.keep, m.edge && touch ? EDGE_TOUCH : EDGE);
      const seen = m.edge && placeOnScreen([v.x, v.y, v.z], tan, aspect, false);
      e.el.hidden = !p || !!seen;
      if (!p || seen) return;
      const shown = String(Math.max(1, Math.round(m.distance)));
      if (shown !== e.shown) e.text.textContent = e.shown = shown;
      const way = signOf(m.rise ?? 0, e.way);
      if (way !== e.way) {
        e.way = way;
        e.sign.toggleAttribute("hidden", !way);
        e.sign.setAttribute("data-way", way);
        if (way) e.sign.querySelector("use")!.setAttribute("href", `#i-${way}`);
      }
      const size = m.strong ? STRONG : MARK;
      const from = inside(plate(touch ? offThumbs(p) : p, size.w + (way ? SIGN : 0), size.h));
      const at = clearOf(from, [...taken, ...carrier], free) ?? (carrier.length ? clearOf(from, taken, free) : null);
      e.el.hidden = !at;
      if (!at) return;
      taken.push(at);
      e.el.classList.toggle("strong", !!m.strong);
      e.el.style.zIndex = String(order.length - i);
      e.el.style.opacity = m.strength === undefined ? "" : m.strength.toFixed(2);
      e.el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }
}

/** Who is placed first: the cage and a mouse that is held, then what is nearest; the holes farther on come last. */
const rank = (m: Mark): number => (m.kind === "cage" || m.kind === "trap" || m.kind === "tangled" ? 0 : m.kind !== "hole" || m.strong ? 1 : 2);
