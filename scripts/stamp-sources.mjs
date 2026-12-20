// Per-map stamp source manifests (add-map-choice D3). A map's contract stamp vouches for the sources
// its validation ran on: the shared part (the validator, compiler, physics, walker, disguise, line of
// sight, cheese and constants, with everything they import) plus the map's own module graph. The
// manifests come from the import graph, so a new import is covered without editing a list.
//
// Plain Node (no dependencies): CI computes the level job's cache key with it before `npm ci`.
//
//   node scripts/stamp-sources.mjs                 check the generated module is current (CI)
//   node scripts/stamp-sources.mjs --write         regenerate it (the build runs this first)
//   node scripts/stamp-sources.mjs --key <id>      the map's input hash (CI cache key)
//   node scripts/stamp-sources.mjs --list <id>     the map's manifest, one file per line
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The shared roots: what every map's validation runs. */
export const SHARED_ROOTS = [
  "src/shared/level/validate.ts",
  "src/shared/level/compile.ts",
  "src/shared/physics.ts",
  "src/shared/level/walk.ts",
  "src/shared/disguise.ts",
  "src/shared/los.ts",
  "src/shared/cheese.ts",
  "src/shared/constants.ts",
];

/** Each map's own module (the root of its graph). Every registered level needs one (a test checks). */
export const MAP_MODULES = {
  "grandma-house": "src/shared/level/house.ts",
  "kitchen-pilot": "src/shared/level/kitchen-pilot.ts",
};

/** The generated module the Worker reads (`STAMP_SOURCE_HASH[id]`). */
export const GENERATED = "src/shared/level/stamp-sources.gen.ts";

/**
 * The code of a module with its comments blanked (strings, template literals and regular
 * expressions kept as they are), so a commented-out import never counts and a comment inside an
 * import clause never hides one (review of PR #23).
 */
export function stripComments(src) {
  let out = "";
  let i = 0;
  let prev = ""; // the last significant character, to tell a regular expression from a division
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && d === "*") {
      const e = src.indexOf("*/", i + 2);
      const stop = e < 0 ? src.length : e + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      prev = c;
      continue;
    }
    if (c === "/" && (prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev))) {
      let j = i + 1;
      let cls = false;
      while (j < src.length && src[j] !== "\n" && (src[j] !== "/" || cls)) {
        if (src[j] === "\\") j++;
        else if (src[j] === "[") cls = true;
        else if (src[j] === "]") cls = false;
        j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      prev = "/";
      continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

// Static imports and re-exports (`import ... from`, `export ... from`), side-effect imports, and
// type-only forms. A type-only import or re-export carries no behaviour (it is erased), so a change
// to a type-only dependency does not need a new stamp.
const FROM = /\b(import|export)\s+(type\s+(?!from\b))?([^;"'`]*?)\bfrom\s*(["'])([^"']+)\4/g;
const SIDE = /\bimport\s*(["'])([^"']+)\1/g;

/**
 * The relative modules a source imports at runtime. Fails closed: any other module reference (a
 * dynamic import, a require, a `from` the patterns did not take) stops the build, so a dependency
 * can never be left out of a stamp or a cache key.
 */
export function runtimeImports(file, src) {
  const code = stripComments(src);
  const out = [];
  let taken = 0;
  for (const m of code.matchAll(FROM)) {
    taken++;
    if (!m[2] && m[5].startsWith(".")) out.push(m[5]);
  }
  for (const m of code.matchAll(SIDE)) {
    taken++;
    if (m[2].startsWith(".")) out.push(m[2]);
  }
  const all = (code.match(/\bfrom\s*["']/g) ?? []).length + (code.match(/\bimport\s*["']/g) ?? []).length;
  if (all !== taken) throw new Error(`${file}: an import or re-export the source graph cannot read (${all} found, ${taken} read)`);
  if (/\bimport\s*\(|\brequire\s*\(/.test(code)) throw new Error(`${file}: a dynamic import or require; the source graph needs static imports`);
  return out;
}

/** Repo-relative paths of `roots` and every relative module they import at runtime, sorted. */
export function graph(roots, read = defaultRead) {
  const seen = new Set();
  const todo = [...roots];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const spec of runtimeImports(f, read(f))) {
      const base = normalize(join(dirname(f), spec)).replace(/\\/g, "/");
      const cand = [base, `${base}.ts`, `${base.replace(/\.js$/, "")}.ts`, `${base}/index.ts`].find((c) => c.endsWith(".ts") && exists(c));
      if (!cand) throw new Error(`${f}: cannot resolve import ${spec}`);
      todo.push(cand);
    }
  }
  return [...seen].sort();
}

function exists(rel) {
  return existsSync(join(ROOT, rel));
}

function defaultRead(rel) {
  return readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
}

/** A map's manifest: the shared graph plus its own module graph. */
export function manifest(id, read = defaultRead) {
  const mod = MAP_MODULES[id];
  if (!mod) throw new Error(`no module for level ${id} in MAP_MODULES (scripts/stamp-sources.mjs)`);
  return [...new Set([...graph(SHARED_ROOTS, read), ...graph([mod], read)])].sort();
}

/** sha256 over a map's manifest (paths and contents). */
export function sourceHash(id, read = defaultRead) {
  const h = createHash("sha256");
  for (const f of manifest(id, read)) h.update(f + "\0" + read(f) + "\0");
  return h.digest("hex");
}

export function allSourceHashes(read = defaultRead) {
  return Object.fromEntries(Object.keys(MAP_MODULES).sort().map((id) => [id, sourceHash(id, read)]));
}

export function generatedModule(hashes) {
  const body = Object.entries(hashes)
    .map(([id, h]) => `  ${JSON.stringify(id)}: ${JSON.stringify(h)},`)
    .join("\n");
  return (
    "// Generated by `node scripts/stamp-sources.mjs --write` (the build runs it). Do not edit.\n" +
    "// Per map: sha256 of the sources its contract stamp vouches for (add-map-choice D3).\n" +
    `export const STAMP_SOURCE_HASH: Readonly<Record<string, string>> = {\n${body}\n};\n`
  );
}

function main() {
  const args = process.argv.slice(2);
  const at = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  if (args.includes("--key")) {
    const id = at("--key");
    process.stdout.write(sourceHash(id) + "\n");
    return;
  }
  if (args.includes("--list")) {
    process.stdout.write(manifest(at("--list")).join("\n") + "\n");
    return;
  }
  const text = generatedModule(allSourceHashes());
  const file = join(ROOT, GENERATED);
  if (args.includes("--write")) {
    if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
    console.log(`stamp sources: ${relative(ROOT, file)}`);
    return;
  }
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
    console.error(`${GENERATED} is stale: run \`node scripts/stamp-sources.mjs --write\` and commit (then \`npm run level:stamp\` for each changed map)`);
    process.exit(1);
  }
  console.log("stamp sources: current");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) main();
