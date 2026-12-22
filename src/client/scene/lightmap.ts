// Baked room light (improve-rendering D7): an optional image per asset on its second UV set, made by
// the asset artist. It scales only the environment light, so the key light, the sun and their shadows
// stay dynamic and are not darkened twice.
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Scene } from "@babylonjs/core/scene";
import { shareAmbientWithLightmap } from "./ambient-shade";

/** Files store half of the multiplier, so a bake can also brighten up to twice. */
export const LIGHTMAP_RANGE = 2;

/** A lightmap slower than this is given up, so that a stalled download cannot hold back its asset. */
const TIMEOUT_MS = 10_000;

/** Loads a lightmap; null if it fails or stalls (the asset is then drawn without it). */
export function loadLightmap(scene: Scene, file: string): Promise<Texture | null> {
  // WebGL1 cannot decode sRGB with mipmaps: the bake would come out too bright.
  if (scene.getEngine().version < 2) return Promise.resolve(null);
  return new Promise((resolve) => {
    const giveUp = (reason?: string) => {
      clearTimeout(timer);
      console.warn(`lightmap ${file} failed to load`, reason);
      texture.dispose();
      resolve(null);
    };
    const timer = setTimeout(() => giveUp("timeout"), TIMEOUT_MS);
    const texture: Texture = new Texture(`/assets/${file}`, scene, {
      invertY: false,
      samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      // Stored sRGB-encoded against banding; the GPU decodes it before filtering.
      useSRGBBuffer: true,
      onLoad: () => {
        clearTimeout(timer);
        resolve(texture);
      },
      onError: giveUp,
    });
    texture.coordinatesIndex = 1;
    texture.level = LIGHTMAP_RANGE;
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  });
}

/** Puts the lightmap on every material of the asset whose mesh has a second UV set; returns how many. */
export function applyLightmap(meshes: readonly AbstractMesh[], texture: Texture): number {
  const done = new Set<PBRMaterial>();
  for (const m of meshes) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || done.has(mat) || !m.isVerticesDataPresent(VertexBuffer.UV2Kind)) continue;
    // Replaces the material's own small-scale occlusion, which the bake covers.
    mat.ambientTexture = texture;
    mat.ambientTextureStrength = 1;
    mat.ambientTextureImpactOnAnalyticalLights = 0;
    mat.useAmbientInGrayScale = false;
    mat.useAmbientOcclusionFromMetallicTextureRed = false;
    shareAmbientWithLightmap(mat);
    done.add(mat);
  }
  return done.size;
}
