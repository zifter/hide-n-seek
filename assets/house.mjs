// Reference images of house models in the game's own light:
//   npm --prefix assets run house -- furniture/armchair [prop/crate ...] [--out DIR] [--view yaw,pitch,distance[,x,y,z] ...]
// Without --view it writes the four views that the asset check wants to design/assets/<id>/.
import { build } from "esbuild";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, normalize } from "node:path";

const args = process.argv.slice(2);
const views = [],
  models = [];
let out = null;
while (args.length) {
  const a = args.shift();
  if (a === "--view") views.push(args.shift());
  else if (a === "--out") out = args.shift();
  else models.push(a);
}
const bundle = await build({
  entryPoints: ["src/house.ts"],
  bundle: true,
  write: false,
  format: "esm",
  outdir: "/",
  nodePaths: ["node_modules"],
  // One Babylon for the game's modules and for this page.
  alias: {
    "@babylonjs/core": "./node_modules/@babylonjs/core",
    "@babylonjs/loaders": "./node_modules/@babylonjs/loaders",
  },
  define: { "import.meta.env.DEV": "true", "import.meta.env.PROD": "false" },
  // The alias hides which modules Babylon lists as having side effects.
  ignoreAnnotations: true,
});
const page =
  '<!doctype html><style>*{margin:0}canvas{display:block;width:960px;height:720px}</style><canvas></canvas><script type="module" src="/house.js"></script>';
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/") res.setHeader("content-type", "text/html").end(page);
    else if (req.url === "/house.js")
      res
        .setHeader("content-type", "text/javascript")
        .end(bundle.outputFiles[0].contents);
    else res.end(await readFile(join("../public", normalize(req.url))));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  args:
    process.platform === "darwin"
      ? ["--use-angle=metal"]
      : ["--enable-unsafe-swiftshader"],
});
try {
  const tab = await browser.newPage({ viewport: { width: 960, height: 720 } });
  tab.on(
    "console",
    (m) =>
      ["error", "warning"].includes(m.type()) &&
      console.log(m.text().slice(0, 400)),
  );
  tab.on("pageerror", console.error);
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => window.ready, null, { timeout: 20000 });
  for (const model of models) {
    const id = basename(model),
      dir = out ?? "../design/assets/" + id;
    await mkdir(dir, { recursive: true });
    await tab.evaluate((f) => window.show(f), model + ".glb");
    // Room shells have one level of detail.
    const standard = ["front", "three-quarter", "close-up", "lod1"].slice(
      0,
      model.startsWith("room/") ? 3 : 4,
    );
    for (const [i, view] of (views.length ? views : standard).entries()) {
      const name = views.length
        ? `${id}-${/^[a-z]/.test(view) ? view : i}`
        : view;
      await writeFile(
        join(dir, name + ".webp"),
        Buffer.from(await tab.evaluate((v) => window.pose(v), view), "base64"),
      );
    }
    console.log(id, "->", dir);
  }
} finally {
  await browser.close();
  server.close();
}
