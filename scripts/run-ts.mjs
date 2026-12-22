// Runs a TypeScript tool with the game's shared code: node scripts/run-ts.mjs <file.ts> [args].
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "nooks-"));
const out = join(dir, "tool.mjs");
await build({ entryPoints: [resolve(process.argv[2])], outfile: out, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
process.argv.splice(1, 2, process.argv[2]);
try {
  await import(pathToFileURL(out).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
