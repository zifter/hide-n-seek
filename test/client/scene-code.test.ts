import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inlineImports, listed } from "../../scripts/scene-code-inline";

const modules = listed(readFileSync("src/client/scene/scene-code.ts", "utf8"));
const read = (file: string) => {
  const id = `${process.cwd()}/node_modules/@babylonjs/${file}`;
  return inlineImports(readFileSync(id, "utf8"), id, modules);
};

describe("scene code in the game file", () => {
  // Fails when an update of Babylon.js moves or renames these imports.
  it("answers Babylon's own imports of the shaders and the loader", () => {
    for (const [file, spec] of [
      ["core/Materials/PBR/pbrBaseMaterial.pure.js", "../../Shaders/pbr.fragment.js"],
      ["core/Lights/Shadows/shadowGenerator.js", "../../Shaders/shadowMap.fragment.js"],
      ["core/Materials/Textures/Loaders/textureLoaderManager.js", "./envTextureLoader.js"],
      ["loaders/glTF/2.0/glTFLoader.pure.js", "./pbrMaterialLoadingAdapter.js"],
    ] as const) {
      const out = read(file);
      expect(out, file).toMatch(new RegExp(`import \\* as __sceneCode\\d+ from "${spec.replace(/\./g, "\\.")}";`));
      expect(out, file).not.toContain(`import("${spec}")`);
    }
  });

  it("leaves the shaders of other engines as separate files", () => {
    expect(read("core/Materials/PBR/pbrBaseMaterial.pure.js")).toContain('import("../../ShadersWGSL/pbr.fragment.js")');
  });
});
