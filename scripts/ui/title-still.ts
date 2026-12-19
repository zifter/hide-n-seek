// `npx tsx scripts/ui/title-still.ts --url http://localhost:5173` (redesign-game-ui D12a): renders
// the dressed kitchen from a running dev server in headless Chromium, as the champion sees it when
// seeking starts, hides the HUD, and writes WebP title stills (1600x900 and 800x450) plus their
// provenance to public/ui/. Encoding happens in the page (canvas.toDataURL("image/webp")), so no
// image tool is needed. Run it again whenever the level or its art changes (CI checks staleness).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { stillKey } from "./title-still-key";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const url = arg("--url", "http://localhost:5173");
const out = join(ROOT, "public/ui");

const browser = await chromium.launch({ args: ["--use-angle=metal", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, locale: "ru-RU" });
await page.goto(url);
await page.getByRole("button", { name: /Репетиция|Rehearse/ }).click();
await page.getByRole("button", { name: /^(Кот|Cat)/ }).first().click();
await page.getByRole("button", { name: /Начать репетицию|Start rehearsal/ }).click();
// Art ready, then seeking (the champion's view of the whole kitchen).
await page.waitForFunction("!!window.__nooks?.current?.game && String(window.__nooks.current.game.stats().art) === 'ready'", null, { timeout: 120_000 });
await page.waitForTimeout(31_500);
await page.addStyleTag({ content: ".hud,.touch,.hiding-shop,.conn,.panel-layer,.pause-layer{visibility:hidden!important}" });
// Name labels are 3D sprites: hide them too, so the still shows the set, not the contestants' names.
// The game re-shows labels each frame, so their sprite materials are made fully transparent instead.
await page.evaluate("window.__nooks.current.game.parts.scene.traverse((o) => { if (o.isSprite && o.material) o.material.opacity = 0; })");
await page.waitForTimeout(500);
const png = (await page.screenshot()).toString("base64");
// A string, so the TypeScript runner's helpers never leak into the page.
const webp = (await page.evaluate(`(async () => {
  const img = new Image();
  img.src = "data:image/png;base64,${png}";
  await img.decode();
  const enc = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/webp", 0.8).split(",")[1];
  };
  return { big: enc(1600, 900), small: enc(800, 450) };
})()`)) as { big: string; small: string };
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "title-1600.webp"), Buffer.from(webp.big, "base64"));
writeFileSync(join(out, "title-800.webp"), Buffer.from(webp.small, "base64"));
const key = stillKey(ROOT);
writeFileSync(join(out, "title-still.json"), `${JSON.stringify({ ...key, generatedBy: "scripts/ui/title-still.ts", license: "Generated in this repository from the level's CC0 art (MIT)" }, null, 2)}\n`);
await browser.close();
console.log("title stills written", key, readFileSync(join(out, "title-1600.webp")).byteLength, readFileSync(join(out, "title-800.webp")).byteLength);
