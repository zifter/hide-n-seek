// `npm run ui:shots -- --out <dir>` (redesign-game-ui 4.3): screenshots of every UI harness screen
// in Russian and English at 360x640, 390x844, 844x390 and 1440x900, including the long-name case.
// Not run in CI; the files go outside the repository (PR review).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const out = arg("--out", "/tmp/nooks-ui-shots").replace(/\/$/, "");
const SCREENS = ["title", "friends", "settings", "solo", "join", "lobby", "hud", "hiding", "results", "pause", "reconnecting", "rejoin", "replaced", "failed"];
const VIEWPORTS: [string, number, number, number][] = [["360x640", 360, 640, 2], ["390x844", 390, 844, 2], ["844x390", 844, 390, 2], ["1440x900", 1440, 900, 1]];

const server = await createServer({ configFile: fileURLToPath(new URL("../test/ui-harness/vite.config.ts", import.meta.url)), server: { port: 5398, strictPort: true } });
await server.listen();
const browser = await chromium.launch();
mkdirSync(out, { recursive: true });
let n = 0;
for (const lang of ["ru", "en"]) {
  for (const [tag, width, height, dpr] of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
    for (const s of SCREENS) {
      for (const long of [false, true]) {
        if (long && !["lobby", "results", "hud", "join"].includes(s)) continue;
        // Phones play with the touch layer on (the HUD then has no key tiles).
        const touch = (s === "hud" || s === "hiding") && tag !== "1440x900" ? "&touch=1" : "";
        // "hiding": the cat's countdown with the hiding shop (the HUD screen in its hiding phase).
        const screen = s === "hiding" ? "hud&phase=hiding" : s;
        await page.goto(`http://localhost:5398/?s=${screen}&lang=${lang}${long ? "&long=1" : ""}${touch}`);
        await page.waitForSelector("body[data-ready='1']");
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${out}/${lang}-${s}${long ? "-long" : ""}-${tag}.png` });
        n++;
      }
    }
    await page.close();
  }
}
await browser.close();
await server.close();
console.log(`${n} screenshots in ${out}`);
