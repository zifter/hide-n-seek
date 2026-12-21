import { build } from "esbuild";
import { chromium } from "playwright";
import validator from "gltf-validator";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const bundle = await build({
  entryPoints: ["src/apartment.ts"],
  bundle: true,
  write: false,
});
const html = await readFile("workbench.html");
const catalog = {};
const server = createServer(async (req, res) => {
  if (req.url === "/stage.js") {
    res.setHeader("content-type", "application/javascript");
    res.end(bundle.outputFiles[0].contents);
  } else if (req.url.startsWith("/asset/")) {
    const name = req.url.slice(7);
    if (!/^[a-z-]+$/.test(name)) return res.writeHead(400).end();
    for (const kind of ["room", "furniture", "prop"])
      try {
        return res.end(
          await readFile("../public/assets/" + kind + "/" + name + ".glb"),
        );
      } catch {}
    res.writeHead(404).end();
  } else {
    res.setHeader("content-type", "text/html");
    res.end(html);
  }
});
const serve = process.argv.includes("--serve");
server.listen(serve ? 4175 : 0, "127.0.0.1", async () => {
  const url = "http://127.0.0.1:" + server.address().port + "/workbench.html";
  if (serve) return console.log(url + "?asset=overview");
  const browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 550));
    });
    page.on("pageerror", console.error);
    await page.goto(url);
    Object.assign(catalog, await page.evaluate(() => window.catalog));
    const selected = process.argv.slice(2);
    for (const id of selected.length
      ? selected
      : [...Object.keys(catalog), "overview"]) {
      if (id !== "overview" && !Object.hasOwn(catalog, id))
        throw Error("Unknown model " + id);
      const dir = "../design/assets/" + id,
        kind = catalog[id],
        output = "../public/assets/" + kind;
      await mkdir(dir, { recursive: true });
      await page.evaluate((id) => window.show(id), id);
      if (kind) {
        await mkdir(output, { recursive: true });
        const download = page.waitForEvent("download");
        await page.click("a");
        const path = output + "/" + id + ".glb";
        await (await download).saveAs(path);
        const data = await readFile(path);
        const report = await validator.validateBytes(data);
        console.log(id, data.length);
        if (report.issues.numErrors || report.issues.numWarnings)
          throw Error(
            JSON.stringify(
              report.issues.messages.filter((i) => i.severity <= 1).slice(0, 5),
            ),
          );
      }
      for (const view of kind
        ? [
            "front",
            "three-quarter",
            "close-up",
            ...(kind === "room" ? [] : ["lod1"]),
          ]
        : ["overview", "living", "hall", "kitchen", "mouse", "collision"]) {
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
    }
  } finally {
    await browser.close();
    server.close();
  }
});
