// `npm run level:check`: the level validator in CI (redesign-house-level D3, add-solo-bots D4).
// Runs the full contract and level rules on every shipped level for tiers S, M, L and LG, prints a
// report, and checks the committed contract stamp. `--write` regenerates the stamp module after a
// green run; `--json <file>` writes the report; `--level <id>` checks one level; `--tiers S` or
// `--tiers M,L,LG` checks only those tiers.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { CONTRACT_VERSION, levelHash, physicsHash, type ContractStamp } from "../src/shared/level/hash";
import { KITCHEN_PILOT, KITCHEN_PILOT_LIMITS } from "../src/shared/level/kitchen-pilot";
import { KITCHEN_PILOT_STAMP } from "../src/shared/level/kitchen-pilot.stamp";
import { FULL_LEVEL_LIMITS, validateLevel, type LevelLimits } from "../src/shared/level/validate";
import { GRANDMA_HOUSE } from "../src/shared/level/house";
import { GRANDMA_HOUSE_STAMP } from "../src/shared/level/house.stamp";
import { HALT } from "../src/shared/level/halt";
import { HALT_STAMP } from "../src/shared/level/halt.stamp";
import { TIER_IDS, type LevelDef, type TierId } from "../src/shared/level/types";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const path = (rel: string) => ROOT + rel;

/** Sources whose behaviour the stamp vouches for. */
export const STAMP_SOURCES = [
  "src/shared/physics.ts",
  "src/shared/los.ts",
  "src/shared/constants.ts",
  "src/shared/level/compile.ts",
  "src/shared/level/broadphase.ts",
  "src/shared/level/freespace.ts",
  "src/shared/level/validate.ts",
  "src/shared/level/walk.ts",
];

export function sourcesHash(): string {
  const h = createHash("sha256");
  for (const f of STAMP_SOURCES) h.update(f + "\0" + readFileSync(path(f), "utf8").replace(/\r\n/g, "\n") + "\0");
  return h.digest("hex");
}

/** Every shipped level with its limits and its committed stamp module. */
export const LEVEL_CHECKS: { def: LevelDef; limits: LevelLimits; stamp: ContractStamp; file: string; name: string }[] = [
  { def: KITCHEN_PILOT, limits: KITCHEN_PILOT_LIMITS, stamp: KITCHEN_PILOT_STAMP, file: "src/shared/level/kitchen-pilot.stamp.ts", name: "KITCHEN_PILOT_STAMP" },
  { def: GRANDMA_HOUSE, limits: FULL_LEVEL_LIMITS, stamp: GRANDMA_HOUSE_STAMP, file: "src/shared/level/house.stamp.ts", name: "GRANDMA_HOUSE_STAMP" },
  { def: HALT, limits: FULL_LEVEL_LIMITS, stamp: HALT_STAMP, file: "src/shared/level/halt.stamp.ts", name: "HALT_STAMP" },
];

/**
 * `--tiers S` or `--tiers M,L,LG`: the tiers to validate (CI runs them in parallel jobs). Only the
 * known tier ids, each once; `--write` stamps the whole level, so it needs exactly all four.
 */
export function parseTiers(arg: string | undefined, write: boolean): TierId[] {
  const tiers = arg === undefined ? [...TIER_IDS] : arg.split(",");
  for (const t of tiers) if (!(TIER_IDS as readonly string[]).includes(t)) throw new Error(`unknown tier ${t} (known: ${TIER_IDS.join(", ")})`);
  if (new Set(tiers).size !== tiers.length) throw new Error(`a tier is listed twice: ${arg}`);
  if (write && tiers.length !== TIER_IDS.length) throw new Error("--write stamps the whole level: it needs every tier (S, M, L and LG)");
  return tiers as TierId[];
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const jsonAt = args.indexOf("--json");
  const levelAt = args.indexOf("--level");
  const only = levelAt >= 0 ? args[levelAt + 1] : undefined;
  const tiersAt = args.indexOf("--tiers");
  const tiers = parseTiers(tiersAt >= 0 ? args[tiersAt + 1] : undefined, write);
  const json: unknown[] = [];
  let failed = false;
  for (const lc of LEVEL_CHECKS.filter((l) => !only || l.def.id === only)) {
    const def = lc.def;
    const t0 = performance.now();
    const report = validateLevel(def, lc.limits, undefined, tiers);
    const totalMs = performance.now() - t0;
    console.log(`level ${def.id}: validated in ${(totalMs / 1000).toFixed(1)} s`);
    console.log("tier | boxes | compile ms | physics ms | rules ms | cells (mouse/seeker) | hider samples | sweeps | carry to nearest hole (m)");
    for (const t of report.tiers) {
      const m = t.metrics!;
      const carry = Object.entries(m.carry)
        .map(([k, v]) => `${k.replace(/^c-/, "")} ${v.nearest}`)
        .join(", ");
      console.log(`${t.tier} | ${t.boxes} | ${t.compileMs.toFixed(2)} | ${t.physicsMs.toFixed(0)} | ${t.rulesMs.toFixed(0)} | ${m.cells.mouse}/${m.cells.seeker} | ${m.hiderSamples} | ${m.sweepsTested} | ${carry}`);
    }
    for (const i of report.issues) console.log(`ERROR [${def.id} ${i.tier ?? "-"}] ${i.check}: ${i.message}`);
    const stamp: ContractStamp = { contract: CONTRACT_VERSION, level: await levelHash(def), physics: await physicsHash(), sources: sourcesHash() };
    json.push({ level: def.id, totalMs, stamp, ...report });
    if (report.issues.length) {
      console.error(`level:check failed for ${def.id} with ${report.issues.length} issue(s)`);
      failed = true;
      continue;
    }
    if (write) {
      writeFileSync(
        path(lc.file),
        `// Generated by \`npm run level:stamp\` after a green \`level:check\`. Do not edit.\nimport type { ContractStamp } from "./hash";\n\nexport const ${lc.name}: ContractStamp = ${JSON.stringify(stamp, null, 2).replace(/"(\w+)":/g, "$1:")};\n`,
      );
      console.log(`stamp written: ${lc.file}`);
      continue;
    }
    const committed = lc.stamp;
    const diff = (["contract", "level", "physics", "sources"] as const).filter((k) => committed[k] !== stamp[k]);
    if (diff.length) {
      console.error(`${def.id}: the committed contract stamp is stale (${diff.join(", ")} changed): run \`npm run level:stamp\` and commit`);
      failed = true;
      continue;
    }
    console.log(`${def.id}: stamp ok (${stamp.level.slice(0, 12)} / ${stamp.physics.slice(0, 12)} / c${stamp.contract})`);
  }
  if (jsonAt >= 0) writeFileSync(args[jsonAt + 1]!, JSON.stringify(json, null, 2));
  if (failed) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) void main();
