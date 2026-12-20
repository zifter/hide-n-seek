// Foundations in real browsers (redesign-game-ui 1.2a, 1.8, interface v3): one typeface, plain display type,
// every harness screen renders in both languages without errors, swatches fit a 360 px phone.
import { expect, test, type Page } from "@playwright/test";

const SCREENS = ["title", "friends", "settings", "solo", "join", "lobby", "results", "pause", "hud", "reconnecting", "rejoin", "replaced", "failed"];

async function open(page: Page, query: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/?${query}`);
  await expect(page.locator("body[data-ready='1']")).toBeAttached();
  return errors;
}

test("only the Geologica subsets are requested, and only woff2", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", (r) => /\.(woff2?|ttf|otf)(\?|$)/.test(r.url()) && fonts.push(r.url()));
  await open(page, "s=title");
  await page.waitForLoadState("networkidle");
  expect(fonts.length).toBeGreaterThan(0);
  for (const f of fonts) expect(f).toMatch(/geologica-(latin|cyrillic)[^/]*\.woff2/);
  expect(await page.evaluate(() => document.fonts.check('700 64px "Geologica"', "Норки"))).toBe(true);
});

test("the wordmark is set in Geologica 700, sentence case", async ({ page }) => {
  await open(page, "s=title");
  const h = page.locator(".wordmark");
  await expect(h).toHaveCSS("font-weight", "700");
  await expect(h).toHaveCSS("text-transform", "none");
  await expect(h).toHaveCSS("font-family", /Geologica/);
});

for (const lang of ["ru", "en"]) {
  for (const s of SCREENS) {
    test(`${s} renders in ${lang} without errors`, async ({ page }) => {
      const errors = await open(page, `s=${s}&lang=${lang}`);
      expect(errors).toEqual([]);
      await expect(page.locator("#app")).not.toBeEmpty();
    });
  }
}

test.describe("small phone", () => {
  test.use({ viewport: { width: 360, height: 640 } });
  test("the 12 swatches fit without horizontal scroll and are at least 48 px", async ({ page }) => {
    await open(page, "s=join");
    const sw = page.locator(".swatch");
    await expect(sw).toHaveCount(12);
    for (const box of await sw.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
      expect(box.width).toBeGreaterThanOrEqual(48);
      expect(box.right).toBeLessThanOrEqual(360);
    }
    const overflow = await page.evaluate(() => document.querySelector(".screen-wrap")!.scrollWidth - document.querySelector(".screen-wrap")!.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
