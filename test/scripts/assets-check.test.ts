import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAssets, DEFAULT_PATHS, type CheckPaths } from "../../scripts/assets/check";

function fixture(): CheckPaths {
  const dir = mkdtempSync(join(tmpdir(), "nooks-assets-"));
  cpSync(DEFAULT_PATHS.assetsDir, join(dir, "public/"), { recursive: true });
  cpSync(DEFAULT_PATHS.licensesDir, join(dir, "licenses/"), { recursive: true });
  cpSync(DEFAULT_PATHS.lock, join(dir, "lock.json"));
  cpSync(DEFAULT_PATHS.catalog, join(dir, "catalog.json"));
  return { assetsDir: join(dir, "public/"), licensesDir: join(dir, "licenses/"), lock: join(dir, "lock.json"), catalog: join(dir, "catalog.json") };
}

const edit = (file: string, f: (j: Record<string, any>) => void) => {
  const j = JSON.parse(readFileSync(file, "utf8"));
  f(j);
  writeFileSync(file, JSON.stringify(j));
};

describe("assets:check, the license evidence chain (rich-house-art 1.2)", () => {
  it("passes on the kitchen set", () => {
    expect(checkAssets()).toEqual([]);
  });

  it("fails on a shipped file without a provenance record", () => {
    const p = fixture();
    writeFileSync(p.assetsDir + "extra.glb", "x");
    expect(checkAssets(p).join("\n")).toMatch(/extra\.glb has no provenance entry/);
  });

  it("fails on a changed source (archive) hash", () => {
    const p = fixture();
    edit(p.lock, (j) => (j.packs["kaykit-restaurant"].files["crate_buns.gltf"] = "0".repeat(64)));
    expect(checkAssets(p).join("\n")).toMatch(/crate_buns\.gltf hash does not match the lock/);
  });

  it("fails on a changed license text", () => {
    const p = fixture();
    writeFileSync(p.licensesDir + "kaykit-furniture.txt", "All rights reserved.");
    expect(checkAssets(p).join("\n")).toMatch(/kaykit-furniture: license text changed/);
  });

  it("fails on a non-CC0 license", () => {
    const p = fixture();
    edit(p.lock, (j) => (j.packs["kaykit-furniture"].license = "CC-BY-4.0"));
    expect(checkAssets(p).join("\n")).toMatch(/license CC-BY-4.0 is not allowed/);
  });

  it("fails when the catalog names a pack that is not locked", () => {
    const p = fixture();
    edit(p.catalog, (j) => (j.packs.q = "quaternius-furniture"));
    expect(checkAssets(p).join("\n")).toMatch(/pack quaternius-furniture is not in the source lock/);
  });

  it("fails when a shipped file differs from its provenance hash", () => {
    const p = fixture();
    const prov = JSON.parse(readFileSync(p.assetsDir + "provenance.json", "utf8"));
    const glb = Object.keys(prov.files).find((f) => f.endsWith(".glb"))!;
    writeFileSync(p.assetsDir + glb, "tampered");
    expect(checkAssets(p).join("\n")).toMatch(/sha256 differs from its provenance entry/);
  });
});
