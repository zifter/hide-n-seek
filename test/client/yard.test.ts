import { readFileSync, statSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { GLASS, setYard, yardFor } from "../../src/client/scene/yard";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
/** Square metres of glass that face each way, as the scripts in assets/blender cut the panes. */
const PANES: Record<string, number> = {
  "house/walls-living": 2.3, "house/walls-kitchen": 2.3, "house/walls-bedroom": 2.3, "house/walls-nursery": 2.3, "house/walls-bathroom": 2, "house/walls-garden": 75, "house/walls-attic": 1.8,
};

let engine: NullEngine;
beforeAll(() => void (engine = new NullEngine()));
afterAll(() => engine.dispose());

describe("the yard outside the windows", () => {
  it.each(Object.keys(GLASS))("finds the panes of %s, and only them", async (asset) => {
    const scene = new Scene(engine);
    const file = `public/assets/${manifest.assets[asset]!.file}`;
    const meshes = (await loadAsset(scene, manifest.assets[asset]!, new Uint8Array(readFileSync(file))))!;
    setYard(meshes, asset, new Texture(null, scene), { time: 0, on: true, light: true });
    let area = 0;
    for (const m of meshes as Mesh[]) {
      if (!m.isVerticesDataPresent("glass")) continue;
      expect((m.material as PBRMaterial).pluginManager?.getPlugin("NooksYard")).toBeTruthy();
      const [glass, at, index] = [m.getVerticesData("glass")!, m.getVerticesData("position")!, m.getIndices()!];
      expect(glass.length).toBe(m.getTotalVertices());
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
        if (!(glass[a] && glass[b] && glass[c])) continue;
        const d = (p: number, q: number) => [0, 1, 2].map((k) => at[q * 3 + k]! - at[p * 3 + k]!);
        const [u, v] = [d(a, b), d(a, c)] as [number[], number[]];
        area += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
      }
    }
    expect(area).toBeGreaterThan(PANES[asset]! * 0.75);
    expect(area).toBeLessThan(PANES[asset]! * 1.6);
    scene.dispose();
  });

  it("lets nothing of what was painted on the glass before show through", async () => {
    const scene = new Scene(engine);
    const asset = "house/walls-kitchen";
    const meshes = (await loadAsset(scene, manifest.assets[asset]!, new Uint8Array(readFileSync(`public/assets/${manifest.assets[asset]!.file}`))))!;
    setYard(meshes, asset, new Texture(null, scene), { time: 0, on: true, light: true });
    const plugin = meshes.map((m) => (m.material as PBRMaterial | null)?.pluginManager?.getPlugin("NooksYard")).find(Boolean)!;
    const draw = plugin.getCustomCode("fragment")!.CUSTOM_FRAGMENT_BEFORE_FOG!;
    // The old colour is read only where the pane ends, by the one line that puts the yard in its place.
    expect(draw.match(/finalColor\.rgb/g)).toHaveLength(2);
    expect(draw).toContain("finalColor.rgb = mix(finalColor.rgb, yard, glass);");
    scene.dispose();
  });

  it("asks for the picture only for rooms with clear windows, and it stays small", () => {
    expect(yardFor(new Scene(engine), "house/walls-library")).toBeNull();
    expect(statSync("public/assets/env/yard.webp").size).toBeLessThan(120_000);
  });
});
