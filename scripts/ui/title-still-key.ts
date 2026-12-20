// What a title still depends on (redesign-game-ui D12a): the level hash of the stamped level and
// the art file the manifest points at. If either changes, the still is stale.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { KITCHEN_PILOT_STAMP } from "../../src/shared/level/kitchen-pilot.stamp";

export interface StillKey {
  level: string;
  art: string;
}

export function stillKey(root: string): StillKey {
  const manifest = JSON.parse(readFileSync(join(root, "public/assets/manifest.json"), "utf8")) as { glb: { file: string } };
  return { level: KITCHEN_PILOT_STAMP.level, art: manifest.glb.file };
}

/** Problems with the committed stills, empty when they are current. */
export function stillProblems(root: string): string[] {
  let prov: Partial<StillKey>;
  try {
    prov = JSON.parse(readFileSync(join(root, "public/ui/title-still.json"), "utf8")) as Partial<StillKey>;
  } catch {
    return ["public/ui/title-still.json is missing: run scripts/ui/title-still.ts"];
  }
  const key = stillKey(root);
  const out: string[] = [];
  if (prov.level !== key.level) out.push(`title still made for level ${prov.level?.slice(0, 12)}, current level is ${key.level.slice(0, 12)}: regenerate it`);
  if (prov.art !== key.art) out.push(`title still made for art ${prov.art}, current art is ${key.art}: regenerate it`);
  return out;
}

if (process.argv[1]?.endsWith("title-still-key.ts")) {
  const root = new URL("../../", import.meta.url).pathname;
  const p = stillProblems(root);
  for (const e of p) console.error(`ERROR ${e}`);
  if (p.length) process.exit(1);
  console.log("title still is current");
}
