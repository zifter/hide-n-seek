import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { FLAT } from "../../src/shared/maps/flat";
import { firstHitFraction } from "../../src/shared/los";
import { pointInSun } from "../../src/client/scene/dust";
import { applyLightmap } from "../../src/client/scene/lightmap";
import { sunBlockers } from "../../src/client/scene/lights";

describe("lightmaps", () => {
  it("scale only the environment light, and only on meshes with a second UV set", () => {
    const scene = new Scene(new NullEngine());
    const make = (name: string, uv2: boolean) => {
      const m = CreateBox(name, { size: 1 }, scene);
      m.material = new PBRMaterial(name, scene);
      if (uv2) m.setVerticesData(VertexBuffer.UV2Kind, new Float32Array(m.getTotalVertices() * 2));
      return m;
    };
    const floor = make("floor", true);
    const sofa = make("sofa", false);
    const light = new Texture(null, scene);
    expect(applyLightmap([floor, sofa], light)).toBe(1);
    const mat = floor.material as PBRMaterial;
    expect(mat.ambientTexture).toBe(light);
    expect(mat.ambientTextureImpactOnAnalyticalLights).toBe(0);
    expect(mat.useAmbientInGrayScale).toBe(false);
    expect((sofa.material as PBRMaterial).ambientTexture).toBeNull();
  });
});

describe("window dust", () => {
  it("hangs only where the sun reaches", () => {
    const sun: [number, number, number] = [-0.383, -0.566, 0.73];
    const blockers = sunBlockers(FLAT);
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const p = pointInSun(FLAT, sun, random);
      expect(p[1]).toBeGreaterThanOrEqual(-1e-6);
      const out: [number, number, number] = [p[0] - sun[0] * 12, p[1] - sun[1] * 12, p[2] - sun[2] * 12];
      expect(firstHitFraction(p, out, blockers), p.join()).toBeGreaterThanOrEqual(1);
    }
  });
});
