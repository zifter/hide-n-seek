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

/**
 * Pairs `<name>_LOD0` with `<name>_LOD1` meshes by name and wires the LOD level, so LOD1 takes over
 * beyond `distance`. Returns how many pairs were wired.
 */
export function wireLods(meshes: readonly AbstractMesh[], distance: number): number {
  const byName = new Map(meshes.map((m) => [m.name, m]));
  let n = 0;
  for (const m of meshes) {
    const match = /^(.*)_LOD0$/.exec(m.name);
    if (!match) continue;
    const lod1 = byName.get(`${match[1]}_LOD1`) as Mesh | undefined;
    if (!lod1 || !("addLODLevel" in m)) continue;
    (m as Mesh).addLODLevel(distance, lod1);
    n++;
  }
  return n;
}

/** Loads one GLB into the scene; returns its root, or null if it failed (the placeholder stays). */
export async function loadAsset(scene: Scene, entry: AssetEntry): Promise<AbstractMesh | null> {
  try {
    const { ImportMeshAsync } = await import("./gltf");
    const result = await ImportMeshAsync(`/assets/${entry.file}`, scene);
    wireLods(result.meshes, entry.lodDistance ?? 6);
    return result.meshes[0] ?? null;
  } catch (e) {
    console.warn(`asset ${entry.file} failed to load`, e);
    return null;
  }
}
