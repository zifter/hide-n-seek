import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { category, checkSizes, type Budget } from "../../scripts/size-check";

function dist(): string {
  const d = mkdtempSync(join(tmpdir(), "nooks-dist-"));
  mkdirSync(join(d, "assets"));
  writeFileSync(join(d, "index.html"), "<!doctype html><title>Nooks</title>");
  writeFileSync(join(d, "assets/index-abc.js"), "console.log(1);".repeat(2000));
  writeFileSync(join(d, "assets/index-abc.css"), "body{margin:0}".repeat(100));
  writeFileSync(join(d, "assets/manifest.json"), JSON.stringify({ a: 1 }));
  writeFileSync(join(d, "assets/kitchen.123.glb"), Buffer.alloc(300_000, 7));
  writeFileSync(join(d, "assets/index-abc.js.map"), "x".repeat(10_000));
  return d;
}

const budget = (total: number): Budget => ({ total, perFile: 2_000_000, categories: { html: 20_000, js: 450_000, css: 20_000, manifest: 20_000, level: 1_500_000 }, deploy: { maxFiles: 20_000, maxFileBytes: 26_214_400 } });

describe("size:check (rich-house-art 1.6)", () => {
  it("classifies first-visit files and skips source maps", () => {
    expect(category("assets/kitchen.123.glb")).toBe("level");
    expect(category("assets/manifest.json")).toBe("manifest");
    expect(category("assets/provenance.json")).toBeNull();
    expect(category("assets/index-abc.js.map")).toBeNull();
    expect(category("assets/meshopt_decoder.js")).toBe("decoders");
  });

  it("passes within the budget and prints per-category totals (Brotli for text, raw for binaries)", () => {
    const r = checkSizes(dist(), budget(8_000_000));
    expect(r.errors).toEqual([]);
    expect(r.totals.level).toBe(300_000);
    expect(r.totals.js!).toBeLessThan(30_000);
  });

  it("fails when the budget is lowered below the current total", () => {
    const d = dist();
    const total = checkSizes(d, budget(8_000_000)).total;
    expect(checkSizes(d, budget(total - 1)).errors.join("\n")).toMatch(/total \d+ B over the budget/);
  });

  it("fails on a file over the per-file budget", () => {
    const b = budget(8_000_000);
    b.perFile = 100_000;
    expect(checkSizes(dist(), b).errors.join("\n")).toMatch(/kitchen\.123\.glb: 300000 B over the per-file budget/);
  });
});
