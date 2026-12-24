// Pictures and films of the characters:
//   node characters.mjs                      the reference pictures in design/assets
//   node characters.mjs --shots shots.json   [{ out, width, height, shot, film: seconds }], see src/stage.ts
import { build } from "esbuild";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const bundle = await build({
  entryPoints: ["src/stage.ts"],
  bundle: true,
  write: false,
  logLevel: "error",
});
const html = await readFile("workbench.html");
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  try {
    if (path === "/stage.js") {
      res.setHeader("content-type", "application/javascript");
      res.end(bundle.outputFiles[0].contents);
    } else if (path === "/") {
      res.setHeader("content-type", "text/html");
      res.end(html);
    } else if (path.startsWith("/file/")) {
      res.end(await readFile(path.slice(5)));
    } else res.end(await readFile("../public" + path));
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
const at = process.argv.indexOf("--shots");
const shots = JSON.parse(await readFile(process.argv[at + 1], "utf8"));
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const page = await browser.newPage();
  page.on("console", (m) => m.type() === "error" && console.log(m.text()));
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.ready);
  for (const { out, width = 700, height = 800, shot } of shots) {
    await page.setViewportSize({ width, height });
    const bytes = await page.evaluate(async (s) => {
      window.engine.resize();
      await window.take(s);
      return document.querySelector("canvas").toDataURL("image/png").split(",")[1];
    }, shot);
    await mkdir(dirname(resolve(out)), { recursive: true });
    await writeFile(out, Buffer.from(bytes, "base64"));
  }
} finally {
  await browser.close();
  server.close();
}
