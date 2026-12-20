import { chromium } from "playwright-core";
import fs from "node:fs";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const p = await b.newPage();
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text()));
  for (const [clip, n] of Object.entries({ idle: 90, run: 42, swing: 45 })) {
    await p.goto("http://127.0.0.1:5207/openspec/changes/prime-time-characters/prototype/?capture");
    await p.waitForFunction(() => typeof window.frame === "function");
    fs.mkdirSync(clip, { recursive: true });
    for (let f = -15; f < n; f++) {
      const url = await p.evaluate(
        ([clip, f]) => {
          window.frame(clip, f < 0 ? 0 : f);
          return f >= 0 ? document.querySelector("canvas").toDataURL() : null;
        },
        [clip, f],
      );
      if (url)
        fs.writeFileSync(clip + "/" + String(f).padStart(3, "0") + ".png", Buffer.from(url.split(",")[1], "base64"));
    }
  }
} finally {
  await b.close();
}
