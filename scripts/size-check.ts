// `npm run size:check` (rich-house-art D9): every byte of a first visit, from the built client in
// dist/client: HTML, JS and CSS bundles (Brotli), fonts, decoders, the asset manifest and the
// level's art (raw: binary types are not compressed by the Worker). Fails when a category, the
// total or a single file exceeds size-budget.json, or the Workers Static Assets deploy limits
// (files per deploy and bytes per file) are exceeded. `--no-build` reuses dist/client.
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";
import { SourceMapConsumer, type RawSourceMap } from "source-map-js";

export interface Budget {
  total: number;
  perFile: number;
  categories: Record<string, number>;
  /** Categories that must exist in a build (the interface chunk must never fall back into the main bundle). */
  required?: string[];
  deploy: { maxFiles: number; maxFileBytes: number };
}

export interface Row {
  file: string;
  category: string;
  raw: number;
  sent: number;
}

const TEXT = /\.(html|js|css|json|svg|txt|map)$/;

export function category(file: string): string | null {
  if (file.endsWith(".map")) return null; // source maps are not downloaded by players
  if (/^assets\/provenance\.json$|^assets\/manifest\.json$/.test(file)) return file.endsWith("manifest.json") ? "manifest" : null;
  if (/^assets\/.*\.(glb|bin|ktx2|png|webp)$/.test(file)) return "level";
  if (/\.(woff2?|ttf|otf)$/.test(file)) return "fonts";
  if (/(meshopt|basis|ktx2|draco).*\.(js|wasm)$/.test(file)) return "decoders";
  // The title stills have their own limit (redesign-game-ui D14).
  if (/^ui\/.*\.(webp|png|jpg)$/.test(file)) return "ui-images";
  if (file.endsWith(".html")) return "html";
  if (file.endsWith(".js")) return "js";
  if (file.endsWith(".css")) return "css";
  return "other";
}

function walk(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((f) => {
    const full = join(dir, f);
    return statSync(full).isDirectory() ? walk(full, root) : [relative(root, full)];
  });
}

export function measure(dist: string): Row[] {
  return walk(dist).flatMap((file) => {
    const cat = category(file);
    const buf = readFileSync(join(dist, file));
    if (!cat) return [];
    const sent = TEXT.test(file) ? brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength : buf.byteLength;
    return [{ file, category: cat, raw: buf.byteLength, sent }];
  });
}

const brotli = (buf: Buffer | string) => brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;

/**
 * Interface code inside the JS bundles (redesign-game-ui D14): the generated code that the source
 * maps attribute to `src/client/ui/`, Brotli-compressed together. A sub-measure of `js`, so it is
 * reported and limited but not added to the total.
 */
export function interfaceBytes(dist: string, test: RegExp = /src\/client\/ui\//): number {
  let code = "";
  for (const file of walk(dist)) {
    if (!file.endsWith(".js") || !all(dist).includes(`${file}.map`)) continue;
    const js = readFileSync(join(dist, file), "utf8").split("\n");
    let map: SourceMapConsumer;
    try {
      map = new SourceMapConsumer(JSON.parse(readFileSync(join(dist, `${file}.map`), "utf8")) as RawSourceMap);
    } catch {
      continue; // not a source map we can read: nothing attributed
    }
    const segs: { line: number; col: number; ui: boolean }[] = [];
    map.eachMapping((m) => segs.push({ line: m.generatedLine, col: m.generatedColumn, ui: !!m.source && test.test(m.source) }), null, SourceMapConsumer.GENERATED_ORDER);
    for (let i = 0; i < segs.length; i++) {
      const a = segs[i]!;
      if (!a.ui) continue;
      const b = segs[i + 1];
      const line = js[a.line - 1] ?? "";
      code += b && b.line === a.line ? line.slice(a.col, b.col) : line.slice(a.col) + "\n";
    }
  }
  return code ? brotli(code) : 0;
}

const all = (dist: string) => walk(dist);

export function checkSizes(dist: string, budget: Budget): { rows: Row[]; totals: Record<string, number>; total: number; errors: string[]; fileCount: number } {
  const rows = measure(dist);
  const all = walk(dist);
  const totals: Record<string, number> = {};
  for (const r of rows) totals[r.category] = (totals[r.category] ?? 0) + r.sent;
  const total = rows.reduce((a, r) => a + r.sent, 0);
  const errors: string[] = [];
  for (const [c, v] of Object.entries(totals)) {
    const lim = budget.categories[c];
    if (lim !== undefined && v > lim) errors.push(`${c}: ${v} B over the budget of ${lim} B`);
  }
  // Derived: interface code inside the bundles (not part of the total).
  if (budget.categories.ui !== undefined) {
    const ui = interfaceBytes(dist);
    if (ui > 0) totals.ui = ui;
    if (ui > budget.categories.ui) errors.push(`ui: ${ui} B over the budget of ${budget.categories.ui} B`);
  }
  for (const c of budget.required ?? []) if (!(c in totals)) errors.push(`${c}: no interface code found in the build (source maps attribute nothing to src/client/ui)`);
  if (total > budget.total) errors.push(`total ${total} B over the budget of ${budget.total} B`);
  for (const r of rows) if (r.sent > budget.perFile) errors.push(`${r.file}: ${r.sent} B over the per-file budget of ${budget.perFile} B`);
  if (all.length > budget.deploy.maxFiles) errors.push(`${all.length} files exceed the Workers Static Assets limit of ${budget.deploy.maxFiles}`);
  for (const f of all) {
    const n = statSync(join(dist, f)).size;
    if (n > budget.deploy.maxFileBytes) errors.push(`${f}: ${n} B exceeds the Workers Static Assets per-file limit`);
  }
  return { rows, totals, total, errors, fileCount: all.length };
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

function main(): void {
  const root = fileURLToPath(new URL("../", import.meta.url));
  if (!process.argv.includes("--no-build")) execSync("npx vite build", { cwd: root, stdio: "inherit" });
  const budgetAt = process.argv.indexOf("--budget");
  const budget = JSON.parse(readFileSync(budgetAt > 0 ? process.argv[budgetAt + 1]! : join(root, "size-budget.json"), "utf8")) as Budget;
  const r = checkSizes(join(root, "dist/client"), budget);
  console.log("category | sent (Brotli for text) | budget");
  for (const c of Object.keys({ ...budget.categories, ...r.totals })) console.log(`${c} | ${kb(r.totals[c] ?? 0)} | ${budget.categories[c] !== undefined ? kb(budget.categories[c]!) : "-"}`);
  console.log(`total | ${kb(r.total)} | ${kb(budget.total)}   (${r.fileCount} files)`);
  const baselinePath = join(root, "size-baseline.json");
  try {
    const base = JSON.parse(readFileSync(baselinePath, "utf8")) as { commit: string; categories: Record<string, number> };
    const d = (n: number) => `${n >= 0 ? "+" : ""}${kb(n)}`;
    console.log(`delta against size-baseline.json (${base.commit}):`);
    for (const c of Object.keys({ ...base.categories, ...r.totals })) console.log(`  ${c}: ${d((r.totals[c] ?? 0) - (base.categories[c] ?? 0))}`);
  } catch {
    // no baseline: nothing to compare
  }
  for (const row of [...r.rows].sort((a, b) => b.sent - a.sent).slice(0, 8)) console.log(`  ${row.file}: ${kb(row.sent)} (raw ${kb(row.raw)})`);
  for (const e of r.errors) console.error(`ERROR ${e}`);
  if (r.errors.length) process.exit(1);
}

if (process.argv[1]?.endsWith("size-check.ts")) main();
