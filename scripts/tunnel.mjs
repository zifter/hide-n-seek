#!/usr/bin/env node
// Starts a Cloudflare quick tunnel to the local dev server (design D14, cellular test URL),
// prints the temporary https://*.trycloudflare.com URL and adds it to DEV_ORIGINS in .dev.vars.
// Needs `cloudflared` on PATH. No account and no deploy; never used for production.
// Restart `npm run dev` after the URL is printed so Vite and the Worker pick it up.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { readDevVars, writeDevVar } from "./dev-vars.mjs";

const port = process.env.PORT ?? "5173";
const devVarsPath = resolve(process.cwd(), ".dev.vars");
const child = spawn("cloudflared", ["tunnel", "--url", `http://localhost:${port}`], {
  stdio: ["ignore", "pipe", "pipe"],
});
child.on("error", (err) => {
  console.error(`Could not start cloudflared (${err.message}). Install it: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/`);
  process.exit(1);
});
let announced = false;
const onData = (buf) => {
  const text = buf.toString();
  const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(text);
  if (m && !announced) {
    announced = true;
    const url = m[0];
    const vars = readDevVars(devVarsPath);
    const origins = (vars.DEV_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && !s.endsWith(".trycloudflare.com"));
    origins.push(url);
    if (!vars.DEV) writeDevVar(devVarsPath, "DEV", "1");
    writeDevVar(devVarsPath, "DEV_ORIGINS", origins.join(","));
    console.log(`\nTunnel URL: ${url}\nAdded to DEV_ORIGINS in .dev.vars. Restart \`npm run dev -- --host\` now.\n`);
  }
};
child.stdout.on("data", onData);
child.stderr.on("data", onData);
process.on("SIGINT", () => child.kill("SIGINT"));
