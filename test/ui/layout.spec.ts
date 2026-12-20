// Round layout and touch targets in real browsers (redesign-game-ui D3, D6, D15, review of 9138752):
// the touch layer per role inside a simulated notch with no HUD zone over a control, the cat's
// countdown beside the hiding shop, and 48 px targets on the phone menus.
import { expect, test, type Page } from "@playwright/test";

type Box = { x: number; y: number; width: number; height: number };
const open = async (page: Page, query: string) => {
  await page.goto(`/?${query}`);
  await expect(page.locator("body[data-ready='1']")).toBeAttached();
};
const boxes = (page: Page, sel: string) => page.locator(`${sel}:visible`).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as Box));
const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

for (const [w, h] of [[640, 360], [844, 390]] as const) {
  test.describe(`phone ${w}x${h} in landscape with a notch`, () => {
    test.use({ viewport: { width: w, height: h } });
    for (const role of ["hider", "seeker", "ghost"]) {
      test(`${role}: touch controls are at least 48 px, inside the safe area, and no HUD zone covers one`, async ({ page }) => {
        await open(page, `s=hud&touch=1&safe=notch&role=${role}`);
        const controls = [...(await boxes(page, ".tbtn")), ...(await boxes(page, ".joy-base"))];
        expect(controls.length).toBeGreaterThanOrEqual(role === "ghost" ? 5 : 4);
        for (const b of await boxes(page, ".tbtn")) {
          expect(b.width).toBeGreaterThanOrEqual(47.9);
          expect(b.height).toBeGreaterThanOrEqual(47.9);
          expect(b.x).toBeGreaterThanOrEqual(47);
          expect(b.x + b.width).toBeLessThanOrEqual(w - 47);
        }
        const zones = await boxes(page, ".hud-tl, .hud-tc, .hud-tr, .hud-hint");
        expect(zones.length).toBeGreaterThanOrEqual(3);
        for (const z of zones) {
          expect(z.x).toBeGreaterThanOrEqual(47);
          for (const c of controls) expect(overlap(z, c), JSON.stringify({ z, c })).toBe(false);
        }
      });
    }
  });
}

for (const [w, h] of [[640, 360], [844, 390], [1440, 900]] as const) {
  test(`hiding at ${w}x${h}: the cat's countdown and the shop never overlap`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const touch = w < 900;
    await open(page, `s=hud&phase=hiding${touch ? "&touch=1&safe=notch" : ""}`);
    const shop = (await boxes(page, ".hiding-shop"))[0]!;
    expect(shop).toBeTruthy();
    const parts = await boxes(page, ".backstage-title, .backstage-secs, .backstage-hint");
    expect(parts).toHaveLength(3);
    for (const p of parts) {
      expect(overlap(p, shop), JSON.stringify({ p, shop })).toBe(false);
      expect(p.x).toBeGreaterThanOrEqual(0);
    }
    await expect(page.locator(".hiding-shop .shop > .caption")).toHaveText("Покупки работают в этом раунде");
    if (touch) {
      // The pause button stays reachable above the shop; the idle stick is hidden while it is dark.
      const pause = (await boxes(page, ".tbtn-pause"))[0]!;
      expect(overlap(pause, shop), JSON.stringify({ pause, shop })).toBe(false);
      await expect(page.locator(".joy-base")).toBeHidden();
      for (const p of parts) expect(p.x).toBeGreaterThanOrEqual(47);
    }
  });
}

for (const [w, h] of [[360, 640], [640, 360], [844, 390]] as const) {
  for (const s of ["solo", "settings", "results", "pause", "lobby"]) {
    test(`${s} at ${w}x${h}: every visible button is at least 48 by 48`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, `s=${s}`);
      const small = (await boxes(page, "button")).filter((b) => b.width < 47.9 || b.height < 47.9);
      expect(small).toEqual([]);
    });
  }
}

// Review of 933d275: wide touch screens (a phone held sideways at 932x430, a tablet at 1024x768)
// with a notch. The hiding shop must stay inside the screen below Pause, and a tap on Pause must
// reach Pause, never a Buy button.
for (const [w, h] of [[932, 430], [1024, 768]] as const) {
  test(`hiding on touch at ${w}x${h}: the shop stays on screen below Pause, and a tap on Pause hits Pause`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, "s=hud&phase=hiding&touch=1&safe=notch");
    const shop = (await boxes(page, ".hiding-shop"))[0]!;
    const pause = (await boxes(page, ".tbtn-pause"))[0]!;
    expect(shop.y).toBeGreaterThanOrEqual(pause.y + pause.height);
    expect(shop.y + shop.height).toBeLessThanOrEqual(h);
    expect(overlap(shop, pause)).toBe(false);
    const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.closest("button")?.className ?? "", [pause.x + pause.width / 2, pause.y + pause.height / 2]);
    expect(hit).toContain("tbtn-pause");
    // Playwright's click fails if anything else would receive it.
    await page.locator(".tbtn-pause").click({ timeout: 2000 });
    for (const p of await boxes(page, ".backstage-title, .backstage-secs, .backstage-hint")) expect(overlap(p, shop)).toBe(false);
  });
}

// The ghost's real prompt (and the prank cooldown line), in both languages, with no contextual
// hint and with one: the prompt stays between the stick and the action cluster.
for (const [w, h] of [[640, 360], [844, 390], [932, 430]] as const) {
  for (const lang of ["ru", "en"]) {
    for (const hint of ["none", "prank"]) {
      test(`ghost prompt (${hint}) in ${lang} at ${w}x${h} with a notch overlaps no control`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await open(page, `s=hud&touch=1&safe=notch&role=ghost&lang=${lang}&hint=${hint}`);
        const prompt = (await boxes(page, ".hud-hint"))[0]!;
        expect(prompt, "the prompt shows").toBeTruthy();
        const text = await page.locator(".hud-hint").textContent();
        if (hint === "none") expect(text).toBe(lang === "ru" ? "Ты призрак. Роняй вещи рядом с котом" : "You’re a ghost. Knock things over near the cat");
        for (const c of [...(await boxes(page, ".tbtn")), ...(await boxes(page, ".joy-base"))]) expect(overlap(prompt, c), JSON.stringify({ prompt, c })).toBe(false);
        expect(prompt.y + prompt.height).toBeLessThanOrEqual(h);
      });
    }
  }
}
