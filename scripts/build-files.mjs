#!/usr/bin/env node
// The files of the client build around a deploy (OpenSpec deploy-recovery).
//
//   node scripts/build-files.mjs keep <url>   before the deploy: adds the live site's recent build files
//                                             to dist/client, so tabs that are open keep working
//   node scripts/build-files.mjs wait <url>   after the deploy: waits until the site serves the new page
//                                             and every file of the new build
//
// dist/client/build-files.json lists each file under /build/ with the time a deploy last contained it as
// its own (`null` for this build). Files that are older than KEEP_MS are left out.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const KEEP_MS = 2 * 24 * 60 * 60 * 1000;
const LIST = "build-files.json";
/** Names that Vite writes; anything else in a downloaded list is not used as a path. */
const SAFE = /^[\w.-]+\.(js|css|woff2)$/;
/** Every file must answer in this many rounds in a row: neighbouring servers update at different times. */
const ROUNDS = 3;
const TRIES = 4;

/** Which files of the live list to keep beside the new build: `{ file: last time it was current }`. */
export function filesToKeep(live, own, now) {
  const keep = {};
  for (const [file, since] of Object.entries(live && typeof live === "object" ? live : {})) {
    if (!SAFE.test(file) || own.includes(file)) continue;
    const last = since === null ? now : since;
    if (typeof last === "number" && now - last < KEEP_MS) keep[file] = last;
  }
  return keep;
}

const ownFiles = (client) => readdirSync(join(client, "build")).filter((f) => SAFE.test(f));

/** The file's bytes, null if the site does not have it; throws if the site cannot be read. */
async function download(url, pauseMs) {
  for (let i = 1; ; i++) {
    let trouble;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      trouble = String(res.status);
    } catch (e) {
      trouble = e.message;
    }
    if (i === TRIES) {
      if (trouble === "404") return null;
      throw new Error(`${url}: ${trouble}`);
    }
    await new Promise((r) => setTimeout(r, pauseMs));
  }
}

/** Fails, and so stops the deploy, if the live site cannot be read: nothing has changed yet then. */
export async function keep(url, client, { now = Date.now(), pauseMs = 2000 } = {}) {
  const own = ownFiles(client);
  // The first deploy with this script finds no list.
  const live = JSON.parse((await download(`${url}/${LIST}`, pauseMs)) ?? "{}");
  const list = Object.fromEntries(own.map((f) => [f, null]));
  let lost = 0;
  await Promise.all(
    Object.entries(filesToKeep(live, own, now)).map(async ([file, last]) => {
      const bytes = await download(`${url}/build/${file}`, pauseMs);
      if (!bytes) return void lost++;
      writeFileSync(join(client, "build", file), bytes);
      list[file] = last;
    }),
  );
  writeFileSync(join(client, LIST), JSON.stringify(list));
  return { own: own.length, kept: Object.keys(list).length - own.length, lost };
}

/** Resolves when the site serves this build; rejects with what is missing after `timeoutMs`. */
export async function wait(url, client, { timeoutMs = 5 * 60_000, pauseMs = 5000 } = {}) {
  const built = Object.entries(JSON.parse(readFileSync(join(client, LIST), "utf8"))).filter(([, since]) => since === null).map(([f]) => `build/${f}`);
  const assets = existsSync(join(client, "assets")) ? readdirSync(join(client, "assets"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(client, join(e.parentPath, e.name))) : [];
  // Assets and the page keep their names, so what counts is the content.
  const files = [["/", "index.html"], ...[...built, ...assets].map((f) => [`/${f}`, f])].map(([path, f]) => ({ path, bytes: readFileSync(join(client, f)) }));
  const check = async ({ path, bytes }) => {
    try {
      const res = await fetch(url + path, { cache: "no-store" });
      const got = Buffer.from(await res.arrayBuffer());
      return !res.ok ? `${path} ${res.status}` : got.equals(bytes) ? null : `${path} is an old version`;
    } catch (e) {
      return `${path} ${e.message}`;
    }
  };
  const end = Date.now() + timeoutMs;
  let good = 0;
  for (;;) {
    const bad = (await Promise.all(files.map(check))).filter(Boolean);
    good = bad.length ? 0 : good + 1;
    console.log(bad.length ? `${bad.length} of ${files.length} not ready: ${bad.slice(0, 5).join(", ")}` : `all ${files.length} answer (${good} of ${ROUNDS})`);
    if (good === ROUNDS) return;
    if (Date.now() > end) throw new Error(`not served after ${timeoutMs / 1000} s: ${bad.join(", ")}`);
    await new Promise((r) => setTimeout(r, pauseMs));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, url] = process.argv.slice(2);
  const client = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/client");
  mkdirSync(join(client, "build"), { recursive: true });
  if (what === "keep" && url) console.log(await keep(url, client));
  else if (what === "wait" && url) await wait(url, client);
  else {
    console.error("usage: build-files.mjs keep|wait <url>");
    process.exit(2);
  }
}
