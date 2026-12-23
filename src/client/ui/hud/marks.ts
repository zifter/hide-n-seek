// Marks over the scene: for the cheese heist where the pieces lie and, for a carrier, where the mouse
// holes are; for the cat a mouse in one of its traps and, at the edge, what its echo found. They show through walls, with the distance; a hole out of view waits at the edge of the
// screen on its side.
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "../../../shared/geom";
import { h } from "../dom";
import { icon } from "../icons";

export interface Mark {
  id: string;
  kind: "cheese" | "hole" | "trap" | "echo";
  at: Vec3;
  /** From the player, m. */
  distance: number;
  /** Stays on screen when its place is out of view. */
  keep: boolean;
  /** Only while its place is out of view: there it is drawn itself. */
  edge?: true;
}

/** Free of the timer, the pips and the controls: how far from the centre a kept mark goes (of half the screen). */
const EDGE = { x: 0.86, y: 0.62 } as const;

/**
 * Where a point of the camera's space is on screen, -1..1 from the centre (y up): null when it is out
 * of view, or at the edge on its side with `keep`. `tan` is the tangent of half the vertical view.
 */
export function placeOnScreen(v: Vec3, tan: number, aspect: number, keep: boolean): { x: number; y: number } | null {
  const [vx, vy, vz] = v;
  const front = vz > 0.05;
  let x = front ? vx / (vz * tan * aspect) : vx;
  let y = front ? vy / (vz * tan) : vy;
  if (!keep) return front && Math.abs(x) <= 1 && Math.abs(y) <= 1 ? { x, y } : null;
  if (!front) {
    // Behind: to the side it is on, as a turn of the head would find it.
    x = vx < 0 ? -EDGE.x : EDGE.x;
    y = 0;
  }
  x = Math.max(-EDGE.x, Math.min(EDGE.x, x));
  y = Math.max(-EDGE.y, Math.min(EDGE.y, y));
  return { x, y };
}

export class Marks {
  private els = new Map<string, { el: HTMLElement; text: HTMLElement; shown: string }>();

  constructor(private readonly layer: HTMLElement) {}

  update(marks: readonly Mark[], camera: Camera, width: number, height: number): void {
    const live = new Set(marks.map((m) => m.id));
    for (const [id, m] of this.els)
      if (!live.has(id)) {
        m.el.remove();
        this.els.delete(id);
      }
    if (!marks.length) return;
    const view = camera.getViewMatrix();
    const tan = Math.tan(camera.fov / 2);
    for (const m of marks) {
      let e = this.els.get(m.id);
      if (!e) {
        const text = h("span", {});
        const el = h("span", { class: "map-mark", "data-mark": m.kind }, icon(m.kind), text);
        this.els.set(m.id, (e = { el, text, shown: "" }));
        this.layer.append(el);
      }
      const v = Vector3.TransformCoordinates(new Vector3(m.at[0], m.at[1], m.at[2]), view);
      const p = placeOnScreen([v.x, v.y, v.z], tan, width / Math.max(1, height), m.keep);
      const seen = m.edge && placeOnScreen([v.x, v.y, v.z], tan, width / Math.max(1, height), false);
      e.el.hidden = !p || !!seen;
      if (!p || seen) continue;
      const shown = String(Math.max(1, Math.round(m.distance)));
      if (shown !== e.shown) e.text.textContent = e.shown = shown;
      e.el.style.transform = `translate(${(((p.x + 1) / 2) * width).toFixed(1)}px, ${(((1 - p.y) / 2) * height).toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}
