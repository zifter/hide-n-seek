// Lights and shadows (rebuild-on-babylon D6, spec game-rendering): one directional key light with a
// PCF shadow generator (2048 on High, 1024 on Low), one hemispheric fill, ACES tone mapping. No
// painted or blob shadows.
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Bounds } from "../../shared/geom";
import type { Quality } from "./stage";

export function shadowMapSize(q: Quality): number {
  return q === "high" ? 2048 : 1024;
}

export interface Lighting {
  key: DirectionalLight;
  fill: HemisphericLight;
  shadows: ShadowGenerator;
  addCaster(mesh: AbstractMesh): void;
  removeCaster(mesh: AbstractMesh): void;
  setQuality(q: Quality): void;
  dispose(): void;
}

export function createLighting(scene: Scene, bounds: Bounds, quality: Quality): Lighting {
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.0;

  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  // Low afternoon sun through the windows of the south side.
  const key = new DirectionalLight("key", new Vector3(-0.35, -1, 0.45).normalize(), scene);
  key.position = new Vector3(cx + 4, 12, cz - 6);
  key.intensity = 1.3;
  key.diffuse = new Color3(1, 0.93, 0.82);
  key.autoCalcShadowZBounds = true;

  const fill = new HemisphericLight("fill", new Vector3(0.1, 1, -0.2), scene);
  fill.intensity = 0.8;
  fill.diffuse = new Color3(0.86, 0.9, 1);
  fill.groundColor = new Color3(0.42, 0.33, 0.26);

  const casters = new Set<AbstractMesh>();
  let shadows = make(quality);

  function make(q: Quality): ShadowGenerator {
    const g = new ShadowGenerator(shadowMapSize(q), key);
    g.usePercentageCloserFiltering = true;
    g.filteringQuality = q === "high" ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
    g.bias = 0.002;
    g.normalBias = 0.02;
    g.darkness = 0.25;
    for (const m of casters) g.addShadowCaster(m, true);
    return g;
  }

  const api: Lighting = {
    key,
    fill,
    get shadows() {
      return shadows;
    },
    addCaster(mesh) {
      casters.add(mesh);
      shadows.addShadowCaster(mesh, true);
    },
    removeCaster(mesh) {
      casters.delete(mesh);
      shadows.removeShadowCaster(mesh, true);
    },
    setQuality(q) {
      if (shadows.getShadowMap()?.getSize().width === shadowMapSize(q)) return;
      shadows.dispose();
      shadows = make(q);
    },
    dispose() {
      shadows.dispose();
      key.dispose();
      fill.dispose();
    },
  };
  return api;
}
