// `npm run bundle:check` (redesign-game-ui 1.5, 1.8): the production client contains no UI harness
// and no development hook. `window.__nooks` exists only in development builds; the read-only
// `__nooksDebug` probe is allowed because it is created only with the debug flag.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export function bundleProblems(dist: string): string[] {
  const out: string[] = [];
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(dist)) {
    const rel = relative(dist, f);
    if (/ui-harness|fixtures/.test(rel)) out.push(`${rel}: UI harness file in the production build`);
    if (rel.endsWith(".js") && /__nooks(?!Debug)\b/.test(readFileSync(f, "utf8"))) out.push(`${rel}: development hook __nooks in the production build`);
  }
  return out;
}

if (process.argv[1]?.endsWith("bundle-check.ts")) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const problems = bundleProblems(join(root, "dist/client"));
  for (const p of problems) console.error(`ERROR ${p}`);
  if (problems.length) process.exit(1);
  console.log("bundle:check ok (no UI harness, no development hook)");
}
