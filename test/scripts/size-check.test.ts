import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SourceMapGenerator } from "source-map-js";
import { category, checkSizes, interfaceBytes, type Budget } from "../../scripts/size-check";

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

function withMap(d: string, uiChars: number) {
  // One bundle: the first part maps to src/client/ui/x.ts, the rest to src/client/game/y.ts.
  const ui = Array.from(randomBytes(uiChars), (b) => String.fromCharCode(97 + (b % 26))).join("");
  const rest = "console.log(2);".repeat(200);
  const code = ui + rest;
  const gen = new SourceMapGenerator({ file: "index-u.js" });
  gen.addMapping({ generated: { line: 1, column: 0 }, original: { line: 1, column: 0 }, source: "../../src/client/ui/x.ts" });
  gen.addMapping({ generated: { line: 1, column: ui.length }, original: { line: 1, column: 0 }, source: "../../src/client/game/y.ts" });
  writeFileSync(join(d, "assets/index-u.js"), code);
  writeFileSync(join(d, "assets/index-u.js.map"), gen.toString());
}

describe("size:check interface limits (redesign-game-ui 1.7)", () => {
  it("keeps the title stills in their own category", () => {
    expect(category("ui/title-1600.webp")).toBe("ui-images");
    expect(category("assets/index-abc.js")).toBe("js");
  });

  it("measures interface code through the source maps and limits it", () => {
    const d = dist();
    const b = budget(8_000_000);
    b.required = ["ui"];
    b.categories.ui = 30_720;
    expect(checkSizes(d, b).errors.join("\n")).toMatch(/ui: no interface code found/);
    withMap(d, 2_000);
    const ok = checkSizes(d, b);
    expect(ok.errors).toEqual([]);
    expect(ok.totals.ui).toBeGreaterThan(0);
    expect(ok.totals.ui!).toBe(interfaceBytes(d));
    b.categories.ui = 100;
    expect(checkSizes(d, b).errors.join("\n")).toMatch(/ui: \d+ B over the budget of 100 B/);
  });

  it("the repository budget keeps the interface limits", async () => {
    const { readFileSync } = await import("node:fs");
    const b = JSON.parse(readFileSync(new URL("../../size-budget.json", import.meta.url), "utf8")) as Budget;
    expect(b.categories).toMatchObject({ ui: 30_720, css: 10_240, html: 3_584, "ui-images": 133_120, fonts: 45_056 });
    expect(b.required).toContain("ui");
  });
});
