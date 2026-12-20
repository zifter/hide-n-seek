import { chromium } from "playwright-core";
import fs from "node:fs";
const b = await chromium.launch({ channel: "chrome", args: ["--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });
try {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 });
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text().slice(0, 200)));
  for (const quality of ["low", "medium"]) {
    await p.goto("http://127.0.0.1:5208/art-preview.html?profile=1&quality=" + quality + "&seconds=" + (process.argv[2] ?? 60));
    await p.waitForFunction(() => window.__ready, undefined, { timeout: 150000 });
    const data = await p.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      return {
        gpu: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
        result: window.__result,
        error: window.__result ? undefined : document.body.innerText,
      };
    });
    if (!data.result) throw new Error(data.error);
    console.log(data);
    fs.writeFileSync("desktop-" + quality + ".json", JSON.stringify(data, null, 2));
  }
} finally {
  await b.close();
}
