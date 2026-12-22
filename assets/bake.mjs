import { build } from "esbuild";
import validator from "gltf-validator";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const clips = execFileSync(
  "blender",
  [
    "-b",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "-P",
    "blender/performance.py",
  ],
  { encoding: "utf8" },
)
  .split("\n")
  .filter((line) => line.startsWith("CLIPS "))
  .map((line) => JSON.parse(line.slice(6)));
if (clips.length !== 2) throw Error("Missing Blender actions");
const bundle = await build({
  define: { BLENDER_ACTIONS: JSON.stringify(clips) },
  entryPoints: ["src/stage.ts"],
  bundle: true,
  write: false,
});
const html = await readFile("workbench.html");
const server = createServer((req, res) => {
  if (req.url === "/stage.js") {
    res.setHeader("content-type", "application/javascript");
    res.end(bundle.outputFiles[0].contents);
  } else {
    res.setHeader("content-type", "text/html");
    res.end(html);
  }
});
const serve = process.argv.includes("--serve");
server.listen(serve ? 4174 : 0, "127.0.0.1", async () => {
  const url =
    "http://127.0.0.1:" + server.address().port + "/workbench.html?asset=";
  if (serve) return console.log(url + "mouse", url + "cat");
  const browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    for (const id of ["cat", "mouse"]) {
      const page = await browser.newPage({
        viewport: { width: 1000, height: 1000 },
      });
      page.on("console", (m) => {
        if (m.type() !== "warning") console.log(m.text().slice(0, 600));
      });
      page.on("pageerror", console.error);
      await page.goto(url + id);
      await page.waitForFunction(() => window.ready || window.failed);
      if (await page.evaluate(() => window.failed)) throw Error("Stage failed");
      const dir = "../design/assets/" + id,
        output = "../public/assets/character";
      await mkdir(dir, { recursive: true });
      await mkdir(output, { recursive: true });
      const download = page.waitForEvent("download");
      await page.click("a");
      await (await download).saveAs(output + "/" + id + ".glb");
      const report = await validator.validateBytes(
        await readFile(output + "/" + id + ".glb"),
      );
      if (report.issues.numErrors || report.issues.numWarnings)
        throw Error(
          JSON.stringify(
            report.issues.messages.filter((i) => i.severity <= 1).slice(0, 5),
          ),
        );
      for (const view of [
        "front",
        "three-quarter",
        "close-up",
        "rear",
        "lod1",
        "idle",
        "run",
        "walk",
        "jump",
        "action",
        ...(id === "mouse"
          ? ["transform", "revert", "carry", "carryIdle"]
          : []),
      ]) {
        const bytes = await page.evaluate(async (v) => {
          await window.pose(v);
          return document
            .querySelector("canvas")
            .toDataURL("image/webp", 0.94)
            .split(",")[1];
        }, view);
        await writeFile(
          dir + "/" + view + ".webp",
          Buffer.from(bytes, "base64"),
        );
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
});
