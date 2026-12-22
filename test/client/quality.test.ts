import { afterEach, describe, expect, it } from "vitest";
import { AUTO_STEPS, AutoQuality, type QualityStep } from "../../src/client/scene/quality";
import { loadSettings } from "../../src/client/settings";

/** Runs `auto` for `seconds` with frame times that depend on the current step. */
function run(auto: AutoQuality, seconds: number, ms: (s: QualityStep) => number): QualityStep[] {
  const steps: QualityStep[] = [];
  for (let t = 0; t < seconds * 1000; ) {
    const dt = ms(auto.step);
    t += dt;
    const s = auto.frame(dt);
    if (s) steps.push(s);
  }
  return steps;
}

describe("Auto quality", () => {
  it("starts at High on a desktop and at Medium on a phone", () => {
    expect(new AutoQuality(false).step.quality).toBe("high");
    expect(new AutoQuality(true).step.quality).toBe("medium");
  });

  it("stays where it is at 60 fps, with single long frames and gaps", () => {
    const auto = new AutoQuality(true);
    let n = 0;
    expect(run(auto, 60, () => (n++ % 50 === 0 ? 90 : n % 301 === 0 ? 5000 : 16.7))).toEqual([]);
  });

  it("steps down until frames are fast enough, then stays", () => {
    const auto = new AutoQuality(false);
    const cost = { high: 45, medium: 28, low: 15 };
    expect(run(auto, 60, (s) => cost[s.quality]).map((s) => s.quality)).toEqual(["medium", "low"]);
  });

  it("goes back to its start when stepping down does not help", () => {
    const auto = new AutoQuality(true);
    const steps = run(auto, 90, () => 33.3);
    expect(steps.at(-1)).toEqual(AUTO_STEPS[1]);
    expect(run(auto, 60, () => 33.3)).toEqual([]);
  });

  it("keeps a small gain that reaches 30 fps", () => {
    const auto = new AutoQuality(true);
    run(auto, 90, (s) => (s.scale < 0.7 ? 32 : 35));
    expect(auto.step).toEqual(AUTO_STEPS.at(-1));
  });

  it("keeps the last step on a phone that is slow but faster there", () => {
    const auto = new AutoQuality(true);
    run(auto, 90, (s) => (s.quality === "medium" ? 60 : 40 * s.scale));
    expect(auto.step).toEqual(AUTO_STEPS.at(-1));
  });
});

describe("graphics setting", () => {
  const store = new Map<string, string>();
  const g = globalThis as { localStorage?: unknown };
  const before = g.localStorage;
  const use = (saved?: object) => {
    store.clear();
    if (saved) store.set("nooks:settings", JSON.stringify(saved));
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null } });
  };
  afterEach(() => Object.defineProperty(globalThis, "localStorage", { configurable: true, value: before }));

  it("is Auto by default and for unknown values, and keeps a saved level", () => {
    use();
    expect(loadSettings().quality).toBe("auto");
    use({ quality: "ultra" });
    expect(loadSettings().quality).toBe("auto");
    use({ quality: "low" });
    expect(loadSettings().quality).toBe("low");
  });
});
