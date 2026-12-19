// `npm run assets:check` (rich-house-art D2): the license evidence chain, without network. Fails
// when a file in public/assets/ has no provenance entry or a different hash; an input hash does
// not match the source lock; a pack's license text changed (assets/licenses/<pack>.txt vs the lock);
// a license is not CC0-1.0 or own work; or the catalog references a pack that is not in the lock.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { ALLOWED_LICENSES, GENERATOR_FILES, p, sha256, type SourcesLock } from "./lock";

export interface CheckPaths {
  /** Repository root (generator scripts are resolved against it). */
  root: string;
  assetsDir: string;
  lock: string;
  licensesDir: string;
  catalog: string;
}

export const DEFAULT_PATHS: CheckPaths = { root: p(""), assetsDir: p("public/assets/"), lock: p("assets/sources.lock.json"), licensesDir: p("assets/licenses/"), catalog: p("assets/catalog.json") };

const OWN = /^MIT \(own work/;

/** git's blob hash of a file's bytes (what `git hash-object` prints). */
export function gitBlobOf(buf: Buffer): string {
  return createHash("sha1").update(`blob ${buf.length}\0`).update(buf).digest("hex");
}

export function checkAssets(paths: CheckPaths = DEFAULT_PATHS): string[] {
  const errors: string[] = [];
  const lock = JSON.parse(readFileSync(paths.lock, "utf8")) as SourcesLock;
  for (const [id, pack] of Object.entries(lock.packs)) {
    if (!ALLOWED_LICENSES.includes(pack.license)) errors.push(`pack ${id}: license ${pack.license} is not allowed (CC0-1.0 or own work only)`);
    const lic = paths.licensesDir + `${id}.txt`;
    if (!existsSync(lic)) errors.push(`pack ${id}: license text ${lic} is missing`);
    else if (sha256(readFileSync(lic)) !== pack.licenseFile.sha256) errors.push(`pack ${id}: license text changed (sha256 differs from the lock)`);
    for (const [f, h] of Object.entries(pack.files)) if (!/^[0-9a-f]{64}$/.test(h)) errors.push(`pack ${id}: ${f} has no locked sha256`);
  }
  const catalogText = readFileSync(paths.catalog, "utf8");
  const catalog = JSON.parse(catalogText) as { packs: Record<string, string>; items: Record<string, { variants: Record<string, { parts: string[] }>; accent?: { part: string } }> };
  for (const [prefix, id] of Object.entries(catalog.packs)) if (!lock.packs[id]) errors.push(`catalog prefix ${prefix}: pack ${id} is not in the source lock`);
  const provPath = paths.assetsDir + "provenance.json";
  if (!existsSync(provPath)) return [...errors, "public/assets/provenance.json is missing"];
  const prov = JSON.parse(readFileSync(provPath, "utf8")) as { files: Record<string, { sha256: string; license: string; inputs: Record<string, unknown>[]; steps?: string[]; tools?: Record<string, string> }> };
  for (const f of readdirSync(paths.assetsDir)) {
    if (f === "provenance.json") continue;
    const entry = prov.files[f];
    if (!entry) {
      errors.push(`public/assets/${f} has no provenance entry`);
      continue;
    }
    if (sha256(readFileSync(paths.assetsDir + f)) !== entry.sha256) errors.push(`public/assets/${f}: sha256 differs from its provenance entry`);
    for (const lic of entry.license.split(/ AND /)) {
      const id = lic.replace(/ \(.*\)$/, "").trim();
      if (!ALLOWED_LICENSES.includes(id) && !OWN.test(lic) && !/^MIT/.test(id)) errors.push(`public/assets/${f}: license ${lic} is not allowed`);
    }
    // Complete evidence: every shipped file names its inputs, steps and tools, and every input is
    // one of the known kinds with its hash.
    if (!Array.isArray(entry.inputs) || entry.inputs.length === 0) errors.push(`public/assets/${f}: provenance lists no inputs`);
    if (!entry.steps?.length) errors.push(`public/assets/${f}: provenance lists no steps`);
    if (!entry.tools || !Object.keys(entry.tools).length) errors.push(`public/assets/${f}: provenance lists no tool versions`);
    for (const input of entry.inputs ?? []) {
      const kind = typeof input.pack === "string" ? "pack" : typeof input.generator === "string" ? "generator" : typeof input.level === "string" ? "level" : typeof input.catalog === "string" ? "catalog" : typeof input.derivedFrom === "string" ? "derived" : null;
      if (!kind) errors.push(`public/assets/${f}: input ${JSON.stringify(input)} is not a known kind of evidence`);
      if (kind === "pack" && !/^[0-9a-f]{64}$/.test(String(input.sha256))) errors.push(`public/assets/${f}: input ${String(input.pack)}/${String(input.file)} has no sha256`);
      if (kind === "generator") {
        const gen = paths.root + String(input.generator);
        if (!existsSync(gen)) errors.push(`public/assets/${f}: generator ${String(input.generator)} does not exist`);
        else if (gitBlobOf(readFileSync(gen)) !== input.gitBlob) errors.push(`public/assets/${f}: generator ${String(input.generator)} changed since the build (git blob differs)`);
        if (!/^MIT/.test(String(input.license))) errors.push(`public/assets/${f}: generator ${String(input.generator)} has no own-work license`);
      }
      if (kind === "catalog" && input.sha256 !== sha256(catalogText)) errors.push(`public/assets/${f}: built from a different catalog`);
      if (kind === "level" && !/^[0-9a-f]{64}$/.test(String(input.hash))) errors.push(`public/assets/${f}: level input has no hash`);
      if (kind === "derived" && !prov.files[String(input.derivedFrom)]) errors.push(`public/assets/${f}: derived from ${String(input.derivedFrom)}, which has no provenance`);
    }
    // A model pack must list every source file the catalog's parts come from.
    if (f.endsWith(".glb")) {
      const parts = new Set(Object.values(catalog.items).flatMap((it) => [...Object.values(it.variants).flatMap((v) => v.parts), ...(it.accent ? [it.accent.part] : [])]));
      for (const part of parts) {
        const [prefix, model] = part.split(":") as [string, string];
        if (prefix === "gen") {
          for (const gen of GENERATOR_FILES) if (!entry.inputs.some((i) => i.generator === gen)) errors.push(`public/assets/${f}: generated part ${part} has no generator evidence for ${gen}`);
          continue;
        }
        const pack = lock.packs[catalog.packs[prefix] ?? ""];
        for (const ext of ["gltf", "bin"]) {
          if (!entry.inputs.some((i) => i.pack === catalog.packs[prefix] && String(i.file) === `${pack?.base ?? ""}${model}.${ext}`)) errors.push(`public/assets/${f}: part ${part} has no evidence for ${model}.${ext}`);
        }
        // Texture dependencies: the KayKit models share their pack's palette textures, so every
        // locked texture of a pack a part comes from must be listed too.
        for (const tex of Object.keys(pack?.files ?? {}).filter((x) => /\.(png|jpe?g|webp|ktx2)$/i.test(x))) {
          if (!entry.inputs.some((i) => i.pack === catalog.packs[prefix] && String(i.file) === `${pack!.base}${tex}`)) errors.push(`public/assets/${f}: part ${part} has no evidence for its texture ${tex}`);
        }
      }
    }
    for (const input of entry.inputs ?? []) {
      if (typeof input.pack === "string") {
        const pack = lock.packs[input.pack];
        const rel = String(input.file).replace(pack?.base ?? "", "");
        if (!pack) errors.push(`public/assets/${f}: input pack ${input.pack} is not in the lock`);
        else if (pack.files[rel] !== input.sha256) errors.push(`public/assets/${f}: input ${input.pack}/${rel} hash does not match the lock`);
        if (pack && !ALLOWED_LICENSES.includes(String(input.license))) errors.push(`public/assets/${f}: input ${input.pack}/${rel} license ${String(input.license)} is not allowed`);
      }
    }
  }
  for (const name of Object.keys(prov.files)) if (!existsSync(paths.assetsDir + name)) errors.push(`provenance lists ${name}, which is not shipped`);
  return errors;
}

if (process.argv[1]?.endsWith("check.ts")) {
  const errors = checkAssets();
  for (const e of errors) console.error(`ERROR ${e}`);
  if (errors.length) process.exit(1);
  console.log("assets:check: evidence chain complete (lock, licenses, provenance, shipped files)");
}
