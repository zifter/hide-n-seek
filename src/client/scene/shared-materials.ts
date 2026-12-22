// Materials shared by many models (improve-rendering D11): one download and one GPU copy of the oak, the
// linen and so on. A GLB names one with a material called `nooks/<key>` that has only factors; the
// manifest lists the textures of each key.
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { Manifest, MaterialEntry } from "./assets";
import { loadPicture } from "./textures";

const PREFIX = "nooks/";
/** Slower textures are given up: the model then keeps its own flat colours. */
const TIMEOUT_MS = 20_000;

interface Pictures {
  base: Texture;
  normal: Texture | null;
  orm: Texture | null;
}

/** The shared materials that a GLB file asks for, read from its JSON part. */
export function materialKeys(glb: Uint8Array): string[] {
  try {
    const length = new DataView(glb.buffer, glb.byteOffset, glb.byteLength).getUint32(12, true);
    const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length))) as { materials?: { name?: string }[] };
    return [...new Set((doc.materials ?? []).flatMap((m) => (m.name?.startsWith(PREFIX) ? [m.name.slice(PREFIX.length)] : [])))];
  } catch {
    // A broken file: its import says so.
    return [];
  }
}

export class SharedMaterials {
  /** One try per key: after a failure it stays flat everywhere, not on some models only. */
  private readonly loading = new Map<string, Promise<void>>();
  /** Of the keys whose textures all came. */
  private readonly pictures = new Map<string, Pictures>();
  private readonly made = new Map<string, PBRMaterial>();

  constructor(
    private readonly scene: Scene,
    private readonly entries: Manifest["materials"],
  ) {}

  /** Loads what this file needs and nobody has asked for yet. Await it before the import: an imported model is drawn at once. */
  async prepare(glb: Uint8Array): Promise<void> {
    await Promise.all(
      materialKeys(glb).map((key) => {
        const entry = this.entries && Object.hasOwn(this.entries, key) ? this.entries[key] : undefined;
        if (!entry) return;
        const load = this.loading.get(key) ?? this.load(key, entry);
        this.loading.set(key, load);
        return load;
      }),
    );
  }

  private async load(key: string, entry: MaterialEntry): Promise<void> {
    const get = (file: string | undefined, srgb: boolean) => (file ? loadPicture(this.scene, file, { srgb, timeout: TIMEOUT_MS }) : null);
    const [base, normal, orm] = await Promise.all([get(entry.base, true), get(entry.normal, false), get(entry.orm, false)]);
    if (base && !(entry.normal && !normal) && !(entry.orm && !orm)) this.pictures.set(key, { base, normal, orm });
    else for (const t of [base, normal, orm]) t?.dispose();
  }

  /**
   * Puts the shared materials on freshly imported meshes. `copy` gives this model its own material over
   * the same textures, for one that changes it (a lightmap).
   */
  apply(meshes: readonly AbstractMesh[], copy = false): void {
    const swaps = new Map<PBRMaterial, PBRMaterial>();
    for (const m of meshes) {
      // An instance has no material of its own: it reads its source mesh's.
      if (m.isAnInstance) continue;
      const flat = m.material;
      if (!(flat instanceof PBRMaterial) || !flat.name.startsWith(PREFIX)) continue;
      const key = flat.name.slice(PREFIX.length);
      const pictures = this.pictures.get(key);
      if (!pictures) continue;
      let to = swaps.get(flat);
      if (!to) {
        // Without an ORM texture the file's own factors stay, so each pair of them is a material of its own.
        const variant = pictures.orm ? key : `${key} ${flat.metallic} ${flat.roughness}`;
        to = (copy ? undefined : this.made.get(variant)) ?? this.make(flat, key, pictures);
        if (!copy) this.made.set(variant, to);
        swaps.set(flat, to);
      }
      m.material = to;
    }
    for (const flat of swaps.keys()) flat.dispose();
  }

  /** From the imported material, which has the importer's settings for reflections. */
  private make(flat: PBRMaterial, key: string, { base, normal, orm }: Pictures): PBRMaterial {
    const m = flat.clone(PREFIX + key);
    m.albedoColor.set(1, 1, 1);
    m.albedoTexture = base;
    if (normal) {
      // As the importer does for a file with its own normal map; for a flat material it leaves these alone.
      const rightHanded = this.scene.useRightHandedSystem;
      m.bumpTexture = normal;
      m.forceIrradianceInFragment = true;
      m.invertNormalMapX = !rightHanded;
      m.invertNormalMapY = rightHanded;
    }
    if (orm) {
      m.metallicTexture = orm;
      m.metallic = 1;
      m.roughness = 1;
      m.useAmbientOcclusionFromMetallicTextureRed = true;
      m.useRoughnessFromMetallicTextureGreen = true;
      m.useMetallnessFromMetallicTextureBlue = true;
      m.useRoughnessFromMetallicTextureAlpha = false;
    }
    // The importer blends any mesh whose vertex colours have an alpha channel.
    m.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
    return m;
  }

  /** Disposes a model with the materials and textures of its own; the shared ones stay for the others. */
  disposeModel(root: TransformNode): void {
    const own = new Set<PBRMaterial>();
    for (const m of root.getChildMeshes(false)) {
      if (m.isAnInstance || !(m.material instanceof PBRMaterial) || !m.material.name.startsWith(PREFIX)) continue;
      const pictures = this.pictures.get(m.material.name.slice(PREFIX.length));
      if (!pictures) continue;
      if (![...this.made.values()].includes(m.material)) own.add(m.material);
      m.material = null;
    }
    for (const m of own) {
      m.albedoTexture = m.bumpTexture = m.metallicTexture = null;
      m.dispose(false, true);
    }
    root.dispose(false, true);
  }
}
