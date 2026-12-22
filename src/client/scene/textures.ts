// WebP pictures that stand beside the models: baked light and the shared materials.
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { fetchAsset } from "./assets";

export interface PictureOptions {
  /** Stored sRGB-encoded; the GPU decodes it before filtering. */
  srgb: boolean;
  /** Slower than this, in ms, is given up, so that a stalled download cannot hold back the models that need it. */
  timeout: number;
  priority?: RequestPriority;
}

/** Loads one picture as a texture with mipmaps; null if it fails or stalls. */
export async function loadPicture(scene: Scene, file: string, { srgb, timeout, priority = "auto" }: PictureOptions): Promise<Texture | null> {
  const bytes = await fetchAsset(file, priority, AbortSignal.timeout(timeout));
  if (!bytes || scene.isDisposed) return null;
  // Kept as long as the texture: Babylon reads it again when a lost WebGL context comes back.
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/webp" }));
  return new Promise((resolve) => {
    const giveUp = (reason?: string) => {
      clearTimeout(timer);
      console.warn(`picture ${file} failed to load`, reason);
      texture.dispose();
      resolve(null);
    };
    const timer = setTimeout(() => giveUp("timeout"), timeout);
    const texture: Texture = new Texture(url, scene, {
      invertY: false,
      samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      useSRGBBuffer: srgb,
      onLoad: () => {
        clearTimeout(timer);
        resolve(texture);
      },
      onError: giveUp,
    });
    texture.onDisposeObservable.addOnce(() => URL.revokeObjectURL(url));
  });
}
