// `npm run assets:check` (rich-house-art D2): the license evidence chain, without network. Fails
// when a file in public/assets/ has no provenance entry or a different hash; an input hash does
// not match the source lock; a pack's license text changed (assets/licenses/<pack>.txt vs the lock);
// a license is not CC0-1.0 or own work; or the catalog references a pack that is not in the lock.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { ALLOWED_LICENSES, p, sha256, type SourcesLock } from "./lock";

export interface CheckPaths {
  assetsDir: string;
  lock: string;
  licensesDir: string;
  catalog: string;
}

export const DEFAULT_PATHS: CheckPaths = { assetsDir: p("public/assets/"), lock: p("assets/sources.lock.json"), licensesDir: p("assets/licenses/"), catalog: p("assets/catalog.json") };

const OWN = /^MIT \(own work/;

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
  const catalog = JSON.parse(readFileSync(paths.catalog, "utf8")) as { packs: Record<string, string> };
  for (const [prefix, id] of Object.entries(catalog.packs)) if (!lock.packs[id]) errors.push(`catalog prefix ${prefix}: pack ${id} is not in the source lock`);
  const provPath = paths.assetsDir + "provenance.json";
  if (!existsSync(provPath)) return [...errors, "public/assets/provenance.json is missing"];
  const prov = JSON.parse(readFileSync(provPath, "utf8")) as { files: Record<string, { sha256: string; license: string; inputs: Record<string, unknown>[] }> };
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
    for (const input of entry.inputs) {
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
