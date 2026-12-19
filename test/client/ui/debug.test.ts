// @vitest-environment happy-dom
// Debug flag and frame probe (redesign-game-ui 1.5, D11, D14).
import { describe, expect, it } from "vitest";
import { debugState, FrameProbe, initDebug, setDebugToggle } from "../../../src/client/ui/debug";
import { renderPause } from "../../../src/client/ui/panels";
import { DEFAULT_SETTINGS } from "../../../src/client/settings";

class Mem {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const pause = () => {
  const root = document.createElement("div");
  renderPause(root, { ...DEFAULT_SETTINGS, showFps: true, showStats: true }, { resume() {}, leave() {}, change() {} }, false);
  return root;
};

describe("debug flag (D11)", () => {
  it("is off without the URL flag in a production build, even if old settings asked for overlays", () => {
    const st = new Mem();
    expect(initDebug("", false, st)).toEqual({ enabled: false, fps: false, stats: false });
    setDebugToggle("fps", true, st);
    expect(debugState().fps).toBe(false);
    expect(pause().querySelector(".dev-settings")).toBeNull();
  });

  it("?debug=1 turns it on for the tab and ?debug=0 turns it off", () => {
    const st = new Mem();
    expect(initDebug("?debug=1", false, st).enabled).toBe(true);
    expect(initDebug("", false, st).enabled).toBe(true);
    setDebugToggle("stats", true, st);
    expect(initDebug("", false, st).stats).toBe(true);
    expect(pause().querySelector(".dev-settings")).not.toBeNull();
    expect(initDebug("?debug=0", false, st)).toEqual({ enabled: false, fps: false, stats: false });
  });

  it("development builds are always debug", () => {
    expect(initDebug("", true, new Mem()).enabled).toBe(true);
  });
});

describe("frame probe (D14)", () => {
  it("reports per tag the median, p95, maximum, frame maximum and DOM writes per second", () => {
    const p = new FrameProbe();
    for (let i = 0; i < 100; i++) {
      if (i % 10 === 0) p.write();
      p.frame("none", i < 95 ? 0.2 : 2, 16);
    }
    p.frame("catch", 0.9, 48);
    const r = p.report();
    expect(r.none!.frames).toBe(100);
    expect(r.none!.median).toBeCloseTo(0.2);
    expect(r.none!.max).toBe(2);
    expect(r.none!.domWritesPerSec).toBeCloseTo((10 * 1000) / 1600);
    expect(r.catch).toMatchObject({ frames: 1, max: 0.9, maxFrameMs: 48 });
  });
});
