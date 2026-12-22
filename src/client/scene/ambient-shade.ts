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
import { lightGrid, lightGridSlowly, PLAIN_LIGHT, type LightGrid } from "./area-light";
import { OCCLUSION_CELL, occlusionGrid, occlusionGridSlowly, type OcclusionGrid } from "./occlusion";

const NAME = "NooksAmbientShade";
/** The least environment light left in the most closed-in place: hiders stay visible (spec Fair brightness). */
export const SHADE_FLOOR = 0.35;

/** The shade and the light of one map. */
export interface MapLight {
  shade: OcclusionGrid;
  light: LightGrid;
}
interface Uploaded extends MapLight {
  shadeMap: RawTexture3D;
  softMap: RawTexture3D;
  directMap: RawTexture3D;
}

class AmbientShadePlugin extends MaterialPluginBase {
  /** How strongly this shade applies to the environment light: less where a lightmap also does it. */
  ambient = 1;

  constructor(
    material: Material,
    private readonly shade: Uploaded,
  ) {
    super(material, NAME, 210, undefined, true, true);
  }
  override getClassName(): string {
    return NAME;
  }
  override getSamplers(samplers: string[]): void {
    samplers.push("shadeGrid", "softGrid", "directGrid");
  }
  override getUniforms() {
    return {
      ubo: [{ name: "shadeMin", size: 3, type: "vec3" }, { name: "shadeScale", size: 3, type: "vec3" }, { name: "lightMin", size: 3, type: "vec3" }, { name: "lightScale", size: 3, type: "vec3" }, { name: "shadeAmbient", size: 1, type: "float" }],
      // For the materials that are compiled without uniform buffers.
      fragment: "uniform vec3 shadeMin;\nuniform vec3 shadeScale;\nuniform vec3 lightMin;\nuniform vec3 lightScale;\nuniform float shadeAmbient;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    for (const [name, { min, size, cell }] of [["shade", this.shade.shade], ["light", this.shade.light]] as const) {
      ubo.updateFloat3(`${name}Min`, min[0], min[1], min[2]);
      ubo.updateFloat3(`${name}Scale`, 1 / (size[0] * cell), 1 / (size[1] * cell), 1 / (size[2] * cell));
    }
    ubo.updateFloat("shadeAmbient", this.ambient);
    ubo.setTexture("shadeGrid", this.shade.shadeMap);
    ubo.setTexture("softGrid", this.shade.softMap);
    ubo.setTexture("directGrid", this.shade.directMap);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform highp sampler3D shadeGrid;\nuniform mediump sampler3D softGrid;\nuniform mediump sampler3D directGrid;",
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifndef UNLIT
{
  // The light of the area, a little in front of the surface: never that of the room behind a wall.
  vec3 lightAt = (vPositionW + normalW * 0.075 - lightMin) * lightScale;
  vec3 softLight = texture(softGrid, lightAt).rgb * ${(255 / 127).toFixed(6)};
  vec3 directLight = texture(directGrid, lightAt).rgb * ${(255 / 127).toFixed(6)};
  float open = texture(shadeGrid, (vPositionW + normalW * ${(OCCLUSION_CELL * 0.6).toFixed(3)} - shadeMin) * shadeScale).r;
  float shade = mix(${SHADE_FLOOR.toFixed(2)}, 1.0, open * open * open);
#ifdef REFLECTION
  float ambientShade = mix(1.0, shade, shadeAmbient);
  finalIrradiance *= ambientShade * softLight;
  finalRadianceScaled *= ambientShade * softLight;
#endif
  // The key light stands for a wide soft source, so close surroundings take part of it too.
  finalDiffuse *= mix(1.0, shade, 0.65) * directLight;
#ifdef SPECULARTERM
  finalSpecularScaled *= directLight;
#endif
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

/** The worker's answer is waited for this long; then the game also works it out itself, between frames. */
const WORKER_MS = 10_000;

/** No shade anywhere, until a map's own grid is ready. */
export const NO_SHADE: OcclusionGrid = { size: [4, 1, 1], min: [0, 0, 0], cell: 1000, values: new Uint8Array(4).fill(255) };

export const NO_LIGHT: MapLight = { shade: NO_SHADE, light: PLAIN_LIGHT };

/** The shade and light grids of a map, worked out beside the game where the browser can. Never holds up a frame. */
export function mapLight({ boxes, bounds, rooms, placements }: MapDef): Promise<MapLight> {
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let over = false;
    const finish = (light: MapLight | null) => {
      if (over || !light) return;
      over = true;
      clearTimeout(timer);
      worker?.terminate();
      resolve(light);
    };
    let asked = false;
    const here = () => {
      if (asked) return;
      asked = true;
      void (async () => {
        const shade = await occlusionGridSlowly(boxes, bounds, () => over);
        const light = await lightGridSlowly({ boxes, bounds, rooms, placements }, () => over);
        finish(shade && light && { shade, light });
      })();
    };
    const timer = setTimeout(here, WORKER_MS);
    try {
      worker = new Worker(new URL("./occlusion-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<MapLight>) => finish(e.data);
      worker.onerror = here;
      worker.postMessage({ boxes, bounds, rooms, placements });
    } catch {
      here();
    }
  });
}

export interface AmbientShade {
  /** From now on the shade and the light are those of another map. Frozen materials show it once they are frozen again. */
  setLight(light: MapLight): void;
  dispose(): void;
}

/** Shades every PBR material made in `scene` from now on. */
export function createAmbientShade(scene: Scene, map: MapDef): AmbientShade {
  // 3D textures need WebGL2; the rare browser without it draws the rooms without this shade.
  if (scene.getEngine().version < 2) return { setLight: () => {}, dispose: () => {} };
  const volume = ([nx, ny, nz]: readonly number[], values: Uint8Array, format: number) => {
    const texture = new RawTexture3D(values, nx!, ny!, nz!, format, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
    texture.wrapU = texture.wrapV = texture.wrapR = Texture.CLAMP_ADDRESSMODE;
    return texture;
  };
  const upload = ({ shade, light }: MapLight): Uploaded => ({
    shade,
    light,
    shadeMap: volume(shade.size, shade.values, Constants.TEXTUREFORMAT_R),
    softMap: volume(light.size, light.soft, Constants.TEXTUREFORMAT_RGBA),
    directMap: volume(light.size, light.direct, Constants.TEXTUREFORMAT_RGBA),
  });
  const free = ({ shadeMap, softMap, directMap }: Uploaded) => [shadeMap, softMap, directMap].forEach((t) => t.dispose());
  const shade = upload({ shade: occlusionGrid(map.boxes, map.bounds), light: lightGrid(map) });
  RegisterMaterialPlugin(NAME, (material) => (material instanceof PBRBaseMaterial && material.getScene() === scene ? new AmbientShadePlugin(material, shade) : null));
  return {
    setLight(light) {
      const old = { ...shade };
      Object.assign(shade, upload(light));
      free(old);
    },
    dispose() {
      UnregisterMaterialPlugin(NAME);
      free(shade);
    },
  };
}
