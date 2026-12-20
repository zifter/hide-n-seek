// `npx tsx scripts/ui/title-still.ts --url http://localhost:5173` (redesign-game-ui D12a, interface
// v3): renders the dressed kitchen from a running dev server in headless Chromium, from a mouse's
// height with the bot cat seeking on the right, hides the HUD, and writes WebP title stills (1600x900 and 800x450) plus their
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
await page.getByRole("button", { name: /Тренировка с ботами|Practice with bots/ }).click();
await page.getByRole("button", { name: /^(Мышь|Mouse)$/ }).first().click();
await page.getByRole("button", { name: /^(Начать|Start)$/ }).click();
// Art ready, then seeking: the bot cat is out with its net.
await page.waitForFunction("!!window.__nooks?.current?.game && String(window.__nooks.current.game.stats().art) === 'ready'", null, { timeout: 120_000 });
await page.waitForFunction("window.__nooks.current.game.room?.phase === 'seeking'", null, { timeout: 60_000 });
await page.waitForTimeout(2_500);
await page.addStyleTag({ content: ".hud,.touch,.hiding-shop,.conn,.panel-layer,.pause-layer,.moments{visibility:hidden!important}" });
// Interface v3 title: the house from a mouse's height, the cat with its net on the right third
// (the menu column covers the left). The dev-only photo camera follows the bot cat from eight
// directions; the frame with the most of the cat's ginger in the right half wins (a table leg in
// front of it loses). Name labels are 3D sprites: made fully transparent.
await page.evaluate(`(() => {
  const g = window.__nooks.current.game;
  const cat = [...g.remotes.values()].find((r) => r.avatar.kind === "seeker");
  window.__titleAngle = 0;
  const loop = () => {
    const m = cat && cat.buf.sample(performance.now());
    const a = window.__titleAngle;
    // Camera 2.8 m from the cat at the mouse's eye height, aimed 1.1 m to its left on screen.
    if (m) g.photo = { pos: [m.x + Math.sin(a) * 2.8, 0.22, m.z + Math.cos(a) * 2.8], target: [m.x - Math.cos(a) * 1.1, 0.55, m.z + Math.sin(a) * 1.1] };
    g.parts.scene.traverse((o) => { if (o.isSprite && o.material) o.material.opacity = 0; });
    requestAnimationFrame(loop);
  };
  loop();
})()`);
// Scores a frame: pixels of the cat's ginger (not the redder counters) in the right half.
const gingerScore = async (shot: string): Promise<number> => {
  return (await page.evaluate(`(async () => {
    const img = new Image();
    img.src = "data:image/png;base64,${shot}";
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 160; c.height = 90;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, 160, 90);
    const d = x.getImageData(80, 0, 80, 90).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 205 && d[i + 1] > 105 && d[i + 1] < 150 && d[i + 2] < 75) n++;
    return n;
  })()`)) as number;
};
// The cat keeps moving, so the best frame itself is kept (three passes of eight directions).
let best = { png: "", score: -1 };
for (let k = 0; k < 24; k++) {
  await page.evaluate(`window.__titleAngle = ${((k % 8) / 8) * Math.PI * 2}`);
  await page.waitForTimeout(350);
  const shot = (await page.screenshot()).toString("base64");
  const score = await gingerScore(shot);
  if (score > best.score) best = { png: shot, score };
}
const png = best.png;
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
