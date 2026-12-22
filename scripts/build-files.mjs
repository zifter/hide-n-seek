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
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const KEEP_MS = 2 * 24 * 60 * 60 * 1000;
const LIST = "build-files.json";
/** Names that Vite writes; anything else in a downloaded list is not used as a path. */
const SAFE = /^[\w.-]+\.(js|css|woff2)$/;
/** Every file must answer in this many rounds in a row: neighbouring servers update at different times. */
const ROUNDS = 3;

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

export async function keep(url, client, now = Date.now()) {
  const own = ownFiles(client);
  // The first deploy with this script finds no list. Any other trouble must not stop a deploy either:
  // without the old files an open tab reloads itself.
  const live = await fetch(`${url}/${LIST}`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  const list = Object.fromEntries(own.map((f) => [f, null]));
  let lost = 0;
  await Promise.all(
    Object.entries(filesToKeep(live, own, now)).map(async ([file, last]) => {
      try {
        const res = await fetch(`${url}/build/${file}`);
        if (!res.ok) throw new Error(String(res.status));
        writeFileSync(join(client, "build", file), Buffer.from(await res.arrayBuffer()));
        list[file] = last;
      } catch {
        lost++;
      }
    }),
  );
  writeFileSync(join(client, LIST), JSON.stringify(list));
  return { own: own.length, kept: Object.keys(list).length - own.length, lost };
}

/** Resolves when the site serves this build; rejects with what is missing after `timeoutMs`. */
export async function wait(url, client, { timeoutMs = 5 * 60_000, pauseMs = 5000 } = {}) {
  const page = readFileSync(join(client, "index.html"), "utf8");
  const files = Object.entries(JSON.parse(readFileSync(join(client, LIST), "utf8"))).filter(([, since]) => since === null).map(([f]) => `/build/${f}`);
  const manifest = join(client, "assets/manifest.json");
  if (existsSync(manifest)) files.push("/assets/manifest.json", ...Object.values(JSON.parse(readFileSync(manifest, "utf8")).assets).map((a) => `/assets/${a.file}`));
  const paths = [...new Set(files)];
  const end = Date.now() + timeoutMs;
  let good = 0;
  for (;;) {
    const bad = (
      await Promise.all(
        ["/", ...paths].map((p) =>
          fetch(url + p, { method: p === "/" ? "GET" : "HEAD", cache: "no-store" })
            .then(async (r) => (r.ok && (p !== "/" || (await r.text()) === page) ? null : `${p} ${r.ok ? "is the old page" : r.status}`))
            .catch((e) => `${p} ${e.message}`),
        ),
      )
    ).filter(Boolean);
    good = bad.length ? 0 : good + 1;
    console.log(bad.length ? `${bad.length} of ${paths.length + 1} not ready: ${bad.slice(0, 5).join(", ")}` : `all ${paths.length + 1} answer (${good} of ${ROUNDS})`);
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
