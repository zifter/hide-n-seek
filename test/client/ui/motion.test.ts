// @vitest-environment happy-dom
// Motion system and router (redesign-game-ui 1.3, D2, D7).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LIMITS, MOTION, SLOTS, SlotPool, finishAll, play, resolve, runningCount, setReduceMotion, type MotionName } from "../../../src/client/ui/motion";
import { Router } from "../../../src/client/ui/router";

/** A fake Web Animations API: records keyframes, finishes on finish() or never by itself. */
interface Fake { keyframes: Keyframe[]; opts: KeyframeAnimationOptions; finish(): void; cancel(): void; finished: Promise<unknown> }
let calls: Fake[] = [];
beforeEach(() => {
  calls = [];
  setReduceMotion("off");
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (keyframes: Keyframe[], opts: KeyframeAnimationOptions) {
    let done!: () => void;
    const finished = new Promise<unknown>((r) => (done = () => r(undefined)));
    const f: Fake = { keyframes, opts, finish: () => done(), cancel: () => done(), finished };
    calls.push(f);
    return f;
  };
});
afterEach(() => {
  finishAll();
  setReduceMotion("system");
});
const tick = () => new Promise((r) => setTimeout(r, 0));
const names = Object.keys(MOTION) as MotionName[];

describe("motion inventory (D7)", () => {
  it("screen transitions stay within 240 ms and moments within 1.6 s with their hold", () => {
    for (const n of names) {
      const m = MOTION[n];
      if (m.kind === "screen") expect(m.durationMs, n).toBeLessThanOrEqual(LIMITS.screenMs);
      if (m.kind === "moment") expect(m.durationMs + ((m as { holdMs?: number }).holdMs ?? 0), n).toBeLessThanOrEqual(LIMITS.momentMs);
    }
  });

  it("animates only transform and opacity", () => {
    for (const n of names) for (const k of MOTION[n].keyframes) for (const p of Object.keys(k)) expect(["transform", "opacity", "offset", "easing"], `${n}.${p}`).toContain(p);
  });

  it("reduced motion: only opacity crossfades of at most 150 ms, or nothing", () => {
    for (const n of names) {
      const r = resolve(n, true);
      if (!r) continue;
      expect(r.durationMs, n).toBeLessThanOrEqual(LIMITS.reducedMs);
      for (const k of r.keyframes) expect(Object.keys(k)).toEqual(["opacity"]);
    }
    expect(resolve("dim", true)).toBeNull();
    expect(resolve("hitMark", true)).toBeNull();
    expect(resolve("nudge", true)).toBeNull();
  });

  it("interface v3: moves of at most 8 px, scale only for the press, no overshoot, no skew, no rotation", () => {
    for (const n of names) {
      const m = MOTION[n];
      expect(m.easing, n).not.toMatch(/1\.[0-9]/);
      for (const k of m.keyframes) {
        const tr = String((k as Keyframe).transform ?? "");
        expect(tr, n).not.toMatch(/skew|rotate/);
        for (const px of tr.matchAll(/(-?\d+(?:\.\d+)?)px/g)) expect(Math.abs(Number(px[1])), n).toBeLessThanOrEqual(8);
        if (/scale/.test(tr)) expect(["tap", "hitMark"], n).toContain(n);
      }
    }
  });

  it("the setting overrides the system preference", () => {
    setReduceMotion("on");
    const el = document.createElement("div");
    void play(el, "cardIn");
    expect(calls[0]!.opts.duration).toBeLessThanOrEqual(150);
    expect(calls[0]!.keyframes.every((k) => !("transform" in k))).toBe(true);
    setReduceMotion("off");
    void play(el, "nudge", { keyframes: [{ transform: "translateX(0)" }, { transform: "translateX(5px)" }] });
    expect(calls[1]!.keyframes[1]!.transform).toBe("translateX(5px)");
  });
});

describe("animation slots (D7)", () => {
  it("caps a round at 16 animations and grants only free slots", () => {
    expect(SlotPool.roundMax()).toBe(16);
    expect(SLOTS).toMatchObject({ hud: 3, moment: 13, results: 36, title: 20 });
    const p = new SlotPool();
    expect(p.take("moment", 10)).toBe(10);
    expect(p.take("moment", 10)).toBe(3);
    expect(p.take("hud", 1)).toBe(1);
    p.give("moment", 13);
    expect(p.inUse("moment")).toBe(0);
  });
});

describe("router (D2)", () => {
  const screen = (name: string) => () => {
    const el = document.createElement("section");
    el.textContent = name;
    return { el };
  };

  it("shows screens and finishes running transitions on a new navigation", async () => {
    const root = document.createElement("div");
    const r = new Router(root);
    r.show("title", screen("title"));
    r.show("friends", screen("friends"), { push: true });
    expect(runningCount()).toBeGreaterThan(0);
    r.back(); // double navigation during the transition
    finishAll(); // the leave fades end (they last at most 120 ms)
    await tick();
    await tick();
    expect(r.screenName).toBe("title");
    expect([...root.children].map((c) => (c as HTMLElement).dataset.screen)).toEqual(["title"]);
  });

  it("Back closes the top overlay first, then the previous menu, then reports nothing left", async () => {
    const root = document.createElement("div");
    const r = new Router(root);
    r.show("title", screen("title"));
    r.show("solo", screen("solo"), { push: true });
    r.open("settings", screen("settings"));
    expect(r.back()).toBe(true);
    expect(r.overlayNames).toEqual([]);
    expect(r.back()).toBe(true);
    expect(r.screenName).toBe("title");
    expect(r.back()).toBe(false);
    finishAll();
    await tick();
    await tick();
    expect(root.children.length).toBe(1);
  });

  it("calls leave on removal and clears everything", async () => {
    const root = document.createElement("div");
    const r = new Router(root);
    let left = 0;
    r.show("lobby", () => ({ el: document.createElement("div"), leave: () => left++ }));
    r.open("pause", screen("pause"));
    r.clear();
    await tick();
    await tick();
    expect(left).toBe(1);
    expect(root.children.length).toBe(0);
  });
});
