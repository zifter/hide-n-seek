// Draws a map definition (rebuild-on-babylon 3.2): each placement from its accepted GLB, or from its
// collision boxes in a flat placeholder material until the asset is accepted. Static meshes are
// frozen. A development toggle draws every collision box over the art.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { MapBox, MapDef, Placement } from "../../shared/maps/types";
import { fetchAsset, loadAsset, type Manifest } from "./assets";
import { mergedBoxes } from "./boxes";
import type { Lighting } from "./lights";
import { applyLightmap, loadLightmap } from "./lightmap";
import { matte } from "./materials";
import { SharedMaterials } from "./shared-materials";

export interface MapView {
  /** Slots drawn from a GLB (the rest are placeholders). */
  readonly artSlots: ReadonlySet<string>;
  /** Every asset has loaded or failed. */
  readonly settled: boolean;
  /** The part of the assets that has loaded or failed, 0 to 1. */
  readonly progress: number;
  setBoxesVisible(on: boolean): void;
  readonly boxesVisible: boolean;
  dispose(): void;
}

/** A placeholder colour in linear space, as the materials expect. */
function colorOf(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, "0")}`).toLinearSpace();
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.material?.freeze();
  mesh.doNotSyncBoundingInfo = true;
}

/**
 * Puts an imported asset at its placement, in the frame the Квартира kit is made in (assets/APARTMENT.md):
 * the importer's root keeps its Z reflection (glTF right-handed to Babylon left-handed) but drops its
 * half turn, and the slot's position and yaw go on a new parent.
 */
export function attachToSlot(scene: Scene, p: Pick<Placement, "slot" | "pos" | "yaw">, root: AbstractMesh): TransformNode {
  const slot = new TransformNode(`slot-${p.slot}`, scene);
  slot.position.set(p.pos[0], p.pos[1], p.pos[2]);
  slot.rotation.y = p.yaw;
  root.rotationQuaternion = null;
  root.rotation.setAll(0);
  root.parent = slot;
  return slot;
}

export function createMapView(scene: Scene, map: MapDef, lighting: Lighting, manifest: Manifest, shared = new SharedMaterials(scene, manifest.materials)): MapView {
  const meshes: AbstractMesh[] = [];
  const roots: TransformNode[] = [];
  const art = new Set<string>();
  let disposed = false;
  let pending = 0;
  let asked = 0;
  const bySlot = new Map<string, MapBox[]>();
  for (const b of map.boxes) if (b.slot) bySlot.set(b.slot, [...(bySlot.get(b.slot) ?? []), b]);

  // One download per file: two slots with the same asset (the kitchen chairs) share it.
  const files = new Map<string, Promise<Uint8Array | null>>();

  for (const p of map.placements) {
    const placeholder = mergedBoxes(scene, `ph-${p.slot}`, bySlot.get(p.slot) ?? []);
    if (placeholder) {
      placeholder.material = matte(scene, `ph-${p.slot}`, colorOf(p.color));
      placeholder.receiveShadows = true;
      if (p.castsShadow) lighting.addCaster(placeholder);
      freeze(placeholder);
      meshes.push(placeholder);
    }
    const entry = manifest.assets[p.asset];
    if (!entry) continue;
    // The rooms themselves come first, then what stands in them.
    const file = files.get(entry.file) ?? fetchAsset(entry.file, entry.lightmap ? "high" : "low").then(async (bytes) => (bytes && (await shared.prepare(bytes)), bytes));
    files.set(entry.file, file);
    pending++;
    asked++;
    void Promise.all([file, entry.lightmap ? loadLightmap(scene, entry.lightmap) : null]).then(async ([bytes, lightmap]) => {
      // Imported only now that the lightmap and the shared materials are in: an imported model is drawn at once, so waiting
      // after it would show it away from its slot.
      const loaded = bytes && !disposed ? await loadAsset(scene, entry, bytes) : null;
      if (disposed || !loaded) {
        // The view went away while it was loading, or the GLB failed: drop what did load.
        loaded?.[0]!.dispose(false, true);
        lightmap?.dispose();
        return;
      }
      shared.apply(loaded, !!lightmap);
      // Before the materials are frozen below.
      if (lightmap && !applyLightmap(loaded, lightmap)) lightmap.dispose();
      const slot = attachToSlot(scene, p, loaded[0]!);
      for (const m of loaded) {
        m.receiveShadows = true;
        if (p.castsShadow && m.getTotalVertices() > 0) lighting.addCaster(m);
      }
      slot.computeWorldMatrix(true);
      for (const m of loaded) {
        m.computeWorldMatrix(true);
        freeze(m);
      }
      if (placeholder) {
        lighting.removeCaster(placeholder);
        placeholder.dispose(false, true);
        meshes.splice(meshes.indexOf(placeholder), 1);
      }
      art.add(p.slot);
      roots.push(slot);
    }).finally(() => pending--);
  }

  // The ceiling: drawn only from below, outside collision (the bounds top is the ceiling).
  const ceiling = CreatePlane("ceiling", { width: map.bounds.max[0] - map.bounds.min[0], height: map.bounds.max[2] - map.bounds.min[2] }, scene);
  ceiling.position = new Vector3((map.bounds.min[0] + map.bounds.max[0]) / 2, map.bounds.max[1], (map.bounds.min[2] + map.bounds.max[2]) / 2);
  ceiling.rotation.x = -Math.PI / 2;
  const plaster = matte(scene, "ceiling", new Color3(0.99, 0.99, 0.98).toLinearSpace(), 0.95);
  plaster.emissiveColor = new Color3(0.08, 0.09, 0.1);
  ceiling.material = plaster;
  ceiling.receiveShadows = false;
  freeze(ceiling);
  meshes.push(ceiling);

  // Development overlay: every collision box as a wireframe over the art.
  let debug: Mesh | null = null;
  const view: MapView = {
    artSlots: art,
    get settled() {
      return pending === 0;
    },
    get progress() {
      return asked ? 1 - pending / asked : 1;
    },
    get boxesVisible() {
      return !!debug?.isEnabled();
    },
    setBoxesVisible(on) {
      if (on && !debug) {
        debug = mergedBoxes(scene, "collision-boxes", map.boxes);
        if (debug) {
          const mat = new StandardMaterial("collision-boxes", scene);
          mat.wireframe = true;
          mat.emissiveColor = new Color3(1, 0.2, 0.6);
          mat.disableLighting = true;
          debug.material = mat;
          debug.isPickable = false;
          freeze(debug);
        }
      }
      debug?.setEnabled(on);
    },
    dispose() {
      disposed = true;
      debug?.dispose(false, true);
      for (const m of meshes) m.dispose(false, true);
      for (const r of roots) shared.disposeModel(r);
    },
  };
  return view;
}
