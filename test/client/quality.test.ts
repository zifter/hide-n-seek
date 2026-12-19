import { describe, expect, it } from "vitest";
import { AUTO, AutoQuality, initialLevel, QUALITY } from "../../src/client/art/quality";
import { loadSettings, saveSettings, DEFAULT_SETTINGS } from "../../src/client/settings";

/** Feeds frames of `ms` for `durationMs` starting at `t`; returns the steps taken. */
function feed(q: AutoQuality, t: number, durationMs: number, ms: number | ((t: number) => number)): { t: number; steps: string[] } {
  const steps: string[] = [];
  const end = t + durationMs;
  while (t < end) {
    const f = typeof ms === "number" ? ms : ms(t);
    t += f;
    const s = q.frame(t, f);
    if (s) steps.push(s);
  }
  return { t, steps };
}

describe("quality settings and Auto (rich-house-art D8)", () => {
  it("starts at Medium on phones and High on desktops", () => {
    expect(initialLevel("auto", true)).toBe("medium");
    expect(initialLevel("auto", false)).toBe("high");
    expect(initialLevel("low", false)).toBe("low");
  });

  it("the table matches the design", () => {
    expect(QUALITY.low).toMatchObject({ renderScale: 0.75, shadows: "none", aa: "none", clutterDistance: 8 });
    expect(QUALITY.medium).toMatchObject({ shadows: "static", shadowMapSize: 1024, aa: "fxaa", maxDpr: 1.5, clutterDistance: 14 });
    expect(QUALITY.high).toMatchObject({ shadows: "dynamic", shadowMapSize: 2048, aa: "msaa", pointLights: 4, maxDpr: 2, clutterDistance: 25 });
  });

  it("steps down after a sustained drop below 30 fps (median frame time over 5 s)", () => {
    const q = new AutoQuality("high", 0);
    const r = feed(q, 0, AUTO.graceMs + AUTO.windowMs + 500, 40);
    expect(r.steps).toEqual(["medium"]);
  });

  it("does not step down for a 2 s spike", () => {
    const q = new AutoQuality("high", 0);
    const r = feed(q, 0, 20_000, (t) => (t > 8_000 && t < 10_000 ? 60 : 16));
    expect(r.steps).toEqual([]);
  });

  it("skips the first 3 s after loading", () => {
    const q = new AutoQuality("high", 0);
    expect(feed(q, 0, 2_900, 100).steps).toEqual([]);
  });

  it("steps down at most twice per session and never steps up", () => {
    const q = new AutoQuality("high", 0);
    const r = feed(q, 0, 60_000, 50);
    expect(r.steps).toEqual(["medium", "low"]);
    expect(feed(q, r.t, 30_000, 5).steps).toEqual([]);
    expect(q.level).toBe("low");
  });

  it("a fixed quality never steps", () => {
    const q = new AutoQuality("medium", 0, false);
    expect(feed(q, 0, 30_000, 80).steps).toEqual([]);
  });

  it("stores the setting", () => {
    const store = new Map<string, string>();
    const s = { ...DEFAULT_SETTINGS, quality: "low" as const };
    saveSettings(s, { setItem: (k, v) => store.set(k, v) });
    expect(loadSettings({ getItem: (k) => store.get(k) ?? null }).quality).toBe("low");
    expect(loadSettings({ getItem: () => JSON.stringify({ quality: "ultra" }) }).quality).toBe("auto");
  });
});
