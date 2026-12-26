// @vitest-environment happy-dom
// The marks over the scene among each other, and beside the buttons (playtest of 2026-12-26, points 1 to 3).
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, describe, expect, it } from "vitest";
import type { Vec3 } from "../../src/shared/geom";
import { AroundMarks } from "../../src/client/ui/hud/around";
import { Marks, type Around, type Mark, type Plate } from "../../src/client/ui/hud/marks";

const camera = new FreeCamera("c", Vector3.Zero(), new Scene(new NullEngine()));
camera.fov = 1;
camera.getViewMatrix(true);

/** The marks that are shown, by id, with the place each takes. */
function draw(marks: Mark[], w: number, h: number, touch: boolean, around?: Around, m = new Marks(document.createElement("div"))) {
  m.update(marks, camera, w, h, touch, null, around);
  const layer = (m as unknown as { layer: HTMLElement }).layer;
  // The distance tells which one it is: no two are alike in a test.
  const el = (d: number) => [...(layer.children as unknown as HTMLElement[])].find((e) => e.textContent === String(d));
  return marks.map(({ id, distance }) => ({ id, el: el(distance) })).map(({ id, el }) => {
    // One that is not to be seen at all has no distance written yet.
    if (!el) return { id, hidden: true, text: "", sign: null, z: 0, box: { x: 0, y: 0, w: 0, h: 0 } };
    const [x, y] = [...el.style.transform.matchAll(/(-?[\d.]+)px/g)].map((v) => Number(v[1])) as [number, number];
    const signed = !el.querySelector(".mark-sign")!.hasAttribute("hidden");
    return { id, hidden: el.hidden, text: el.textContent, sign: signed ? el.querySelector(".mark-sign")!.getAttribute("data-way") : null, z: Number(el.style.zIndex), box: { x, y, w: 50 + (signed ? 16 : 0), h: 26 } as Plate };
  });
}
const over = (a: Plate, b: Plate) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
const pairs = <T,>(l: T[]) => l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b] as const));
/** Finds of one echo, behind me: each of them wants the same place at the edge. */
const finds = (distances: number[], at: Vec3 = [-1, 0, -5]): Mark[] => distances.map((distance) => ({ id: `e${distance}`, kind: "echo", at, distance, keep: true, edge: true, strength: 1 }));

describe("marks of any kind", () => {
  it("five finds on one side stand beside each other, each with its distance", () => {
    for (const [w, h, touch] of [[1280, 720, false], [800, 500, false], [844, 342, true], [800, 300, true]] as const) {
      const shown = draw(finds([12, 3, 9, 6, 8]), w, h, touch);
      expect(shown.map((m) => [m.hidden, m.text])).toEqual([12, 3, 9, 6, 8].map((d) => [false, String(d)]));
      for (const [a, b] of pairs(shown)) expect(over(a.box, b.box), `${w}x${h} ${a.id} ${b.id}`).toBe(false);
      // The nearest is where it belongs, on top of the others.
      const near = shown.find((m) => m.id === "e3")!;
      expect(near.z).toBe(Math.max(...shown.map((m) => m.z)));
    }
  });

  it("two pieces of cheese in one place do not cover each other", () => {
    const [a, b] = draw([{ id: "a", kind: "cheese", at: [0, 0, 5], distance: 5, keep: true }, { id: "b", kind: "cheese", at: [0.1, 0, 6], distance: 6, keep: false }], 800, 500, false);
    expect(over(a!.box, b!.box)).toBe(false);
    expect(a!.box.x).toBeCloseTo(400, 0);
  });

  it("the nearest comes first, whatever kind it is", () => {
    const [near] = finds([3]);
    const cage: Mark = { ...near!, id: "cage", kind: "cage", distance: 12 };
    const alone = draw([near!], 1280, 720, false)[0]!;
    const [echo, far] = draw([near!, cage], 1280, 720, false);
    expect([echo!.box, echo!.z > far!.z]).toEqual([alone.box, true]);
  });

  it("where there is no room the nearest one stays", () => {
    // Everything but one place is taken.
    const around: Around = { plates: [{ x: 500, y: 150, w: 780, h: 300 }], left: 0, right: 0 };
    const shown = draw(finds([12, 3, 6, 8, 9, 10, 11]), 800, 300, true, around);
    const left = shown.filter((m) => !m.hidden);
    expect(left.length).toBeLessThan(7);
    expect(left.map((m) => m.id)).toContain("e3");
    expect(Math.max(...left.map((m) => Number(m.text)))).toBeLessThan(Math.min(...shown.filter((m) => m.hidden).map((m) => Number(m.text))));
  });
});

describe("up and down", () => {
  const mark = (rise: number, kind: Mark["kind"] = "cheese"): Mark => ({ id: "a", kind, at: [0, 0, 5], distance: 5, keep: true, rise });
  it.each(["cheese", "hole", "cage", "echo"] as const)("a mark of the kind %s says that its place is higher or lower, and nothing on my floor", (kind) => {
    const sign = (rise: number) => draw([{ ...mark(rise, kind), at: [-1, 0, -5] }], 800, 500, false)[0]!.sign;
    expect([2.7, 0.75, 0.45, 0, -0.45, -0.75, -2.7].map(sign)).toEqual(["up", "up", null, null, null, "down", "down"]);
  });
  it("a sign does not blink at its limit", () => {
    const m = new Marks(document.createElement("div"));
    expect([0.62, 0.55, 0.45, 0.35, 0.5].map((r) => draw([mark(r)], 800, 500, false, undefined, m)[0]!.sign)).toEqual(["up", "up", "up", null, null]);
  });
});

/** The buttons of each role as hud.css places them, from the right and the bottom edge: [right, bottom, size]. */
const ROLE_BUTTONS = {
  seeker: [[16, 16, 80], [108, 16, 64], [24, 104, 64], [108, 104, 64], [24, 180, 64]],
  hider: [[108, 16, 64], [16, 16, 80], [24, 104, 64], [100, 92, 52], [160, 92, 52]],
} as const;

describe("on a phone", () => {
  it.each([[844, 342, 47], [800, 360, 0], [800, 300, 0], [760, 350, 0]])("at %i x %i no mark lies on a button, the stick or the notch", (w, h, notch) => {
    for (const role of ["seeker", "hider"] as const) {
      const shift = notch ? notch - 4 : 0;
      const plates: Plate[] = [
        ...ROLE_BUTTONS[role].map(([r, b, s]) => ({ x: w - shift - r - s / 2, y: h - b - s / 2, w: s, h: s })),
        { x: w - shift - 36, y: 32, w: 48, h: 48 },
        { x: Math.max(36, notch + 24) + 60, y: h - 96, w: 120, h: 120 },
        { x: w / 2, y: 24, w: 160, h: 44 },
      ];
      const around: Around = { plates, left: notch, right: notch };
      for (let a = 0; a < 24; a++) {
        const [x, z] = [Math.sin((a * Math.PI) / 12) * 5, Math.cos((a * Math.PI) / 12) * 5];
        for (const y of [-3, 0, 3])
          for (const kind of role === "seeker" ? (["echo", "cage", "trap"] as const) : (["cheese", "hole", "cage"] as const)) {
            const [m] = draw([{ id: "m", kind, at: [x, y, z], distance: 9, keep: true, rise: y, ...(kind === "echo" ? { edge: true as const } : {}) }], w, h, true, around);
            if (m!.hidden) {
              expect(kind).toBe("echo");
              continue;
            }
            for (const p of plates) expect(over(m!.box, p), `${role} ${kind} ${a} ${y} on ${JSON.stringify(p)}`).toBe(false);
            expect([m!.box.x - m!.box.w / 2 >= notch, m!.box.x + m!.box.w / 2 <= w - notch]).toEqual([true, true]);
          }
      }
    }
  });
});

describe("what is around the marks", () => {
  afterEach(() => document.body.replaceChildren());
  it("is measured where it is drawn: only what is shown, and again when the screen turns", () => {
    document.body.innerHTML = `<div id="r"><div class="hud"><div class="hud-timer"></div></div><div class="touch" style="padding: 0 40px 0 47px"><button class="tbtn a"></button><button class="tbtn b" hidden></button></div></div>`;
    const root = document.getElementById("r")!;
    const rect = (el: Element, x: number, y: number, w: number, h: number) => (el.getBoundingClientRect = () => ({ left: x, top: y, width: w, height: h }) as DOMRect);
    rect(root, 10, 0, 800, 300);
    rect(root.querySelector(".hud-timer")!, 360, 6, 80, 30);
    rect(root.querySelector(".a")!, 700, 200, 64, 64);
    rect(root.querySelector(".b")!, 0, 0, 0, 0);
    const around = new AroundMarks(root);
    const first = around.look(0, 800, 300);
    expect(first).toEqual({ plates: [{ x: 390, y: 21, w: 80, h: 30 }, { x: 722, y: 232, w: 64, h: 64 }], left: 47, right: 40 });
    expect(around.look(100, 800, 300)).toBe(first);
    expect(around.look(100, 300, 800)).not.toBe(first);
    expect(around.look(400, 300, 800)).toEqual(first);
  });
});
