// Menus in real browsers (redesign-game-ui 2.8): keyboard and focus, long names, safe areas.
import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, query: string) => {
  await page.goto(`/?${query}`);
  await expect(page.locator("body[data-ready='1']")).toBeAttached();
};
const focusVisible = (page: Page) => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== "none" || getComputedStyle(document.activeElement!).boxShadow !== "none");

test("keyboard only: Tab reaches every title control with a visible focus; Enter opens settings, Esc closes and restores focus", async ({ page, browserName }) => {
  await open(page, "s=title");
  // Desktop Safari's default skips buttons on Tab (a system preference), so the cycle runs in Chromium.
  if (browserName !== "webkit") {
  const labels: string[] = [];
  // One full Tab cycle (the browser passes through its own UI once, where the page has no focus).
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement === document.body)) continue;
    labels.push(await page.evaluate(() => (document.activeElement as HTMLElement).getAttribute("aria-label") ?? document.activeElement!.textContent ?? ""));
    expect(await focusVisible(page)).toBe(true);
  }
  expect(new Set(labels)).toEqual(new Set(["English", "Настройки", "Играть с друзьями", "Тренировка с ботами"]));
  }
  await page.locator(".title-foot button", { hasText: "Настройки" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".settings-overlay")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-overlay")).toHaveCount(0);
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).textContent)).toBe("Настройки");
});

test("keyboard only: typing a code fills the cells in order and Enter joins", async ({ page }) => {
  await open(page, "s=friends");
  await page.locator(".code-cell").first().focus();
  await page.keyboard.type("krqv");
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as unknown as { __harness: { joined?: string } }).__harness.joined)).toBe("KRQV");
});

for (const lang of ["ru", "en"]) {
  // Results are redesigned in task 4.1 and join this list then.
  for (const s of ["lobby", "join", "friends", "settings", "hud", "results"]) {
    test(`long names in ${lang} do not overflow on ${s}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await open(page, `s=${s}&lang=${lang}&long=1`);
      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("li, button, .chip, .mark, .panel")].filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className}: ${e.textContent}`),
      );
      expect(overflowing).toEqual([]);
    });
  }
}

test.describe("phone in landscape with a notch", () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test("title controls stay inside the safe area and touch targets are at least 48 px", async ({ page }) => {
    await open(page, "s=title&safe=notch");
    for (const sel of [".title-main", ".title-foot"]) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(47);
      expect(b.x + b.width).toBeLessThanOrEqual(844 - 47);
    }
    for (const b of await page.locator("button:visible").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
      // Sub-pixel layout (borders) can land a hair under 48: compare at a tenth of a pixel.
      expect(b.width).toBeGreaterThanOrEqual(47.9);
      expect(b.height).toBeGreaterThanOrEqual(47.9);
    }
  });
});
