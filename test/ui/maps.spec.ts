// Map choice in real browsers (add-map-choice 4.2): the lobby map row for the host and read-only for
// guests, a disabled map with its range and reason, the next map on results, and the solo map
// control, in both languages, on phones (with a notch or a home bar) and on desktop.
import { expect, test, type Page } from "@playwright/test";

type Box = { x: number; y: number; width: number; height: number };
const open = async (page: Page, query: string) => {
  await page.goto(`/?${query}`);
  await expect(page.locator("body[data-ready='1']")).toBeAttached();
};
const boxes = (page: Page, sel: string) => page.locator(`${sel}:visible`).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as Box));

const SIZES = [
  [360, 640, "homebar"],
  [844, 390, "notch"],
  [1440, 900, ""],
] as const;

for (const [w, h, safe] of SIZES) {
  for (const lang of ["ru", "en"] as const) {
    test.describe(`${lang} at ${w}x${h}${safe ? ` (${safe})` : ""}`, () => {
      test.use({ viewport: { width: w, height: h } });
      const q = (s: string) => `${s}&lang=${lang}${safe ? `&safe=${safe}` : ""}`;

      test("the host's map row: every map with its range and «Random», 48 px targets inside the screen, a pick sends setLevel", async ({ page }) => {
        await open(page, q("s=lobby&maps=1"));
        const row = page.locator(".panel-section.maps");
        await row.scrollIntoViewIfNeeded();
        const names = await page.locator(".map-choice .map-name").allTextContents();
        expect(names).toEqual(lang === "ru" ? ["Дом", "Кухня", "Случайная"] : ["House", "Kitchen", "Random"]);
        await expect(page.locator('.map-choice[data-map="grandma-house"] .map-range')).toHaveText(lang === "ru" ? "2–10 игроков" : "2–10 players");
        const safeL = safe === "notch" ? 47 : 0;
        for (const b of await boxes(page, ".map-choice")) {
          expect(b.width).toBeGreaterThanOrEqual(47.9);
          expect(b.height).toBeGreaterThanOrEqual(47.9);
          expect(b.x).toBeGreaterThanOrEqual(safeL - 0.5);
          expect(b.x + b.width).toBeLessThanOrEqual(w - safeL + 0.5);
        }
        await page.locator('.map-choice[data-map="kitchen-pilot"]').click();
        await expect(page.locator('.map-choice[data-map="kitchen-pilot"]')).toHaveAttribute("aria-pressed", "true");
        expect(await page.evaluate(() => (window as unknown as { __harness: { sent?: unknown[] } }).__harness.sent)).toEqual([{ v: 2, t: "setLevel", level: "kitchen-pilot" }]);
      });

      test("a map out of range is disabled and says why; guests see the choice read-only", async ({ page }) => {
        await open(page, q("s=lobby&maps=1&mapReason=range"));
        const kitchen = page.locator('.map-choice[data-map="kitchen-pilot"]');
        await expect(kitchen).toBeDisabled();
        await expect(kitchen).toHaveAttribute("title", lang === "ru" ? "Не для такого числа игроков" : "Not for this many players");
        // The reason is visible on the button itself (no hover on touch screens), inside the screen.
        for (const [reason, text] of [
          ["range", lang === "ru" ? "Кухня: Не для такого числа игроков" : "Kitchen: Not for this many players"],
          ["bots", lang === "ru" ? "Кухня: Боты пока не умеют играть на этой карте" : "Kitchen: Bots can’t play this map yet"],
          ["client_support", lang === "ru" ? "Кухня: Кому-то нужно сначала обновить игру" : "Kitchen: Someone needs to update the game first"],
        ] as const) {
          await open(page, q(`s=lobby&maps=1&mapReason=${reason}`));
          const why = page.locator('.map-why[data-map="kitchen-pilot"]');
          await why.scrollIntoViewIfNeeded();
          await expect(why).toBeVisible();
          await expect(why).toHaveText(text);
          const b = (await boxes(page, '.map-why[data-map="kitchen-pilot"]'))[0]!;
          expect(b.x).toBeGreaterThanOrEqual(-0.5);
          expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
        }
        await open(page, q("s=lobby&maps=1&host=0&next=random"));
        await expect(page.locator(".panel-section.maps button")).toHaveCount(0);
        await expect(page.locator(".panel-section.maps .map-chosen")).toHaveText(lang === "ru" ? "Случайная" : "Random");
      });

      test("results name the next map", async ({ page }) => {
        await open(page, q("s=results&maps=1&next=kitchen-pilot"));
        await expect(page.locator(".panel-section.maps h3")).toHaveText(lang === "ru" ? "Следующая карта: Кухня · Сыграли: Дом" : "Next map: Kitchen · Played: House");
      });

      test("the solo panel's map control: the maps bots can play and «Random», 48 px targets inside the screen", async ({ page }) => {
        await open(page, q("s=solo&maps=1"));
        const buttons = page.locator(".solo-map button");
        await expect(buttons).toHaveCount(3);
        await buttons.last().scrollIntoViewIfNeeded();
        for (const b of await boxes(page, ".solo-map button")) {
          expect(b.width).toBeGreaterThanOrEqual(47.9);
          expect(b.height).toBeGreaterThanOrEqual(47.9);
          expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
        }
        await buttons.nth(2).click();
        await expect(buttons.nth(2)).toHaveAttribute("aria-pressed", "true");
      });
    });
  }
}

test("without a second map nothing changes: no map row in the lobby, no map control in solo", async ({ page }) => {
  await open(page, "s=lobby");
  await expect(page.locator(".panel-section.maps")).toHaveCount(0);
  await open(page, "s=solo");
  await expect(page.locator(".solo-map")).toHaveCount(0);
});
