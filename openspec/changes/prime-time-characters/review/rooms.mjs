// Separate recording passes so encoding never contributes to the profile.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 });
  for (const quality of ["low", "medium"]) {
    await page.goto("http://127.0.0.1:5208/art-preview.html?profile=1&seconds=15&quality=" + quality);
    await page.waitForFunction(() => document.querySelector("canvas") && document.querySelector("canvas").width !== 844);
    const payload = await page.evaluate(async () => {
      const stream = document.querySelector("canvas").captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 6000000 });
      const chunks = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      const data = new Promise((resolve) => {
        recorder.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(",")[1]);
          reader.readAsDataURL(new Blob(chunks));
        };
      });
      recorder.start();
      await new Promise((resolve) => setTimeout(resolve, 15000));
      recorder.stop();
      return data;
    });
    const base = "room-" + quality;
    writeFileSync(base + ".webm", Buffer.from(payload, "base64"));
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-i",
      base + ".webm",
      "-vf",
      "pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      base + ".mp4",
    ]);
  }
} finally {
  await browser.close();
}
