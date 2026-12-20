#!/usr/bin/env node
// Renders the hostname and bot flag from game.config.json into wrangler.jsonc (design D14).
// Usage: node scripts/render-wrangler.mjs [--check]
//   --check  exit with code 1 if wrangler.jsonc is out of sync, without writing.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = process.env.GAME_CONFIG ?? resolve(root, "game.config.json");
const wranglerPath = process.env.WRANGLER_CONFIG ?? resolve(root, "wrangler.jsonc");
const BEGIN = "// BEGIN rendered by scripts/render-wrangler.mjs";
const END = "// END rendered by scripts/render-wrangler.mjs";

export function renderBlock(host, bots) {
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    throw new Error(`game.config.json: "host" must be a bare lowercase hostname, got ${JSON.stringify(host)}`);
  }
  return [
    `  "routes": [{ "pattern": ${JSON.stringify(host)}, "custom_domain": true }],`,
    `  "vars": { "GAME_HOST": ${JSON.stringify(host)}${bots === true ? ', "BOTS_ENABLED": "1"' : ""} }`,
  ].join("\n");
}

export function render(wranglerText, host, bots) {
  const start = wranglerText.indexOf(BEGIN);
  const end = wranglerText.indexOf(END);
  if (start < 0 || end < 0 || end < start) {
    throw new Error("wrangler.jsonc: rendered block markers not found");
  }
  const head = wranglerText.slice(0, start + BEGIN.length);
  const tail = wranglerText.slice(end);
  return `${head}\n${renderBlock(host, bots)}\n  ${tail}`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const check = process.argv.includes("--check");
  const { host, bots } = JSON.parse(readFileSync(configPath, "utf8"));
  const current = readFileSync(wranglerPath, "utf8");
  const next = render(current, host, bots === true);
  if (check) {
    if (next !== current) {
      console.error(`wrangler.jsonc is out of sync with game.config.json (host ${host}). Run: npm run config`);
      process.exit(1);
    }
    console.log(`wrangler.jsonc is in sync (host ${host}).`);
  } else if (next !== current) {
    writeFileSync(wranglerPath, next);
    console.log(`wrangler.jsonc rendered for host ${host}.`);
  } else {
    console.log(`wrangler.jsonc already up to date (host ${host}).`);
  }
}
