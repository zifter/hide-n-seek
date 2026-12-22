// Accepted GLB assets (rebuild-on-babylon D6). `public/assets/manifest.json` lists the assets the
// owner has accepted; a placement whose asset is listed is drawn from its GLB, any other placement
// from its collision boxes in a flat placeholder material. The glTF loader is imported only when
// there is something to load.
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";

export interface AssetEntry {
  /** Path under /assets/, e.g. "furniture/sofa.glb". */
  file: string;
  /** Distance (m) at which LOD1 replaces LOD0. */
  lodDistance?: number;
  /** Baked room light on the second UV set, under /assets/ (improve-rendering D7). */
  lightmap?: string;
}

export interface Manifest {
  assets: Record<string, AssetEntry>;
}

export async function loadManifest(url = "/assets/manifest.json"): Promise<Manifest> {
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return { assets: {} };
    const m = (await res.json()) as Partial<Manifest>;
    return { assets: m.assets && typeof m.assets === "object" ? m.assets : {} };
  } catch {
    return { assets: {} };
  }
}

/** Downloads one asset file; null if it failed (the placeholder stays). */
export async function fetchAsset(file: string, priority: RequestPriority = "auto"): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`/assets/${file}`, { priority });
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
    console.warn(`asset ${file}: HTTP ${res.status}`);
    return null;
  } catch (e) {
    console.warn(`asset ${file} failed to download`, e);
    return null;
  }
}

/**
 * Pairs LOD0 and LOD1 meshes by name and wires the LOD level, so LOD1 takes over beyond `distance`.
 * The suffix is on the node name (`seat_LOD0`, `seat_LOD1`); a node with several primitives loads
 * as `seat_LOD0_primitive0`, `seat_LOD0_primitive1`, …, and each primitive pairs with the same
 * primitive of LOD1. Returns how many pairs were wired.
 */
export function wireLods(meshes: readonly AbstractMesh[], distance: number): number {
  const key = (name: string) => {
    const m = /^(.*)_LOD([01])(?:_primitive(\d+))?$/.exec(name);
    return m ? { base: `${m[1]}#${m[3] ?? ""}`, level: Number(m[2]) } : null;
  };
  const lod1 = new Map<string, AbstractMesh>();
  for (const m of meshes) {
    const k = key(m.name);
    if (k?.level === 1) lod1.set(k.base, m);
  }
  let n = 0;
  for (const m of meshes) {
    const k = key(m.name);
    if (k?.level !== 0 || !("addLODLevel" in m)) continue;
    const low = lod1.get(k.base) as Mesh | undefined;
    if (!low) continue;
    (m as Mesh).addLODLevel(distance, low);
    n++;
  }
  return n;
}

/**
 * Loads one GLB into the scene; returns its meshes (the first is the importer's root, which carries
 * the glTF handedness conversion and must keep its transform), or null if it failed and the
 * placeholder stays. Tests pass the file's bytes instead of fetching it.
 */
export async function loadAsset(scene: Scene, entry: AssetEntry, bytes?: Uint8Array): Promise<AbstractMesh[] | null> {
  try {
    const { ImportMeshAsync } = await import("./gltf");
    const result = await ImportMeshAsync(bytes ?? `/assets/${entry.file}`, scene, { pluginExtension: ".glb" });
    wireLods(result.meshes, entry.lodDistance ?? 6);
    return result.meshes.length ? result.meshes : null;
  } catch (e) {
    console.warn(`asset ${entry.file} failed to load`, e);
    return null;
  }
}
