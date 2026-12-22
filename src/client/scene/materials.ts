// Materials made in code (improve-rendering D4): physically based like the GLBs, so placeholders,
// the ceiling and the first-person net take the same room light, and all colours are linear.
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Quality } from "./quality";

/** A plain non-metal; `color` is linear. */
export function matte(scene: Scene, name: string, color: Color3, roughness = 0.85): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = color;
  m.metallic = 0;
  m.roughness = roughness;
  return m;
}

/** Frozen materials keep their old lights and shadow maps: re-freezing makes them pick up new ones. */
export function refreezeMaterials(scene: Scene): void {
  for (const m of scene.materials) {
    if (!m.isFrozen) continue;
    m.unfreeze();
    m.freeze();
  }
}

export function anisotropy(q: Quality): number {
  return q === "high" ? 16 : q === "medium" ? 8 : 4;
}

/** Keeps every surface texture, loaded now or later, at the level's anisotropic filtering. */
export function createTextureFiltering(scene: Scene, quality: Quality): { setQuality(q: Quality): void; dispose(): void } {
  let level = anisotropy(quality);
  const apply = (t: unknown) => {
    if (t instanceof Texture) t.anisotropicFilteringLevel = level;
  };
  scene.textures.forEach(apply);
  const obs = scene.onNewTextureAddedObservable.add(apply);
  return {
    setQuality(q) {
      level = anisotropy(q);
      scene.textures.forEach(apply);
    },
    dispose() {
      scene.onNewTextureAddedObservable.remove(obs);
    },
  };
}
