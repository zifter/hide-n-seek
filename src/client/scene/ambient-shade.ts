// Ambient occlusion from the map (improve-rendering D5): every physically based material, static or
// moving, looks up how open the air is in front of it and dims the environment light, and the direct
// light about two thirds as much. It is one texture read and the same on every quality level, so nobody is darker on one level than on another.
import { Constants } from "@babylonjs/core/Engines/constants";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { RegisterMaterialPlugin, UnregisterMaterialPlugin } from "@babylonjs/core/Materials/materialPluginManager";
import { PBRBaseMaterial } from "@babylonjs/core/Materials/PBR/pbrBaseMaterial";
import { RawTexture3D } from "@babylonjs/core/Materials/Textures/rawTexture3D";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Scene } from "@babylonjs/core/scene";
import type { MapDef } from "../../shared/maps/types";
import { OCCLUSION_CELL, occlusionGrid, type OcclusionGrid } from "./occlusion";

const NAME = "NooksAmbientShade";
/** The least environment light left in the most closed-in place: hiders stay visible (spec Fair brightness). */
export const SHADE_FLOOR = 0.35;

class AmbientShadePlugin extends MaterialPluginBase {
  /** How strongly this shade applies to the environment light: less where a lightmap also does it. */
  ambient = 1;

  constructor(
    material: Material,
    private readonly texture: RawTexture3D,
    private readonly grid: OcclusionGrid,
  ) {
    super(material, NAME, 210, undefined, true, true);
  }
  override getClassName(): string {
    return NAME;
  }
  override getSamplers(samplers: string[]): void {
    samplers.push("shadeGrid");
  }
  override getUniforms() {
    return {
      ubo: [{ name: "shadeMin", size: 3, type: "vec3" }, { name: "shadeScale", size: 3, type: "vec3" }, { name: "shadeAmbient", size: 1, type: "float" }],
      // For the materials that are compiled without uniform buffers.
      fragment: "uniform vec3 shadeMin;\nuniform vec3 shadeScale;\nuniform float shadeAmbient;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    const { min, size, cell } = this.grid;
    ubo.updateFloat3("shadeMin", min[0], min[1], min[2]);
    ubo.updateFloat3("shadeScale", 1 / (size[0] * cell), 1 / (size[1] * cell), 1 / (size[2] * cell));
    ubo.updateFloat("shadeAmbient", this.ambient);
    ubo.setTexture("shadeGrid", this.texture);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform highp sampler3D shadeGrid;",
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifndef UNLIT
{
  float open = texture(shadeGrid, (vPositionW + normalW * ${(OCCLUSION_CELL * 0.6).toFixed(3)} - shadeMin) * shadeScale).r;
  float shade = mix(${SHADE_FLOOR.toFixed(2)}, 1.0, open * open * open);
#ifdef REFLECTION
  float ambientShade = mix(1.0, shade, shadeAmbient);
  finalIrradiance *= ambientShade;
  finalRadianceScaled *= ambientShade;
#endif
  // The key light stands for a wide soft source, so close surroundings take part of it too.
  finalDiffuse *= mix(1.0, shade, 0.65);
}
#endif
`,
    };
  }
}

/** With a baked lightmap half of this shade stays: the bake is coarser than the grid in corners. */
export function shareAmbientWithLightmap(material: Material): void {
  const plugin = material.pluginManager?.getPlugin<AmbientShadePlugin>(NAME);
  if (plugin) plugin.ambient = 0.5;
}

/** Shades every PBR material made in `scene` from now on; returns its removal. */
export function createAmbientShade(scene: Scene, map: MapDef): () => void {
  // 3D textures need WebGL2; the rare browser without it draws the flat without this shade.
  if (scene.getEngine().version < 2) return () => {};
  const grid = occlusionGrid(map.boxes, map.bounds);
  const [nx, ny, nz] = grid.size;
  const texture = new RawTexture3D(grid.values, nx, ny, nz, Constants.TEXTUREFORMAT_R, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = texture.wrapR = Texture.CLAMP_ADDRESSMODE;
  RegisterMaterialPlugin(NAME, (material) => (material instanceof PBRBaseMaterial && material.getScene() === scene ? new AmbientShadePlugin(material, texture, grid) : null));
  return () => {
    UnregisterMaterialPlugin(NAME);
    texture.dispose();
  };
}
