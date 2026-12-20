// `npm run art:shots -- --out <dir>` (living-hall-art D6): renders the art preview pages in
// headless Chrome and writes contact sheets (PNG), turntable frames and character clip frames,
// then turns frame sequences into MP4 with ffmpeg when it is installed. Media go outside the
// repository (the owner's review folder). Needs Google Chrome; set CHROME to override its path.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import WebSocket from "ws";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const OUT = arg("--out", "/tmp/nooks-art-shots").replace(/\/$/, "");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const only = arg("--only", "");

interface Cdp {
  send(method: string, params?: object): Promise<Record<string, unknown>>;
  close(): void;
}

async function cdp(port: number): Promise<Cdp> {
  let url = "";
  for (let i = 0; i < 50 && !url; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      url = list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? "";
    } catch {
      /* not up yet */
    }
    if (!url) await new Promise((r) => setTimeout(r, 200));
  }
  if (!url) throw new Error("Chrome DevTools did not come up");
  const ws = new WebSocket(url);
  await new Promise((r) => ws.once("open", r));
  let id = 0;
  const pending = new Map<number, (v: Record<string, unknown>) => void>();
  ws.on("message", (m) => {
    const msg = JSON.parse(String(m)) as { id?: number; result?: Record<string, unknown>; error?: unknown };
    if (msg.id && pending.has(msg.id)) {
      if (msg.error) console.error(msg.error);
      pending.get(msg.id)!(msg.result ?? {});
      pending.delete(msg.id);
    }
  });
  return {
    send: (method, params = {}) =>
      new Promise((res) => {
        const i = ++id;
        pending.set(i, res);
        ws.send(JSON.stringify({ id: i, method, params }));
      }),
    close: () => ws.close(),
  };
}

async function evaluate(c: Cdp, expr: string): Promise<unknown> {
  const r = (await c.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })) as { result?: { value?: unknown } };
  return r.result?.value;
}

async function open(c: Cdp, url: string, w: number, h: number): Promise<void> {
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 300; i++) {
    if (await evaluate(c, "window.__ready === true")) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timeout: ${url}`);
}

async function shot(c: Cdp, file: string): Promise<void> {
  const r = (await c.send("Page.captureScreenshot", { format: "png" })) as { data: string };
  writeFileSync(file, Buffer.from(r.data, "base64"));
}

const NET_WINDUP_MS = 150;
const NET_SWING_MS = 250;
const NET_TOTAL_MS = NET_WINDUP_MS + NET_SWING_MS + 180;
const shot2 = (c: Cdp, file: string) => shot(c, file);

/** A looping GIF at `fps` (half the frames of a 60 fps sequence) with a generated palette. */
function gif(dir: string, out: string, fps: number): void {
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-i", `${dir}/%04d.png`, "-vf", `fps=${fps},scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, "-loop", "0", out]);
  } catch (e) {
    console.warn(`ffmpeg failed for ${out}: ${String(e)}`);
  }
}

function mp4(dir: string, out: string, fps: number): void {
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", `${dir}/%04d.png`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", out]);
  } catch (e) {
    console.warn(`ffmpeg failed for ${out}: ${String(e)}`);
  }
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const server = await createServer({ configFile: false, root: ROOT, logLevel: "error", server: { port: 5199, strictPort: false } });
  await server.listen();
  const base = server.resolvedUrls!.local[0]!.replace(/\/$/, "");
  const port = 9333;
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-first-run", "--no-default-browser-check", `--user-data-dir=/tmp/nooks-chrome-${process.pid}`, "about:blank"], { stdio: "ignore" });
  try {
    const c = await cdp(port);
    await c.send("Page.enable");
    await c.send("Runtime.enable");
    const sheets: [string, string, number, number][] = [
      ["living", "living/", 2000, 1500],
      ["hall-and-lamps", "hall/,lamp/", 1800, 1100],
      ["decor", "decor/", 2000, 1300],
      ["disguise-props", "prop/", 2000, 1100],
      ["kitchen", "kitchen/", 2000, 1300],
    ];
    for (const [name, group, w, h] of sheets) {
      if (only && !name.includes(only)) continue;
      await open(c, `${base}/art-preview.html?mode=sheet&group=${encodeURIComponent(group)}&w=${w}&h=${h}`, w, h);
      await shot(c, `${OUT}/sheet-${name}.png`);
      console.log(`sheet-${name}.png`);
    }
    for (const view of ["living-overview", "living-seeker", "living-mouse", "hall-seeker", "hall-mouse"]) {
      if (only && !("room-" + view).includes(only)) continue;
      await open(c, `${base}/art-preview.html?mode=room&view=${view}&w=1600&h=900`, 1600, 900);
      await shot(c, `${OUT}/mockup-${view}.png`);
      console.log(`mockup-${view}.png`);
    }
    // The net: before (main) and after, close-up, held by the cat, swing frames (GIF), first
    // person on a phone and the cat from 8 m, at Low and Medium.
    if (!only || "net".includes(only)) {
      const whiches = existsSync(`${ROOT}src/client/dev/legacy-net.ts`) ? ["before", "after"] : ["after"];
      for (const which of whiches) {
        for (const [shot, w, h, qs] of [
          ["closeup", 1000, 750, ["medium"]],
          ["cat", 1000, 750, ["medium"]],
          ["fp", 844, 390, ["low", "medium"]],
          ["far", 844, 390, ["low", "medium"]],
        ] as const) {
          for (const quality of qs) {
            await open(c, `${base}/art-preview.html?mode=net&which=${which}&shot=${shot}&quality=${quality}&w=${w}&h=${h}`, w, h);
            const name = `net-${which}-${shot}${shot === "fp" || shot === "far" ? `-${quality}` : ""}`;
            await evaluate(c, "window.__time(-1)");
            await shot2(c, `${OUT}/${name}.png`);
            if (shot === "cat" || shot === "fp") {
              const dir = `${OUT}/${name}-swing-frames`;
              rmSync(dir, { recursive: true, force: true });
              mkdirSync(dir, { recursive: true });
              const fps = 60;
              const frames = Math.round(((NET_TOTAL_MS + 500) / 1000) * fps);
              for (let k = 0; k < frames; k++) {
                await evaluate(c, `window.__time(${(k / fps) * 1000 - 150})`);
                await shot2(c, `${dir}/${String(k).padStart(4, "0")}.png`);
              }
              gif(dir, `${OUT}/${name}-swing.gif`, 30);
              mp4(dir, `${OUT}/${name}-swing.mp4`, fps);
              // A still in the middle of the sweep, with the whoosh trail.
              await evaluate(c, `window.__time(${NET_WINDUP_MS + NET_SWING_MS * 0.75})`);
              await shot2(c, `${OUT}/${name}-mid-swing.png`);
            }
            console.log(name);
          }
        }
      }
    }
    // The halt, tier S, dressed (add-halt-art): every area at seeker and mouse height on a phone
    // (844 x 390) at Low and Medium, a desktop-size still of each, and the cutaway overview.
    if (only === "halt") {
      const results: unknown[] = [];
      const views = ["overview", "overview-north", "platform-seeker", "platform-mouse", "platform-cat-dark", "ticket-seeker", "ticket-mouse", "hatch-mouse", "hall-seeker", "hall-mouse", "cafe-seeker", "cafe-mouse", "pass-mouse", "corridor-seeker", "corridor-mouse", "kitchen-seeker", "kitchen-mouse"];
      for (const view of views) {
        await open(c, `${base}/art-preview.html?mode=halt&view=${view}&quality=high&w=1600&h=900`, 1600, 900);
        await shot(c, `${OUT}/halt-${view}.png`);
        for (const quality of ["low", "medium", "high"]) {
          await open(c, `${base}/art-preview.html?mode=halt&view=${view}&quality=${quality}&w=844&h=390&phone=1`, 844, 390);
          await shot(c, `${OUT}/halt-${view}-phone-${quality}.png`);
          results.push(await evaluate(c, "window.__result"));
        }
        console.log(`halt-${view}`);
      }
      writeFileSync(`${OUT}/halt-measurements.json`, JSON.stringify(results, null, 1));
    }
    // Measurements: the dressed living room and hall at phone resolution (draw calls, triangles,
    // GPU bytes) and the net's occlusion of a mouse behind it and of the screen centre.
    if (!only || "measure".includes(only)) {
      const results: unknown[] = [];
      for (const quality of ["low", "medium"]) {
        for (const view of ["living-seeker", "living-seeker-east", "hall-seeker"]) {
          await open(c, `${base}/art-preview.html?mode=dressed&view=${view}&quality=${quality}&w=844&h=390`, 844, 390);
          await shot(c, `${OUT}/dressed-${view}-${quality}.png`);
          results.push(await evaluate(c, "window.__result"));
        }
        const whiches = existsSync(`${ROOT}src/client/dev/legacy-net.ts`) ? ["before", "after"] : ["after"];
        for (const which of whiches) {
          await open(c, `${base}/art-preview.html?mode=netvis&which=${which}&quality=${quality}&w=844&h=390`, 844, 390);
          await shot(c, `${OUT}/netvis-${which}-${quality}.png`);
          results.push(await evaluate(c, "window.__result"));
        }
      }
      writeFileSync(`${OUT}/measurements.json`, JSON.stringify(results, null, 1));
      console.log("measurements.json");
    }
    // Character clips: a frame sequence and a still.
    if (!only || "characters".includes(only)) {
      const w = 1800;
      const h = 1000;
      await open(c, `${base}/art-preview.html?mode=chars&w=${w}&h=${h}`, w, h);
      const dir = `${OUT}/characters-frames`;
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const fps = 30;
      for (let k = 0; k < fps * 4; k++) {
        await evaluate(c, `window.__time(${k / fps})`);
        await shot(c, `${dir}/${String(k).padStart(4, "0")}.png`);
      }
      await evaluate(c, "window.__time(0.3)");
      await shot(c, `${OUT}/sheet-characters.png`);
      mp4(dir, `${OUT}/characters-clips.mp4`, fps);
      console.log("characters-clips.mp4");
    }
    // Turntables of the hero pieces.
    const turns = arg("--turntables", "living/sofa,living/sofa-back,living/fireplace,living/bookcase,living/piano,living/armchair,living/rocker,living/radio:b,hall/coatstand,hall/umbrella,hall/console,living/lamp").split(",").filter(Boolean);
    for (const t of turns) {
      if (only && !"turntables".includes(only)) break;
      const [item, variant = "a"] = t.split(":");
      const dir = `${OUT}/turntable-frames/${item!.replace("/", "-")}-${variant}`;
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      await open(c, `${base}/art-preview.html?mode=turntable&item=${encodeURIComponent(item!)}&variant=${variant}&w=720&h=720`, 720, 720);
      const n = 72;
      for (let k = 0; k < n; k++) {
        await evaluate(c, `window.__frame(${k}, ${n})`);
        await shot(c, `${dir}/${String(k).padStart(4, "0")}.png`);
      }
      mp4(dir, `${OUT}/turntable-${item!.replace("/", "-")}-${variant}.mp4`, 24);
      console.log(`turntable ${item}:${variant}`);
    }
    c.close();
  } finally {
    chrome.kill();
    await server.close();
  }
  if (!existsSync(OUT)) throw new Error("no output");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
