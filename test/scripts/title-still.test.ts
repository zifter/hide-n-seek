import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stillKey, stillProblems } from "../../scripts/ui/title-still-key";

const root = join(import.meta.dirname, "../..");

describe("title still staleness (redesign-game-ui 2.2a)", () => {
  it("the committed still matches the current level and art", () => {
    expect(stillProblems(root)).toEqual([]);
  });

  it("fails on a changed level hash or art file", () => {
    const d = mkdtempSync(join(tmpdir(), "nooks-still-"));
    cpSync(join(root, "public"), join(d, "public"), { recursive: true });
    const key = stillKey(root);
    writeFileSync(join(d, "public/ui/title-still.json"), JSON.stringify({ ...key, level: "0".repeat(64) }));
    expect(stillProblems(d).join("\n")).toMatch(/regenerate it/);
    writeFileSync(join(d, "public/ui/title-still.json"), JSON.stringify({ ...key, art: "kitchen.old.glb" }));
    expect(stillProblems(d).join("\n")).toMatch(/current art is/);
  });
});
