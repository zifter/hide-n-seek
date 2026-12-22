// Baked room light (improve-rendering D7): an optional image per asset on its second UV set, made by
// the asset artist. It scales only the environment light, so the key light, the sun and their shadows
// stay dynamic and are not darkened twice.
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Scene } from "@babylonjs/core/scene";
import { shareAmbientWithLightmap } from "./ambient-shade";
import { loadPicture } from "./textures";

/** Files store half of the multiplier, so a bake can also brighten up to twice. */
export const LIGHTMAP_RANGE = 2;

/** A lightmap slower than this is given up, so that a stalled download cannot hold back its asset. */
const TIMEOUT_MS = 10_000;

/** Loads a lightmap; null if it fails or stalls (the asset is then drawn without it). */
export async function loadLightmap(scene: Scene, file: string): Promise<Texture | null> {
  // WebGL1 cannot decode sRGB with mipmaps: the bake would come out too bright.
  if (scene.getEngine().version < 2) return null;
  const texture = await loadPicture(scene, file, { srgb: true, timeout: TIMEOUT_MS, priority: "high" });
  if (!texture) return null;
  texture.coordinatesIndex = 1;
  texture.level = LIGHTMAP_RANGE;
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  return texture;
}

/** Puts the lightmap on every material of the asset whose mesh has a second UV set; returns how many. */
export function applyLightmap(meshes: readonly AbstractMesh[], texture: Texture): number {
  const done = new Set<PBRMaterial>();
  const replaced = new Set<BaseTexture>();
  for (const m of meshes) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || done.has(mat) || !m.isVerticesDataPresent(VertexBuffer.UV2Kind)) continue;
    // Replaces the material's own small-scale occlusion, which the bake covers.
    if (mat.ambientTexture) replaced.add(mat.ambientTexture);
    mat.ambientTexture = texture;
    mat.ambientTextureStrength = 1;
    mat.ambientTextureImpactOnAnalyticalLights = 0;
    mat.useAmbientInGrayScale = false;
    mat.useAmbientOcclusionFromMetallicTextureRed = false;
    shareAmbientWithLightmap(mat);
    done.add(mat);
  }
  // Nothing else would free them. A picture that the roughness also uses stays: it is counted.
  for (const t of replaced) t.dispose();
  return done.size;
}
