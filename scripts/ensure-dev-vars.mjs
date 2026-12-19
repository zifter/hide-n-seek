#!/usr/bin/env node
// Creates .dev.vars on first `npm run dev` with DEV=1 and DEV_ORIGINS for localhost and every
// LAN IPv4 address of this machine (port 5173), so phones on the same Wi-Fi work out of the box.
// An existing .dev.vars is never changed.
import { existsSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";

const path = resolve(process.cwd(), ".dev.vars");
if (!existsSync(path)) {
  const port = process.env.PORT ?? "5173";
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
  const origins = [`http://localhost:${port}`, `http://127.0.0.1:${port}`, ...lan];
  writeFileSync(path, `DEV=1\nDEV_ORIGINS=${origins.join(",")}\nBOTS_ENABLED=1\nDEV_TOOLS=1\n`);
  console.log(`Created .dev.vars with development origins:\n  ${origins.join("\n  ")}`);
}
