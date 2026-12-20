import { chromium } from "playwright-core";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const b = await chromium.launch({ channel: "chrome" });
const shared = { idle: 90, fidget: 70, walk: 48, run: 42, jump: 33, air: 18, land: 19, emote: 46 };
const catalog = {
  cat: { ...shared, catch: 39, success: 39 },
  mouse: { ...shared, idle: 72, fidget: 34, carry: 48, disguise: 25, reveal: 22, caught: 35 },
  ghost: { float: 60, drift: 48, arrival: 36, prank: 30 },
  pov: { catch: 39, success: 39 },
  gesture: { wobble: 30, snap: 30, swing: 30, fall: 30, flicker: 30 },
};
try {
  const p = await b.newPage();
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text().slice(0, 200)));
  for (const [role, clips] of Object.entries(catalog)) {
    for (const [clip, n] of Object.entries(clips)) {
      const name = role + "-" + clip;
      if (process.argv[2] && !name.match(process.argv[2])) continue;
      console.log(name);
      await p.goto("http://127.0.0.1:5208/openspec/changes/prime-time-characters/review/");
      await p.waitForFunction(() => window.setup, undefined, { timeout: 10000 });
      await p.evaluate(
        ([role, clip]) => {
          window.frame = window.setup(role, clip);
        },
        [role, clip],
      );
      fs.mkdirSync(name, { recursive: true });
      for (let i = -12; i < n; i++) {
        const data = await p.evaluate((f) => {
          window.frame(f);
          return f < 0 ? "" : document.querySelector("canvas").toDataURL().split(",")[1];
        }, i);
        if (data) fs.writeFileSync(name + "/" + String(i).padStart(3, "0") + ".png", Buffer.from(data, "base64"));
      }
      const ff = (...args) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args]);
      const src = ["-framerate", "30", "-i", name + "/%03d.png"];
      ff(...src, "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", name + "-before-after.mp4");
      ff(
        ...src,
        "-vf",
        "fps=20,scale=840:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
        "-loop",
        "0",
        name + "-before-after.gif",
      );
      const keys =
        role === "gesture"
          ? [6, 9, 11, 14, 16, 24]
          : ({
              catch: [6, 10, 14, 18, 24, 30],
              success: [6, 10, 14, 18, 22, 28],
              run: [0, 2, 4, 5, 7, 10],
              disguise: [5, 7, 9, 12, 15, 17],
              reveal: [5, 6, 7, 9, 11, 14],
              prank: [6, 9, 11, 14, 16, 24],
              caught: [6, 9, 14, 19, 23, 30],
            }[clip] ?? Array.from({ length: 6 }, (_, k) => Math.round((k * (n - 1)) / 5)));
      ff(
        ...keys.flatMap((i) => ["-i", name + "/" + String(i).padStart(3, "0") + ".png"]),
        "-filter_complex",
        "[0][1]hstack[a];[2][3]hstack[b];[4][5]hstack[c];[a][b][c]vstack=3",
        "-frames:v",
        "1",
        "-update",
        "1",
        name + "-poses.png",
      );
    }
  }
} finally {
  await b.close();
}
