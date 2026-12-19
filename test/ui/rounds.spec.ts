// Round moments in real browsers (redesign-game-ui 3.8, D7): cost under CPU throttling, animation
// slots, reduced motion.
import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, query: string) => {
  await page.goto(`/?${query}`);
  await expect(page.locator("body[data-ready='1']")).toBeAttached();
};

test("a catch starburst with confetti and two overlapping catches under 4x CPU throttling: little interface work, no long frame, at most 16 animations", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "CPU throttling needs the Chrome DevTools protocol");
  await open(page, "s=moments");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const r = (await page.evaluate(`(async () => {
    const m = window.__harness.moments;
    const frames = [];
    let last = performance.now();
    let maxAnims = 0;
    let run = true;
    const loop = () => { const n = performance.now(); frames.push(n - last); last = n; maxAnims = Math.max(maxAnims, document.getAnimations().length); if (run) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await new Promise((r) => setTimeout(r, 200));
    const setup = [];
    for (const names of [["Пуговка"], ["Max"], ["Лёля"]]) {
      const t0 = performance.now();
      m.starburst(names, true);
      setup.push(performance.now() - t0);
      await new Promise((r) => setTimeout(r, 150));
    }
    await new Promise((r) => setTimeout(r, 1000));
    run = false;
    return { setup, maxFrame: Math.max(...frames.slice(1)), maxAnims };
  })()`)) as { setup: number[]; maxFrame: number; maxAnims: number };
  // A regression guard, not the budget itself (that is measured on the reference phones, task
  // 3.9): CI machines differ, so the median setup under 4x throttling must stay within the p95
  // budget scaled by 4 (2.0 ms x 4 = 8 ms).
  const sorted = [...r.setup].sort((a, b) => a - b);
  expect(sorted[1]!).toBeLessThanOrEqual(8);
  expect(r.maxFrame).toBeLessThan(50);
  expect(r.maxAnims).toBeLessThanOrEqual(16);
});

test("the title animates at most 20 elements", async ({ page }) => {
  await open(page, "s=title");
  expect(await page.evaluate(() => document.getAnimations().length)).toBeLessThanOrEqual(20);
});

for (const how of ["system", "setting"]) {
  test(`reduced motion (${how}): only short opacity crossfades, no confetti`, async ({ page }) => {
    if (how === "system") await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, `s=moments${how === "setting" ? "&rm=1" : ""}`);
    const seen = (await page.evaluate(`(() => {
      const m = window.__harness.moments;
      const out = [];
      const grab = () => { for (const a of document.getAnimations()) { const e = a.effect; out.push({ d: e.getTiming().duration, props: e.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p))) }); } };
      m.reveal("hider", false); grab();
      m.banner("moment.seek", "magenta", true); grab();
      m.starburst(["Пуговка"], false); grab();
      m.roundEnd("results.cheese", () => {}); grab();
      return { out, confetti: document.querySelectorAll(".confetti-piece").length };
    })()`)) as { out: { d: number; props: string[] }[]; confetti: number };
    expect(seen.confetti).toBe(0);
    for (const a of seen.out) {
      expect(a.d).toBeLessThanOrEqual(150);
      expect(a.props.every((p) => p === "opacity")).toBe(true);
    }
  });
}
