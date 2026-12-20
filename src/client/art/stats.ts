// GPU memory accounting and the dev stats overlay (rich-house-art D9, task 1.7): textures by their
// uploaded format (RGBA8 for PNG and canvas textures, +1/3 for mipmaps), geometry buffers as
// uploaded (after meshopt decoding), render targets (drawing buffer with MSAA samples, depth,
// post-processing targets) and the shadow map.
import * as THREE from "three";

export interface GpuBytes {
  textures: number;
  geometry: number;
  renderTargets: number;
  shadow: number;
  total: number;
  counts: { textures: number; geometries: number };
}

export interface TargetInfo {
  width: number;
  height: number;
  /** MSAA samples of the drawing buffer (1 = none). */
  samples: number;
  /** Extra full-size color targets (FXAA composer: 2). */
  extraTargets: number;
  shadowMapSize: number;
}

function textureBytes(t: THREE.Texture): number {
  const img = t.image as { width?: number; height?: number } | undefined;
  const w = img?.width ?? 0;
  const h = img?.height ?? 0;
  const mips = t.generateMipmaps && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter ? 4 / 3 : 1;
  return Math.round(w * h * (t.type === THREE.FloatType ? 16 : 4) * mips);
}

function geometryBytes(g: THREE.BufferGeometry): number {
  let n = 0;
  for (const a of Object.values(g.attributes)) n += (a as THREE.BufferAttribute).array.byteLength;
  if (g.index) n += g.index.array.byteLength;
  return n;
}

export function gpuMemory(scene: THREE.Object3D, t: TargetInfo): GpuBytes {
  const textures = new Set<THREE.Texture>();
  const geometries = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Sprite).isSprite && !(o as THREE.Line).isLine) return;
    if (m instanceof THREE.SkinnedMesh && m.skeleton.boneTexture) textures.add(m.skeleton.boneTexture);
    if (m.geometry) geometries.add(m.geometry as THREE.BufferGeometry);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) textures.add(v);
    }
  });
  const tex = [...textures].reduce((a, x) => a + textureBytes(x), 0);
  const geo = [...geometries].reduce((a, x) => a + geometryBytes(x), 0);
  const px = t.width * t.height;
  const renderTargets = px * 4 * t.samples + px * 4 * t.samples + px * 4 * t.extraTargets;
  const shadow = t.shadowMapSize * t.shadowMapSize * 4;
  return { textures: tex, geometry: geo, renderTargets, shadow, total: tex + geo + renderTargets + shadow, counts: { textures: textures.size, geometries: geometries.size } };
}

export const mb = (b: number) => `${(b / (1024 * 1024)).toFixed(1)} MB`;
