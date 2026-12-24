// Pictures of the characters, under the light of the game's rooms:
//   node characters.mjs [cat] [mouse]        checks the files and takes the reference pictures in design/assets
//   node characters.mjs --shots shots.json   [{ out, width, height, shot }], see src/stage.ts
import { build } from "esbuild";
import validator from "gltf-validator";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/** What each picture shows: the moments of a clip are in seconds. */
const VIEWS = {
  front: { yaw: 0 },
  "three-quarter": { yaw: 35 },
  rear: { yaw: 155 },
  "close-up": { yaw: 20, close: true },
  lod1: { yaw: 35, lod: 1 },
  idle: { yaw: 25, clip: "idle", time: 2.2 },
  walk: { yaw: 70, clip: "walk", time: 0.1 },
  run: { yaw: 70, clip: "run", time: 0.06 },
  jump: { yaw: 50, clip: "jump", time: 0.3 },
};
/** The net of the cat is on its right: from the other side it does not hide the face. */
const OWN = {
  cat: { action: { yaw: 30, clip: "catch", time: 0.4 } },
  mouse: {
    action: { yaw: 20, clip: "caught", time: 0.2 },
    transform: { yaw: 30, clip: "transform", time: 0.15 },
    revert: { yaw: 30, clip: "revert", time: 0.15 },
    carry: { yaw: 60, clip: "carry", time: 0.1 },
    carryIdle: { yaw: 25, clip: "carryIdle", time: 0.5 },
  },
};
const SIZE = { cat: { far: 3.9, at: 0.6 }, mouse: { far: 1.3, at: 0.2 } };
const CLOSE = { cat: { far: 1.5, at: 0.82 }, mouse: { far: 0.62, at: 0.26 } };

/** The reference pictures of one character. */
async function references(kind) {
  const file = `/assets/character/${kind}.glb`;
  const { issues } = await validator.validateBytes(
    new Uint8Array(await readFile("../public" + file)),
  );
  if (issues.numErrors)
    throw Error(
      JSON.stringify(
        issues.messages.filter((m) => m.severity === 0).slice(0, 5),
      ),
    );
  return Object.entries({ ...VIEWS, ...OWN[kind] }).map(
    ([name, { close, ...view }]) => ({
      out: `../design/assets/${kind}/${name}.webp`,
      width: 840,
      height: 840,
      shot: {
        files: [file],
        ...(close ? CLOSE : SIZE)[kind],
        ...view,
        yaw: kind === "cat" ? -view.yaw : view.yaw,
        tint: kind === "cat" ? "#4363d8" : "#3cb44b",
      },
    }),
  );
}

const bundle = await build({
  entryPoints: ["src/stage.ts"],
  bundle: true,
  write: false,
  logLevel: "error",
});
const html = await readFile("characters.html");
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
const kinds = process.argv.slice(2).filter((k) => k in SIZE);
const shots =
  at > 0
    ? JSON.parse(await readFile(process.argv[at + 1], "utf8"))
    : (
        await Promise.all(
          (kinds.length ? kinds : ["cat", "mouse"]).map(references),
        )
      ).flat();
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
    const bytes = await page.evaluate(
      async ([s, type]) => {
        window.engine.resize();
        await window.take(s);
        return document
          .querySelector("canvas")
          .toDataURL(type, 0.9)
          .split(",")[1];
      },
      [shot, out.endsWith(".webp") ? "image/webp" : "image/png"],
    );
    await mkdir(dirname(resolve(out)), { recursive: true });
    await writeFile(out, Buffer.from(bytes, "base64"));
  }
} finally {
  await browser.close();
  server.close();
}
