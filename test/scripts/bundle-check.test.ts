import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bundleProblems } from "../../scripts/bundle-check";

describe("bundle:check (redesign-game-ui 1.5, 1.8)", () => {
  it("passes with only the debug probe and fails on the dev hook or harness files", () => {
    const d = mkdtempSync(join(tmpdir(), "nooks-bundle-"));
    mkdirSync(join(d, "assets"));
    writeFileSync(join(d, "assets/index-a.js"), "window.__nooksDebug=Object.freeze({})");
    expect(bundleProblems(d)).toEqual([]);
    writeFileSync(join(d, "assets/index-b.js"), "window.__nooks=app");
    mkdirSync(join(d, "ui-harness"));
    writeFileSync(join(d, "ui-harness/index.html"), "x");
    expect(bundleProblems(d).join("\n")).toMatch(/development hook[\s\S]*UI harness|UI harness[\s\S]*development hook/);
  });
});
