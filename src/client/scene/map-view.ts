// Draws a map definition (rebuild-on-babylon 3.2): each placement from its accepted GLB, or from its
// collision boxes in a flat placeholder material until the asset is accepted. Static meshes are
// frozen. A development toggle draws every collision box over the art.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { MapBox, MapDef, Placement } from "../../shared/maps/types";
import { loadAsset, type Manifest } from "./assets";
import type { Lighting } from "./lights";

export interface MapView {
  /** Slots drawn from a GLB (the rest are placeholders). */
  readonly artSlots: ReadonlySet<string>;
  setBoxesVisible(on: boolean): void;
  readonly boxesVisible: boolean;
  dispose(): void;
}

/** A placeholder colour in linear space, as the ACES tone mapping expects (D6). */
function colorOf(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, "0")}`).toLinearSpace();
}

function boxMesh(scene: Scene, name: string, b: MapBox): Mesh {
  const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] as const;
  const m = CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
  m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  return m;
}

/** One merged mesh of boxes, or null for none. */
function mergedBoxes(scene: Scene, name: string, boxes: readonly MapBox[]): Mesh | null {
  if (!boxes.length) return null;
  const parts = boxes.map((b, i) => boxMesh(scene, `${name}-${i}`, b));
  const merged = parts.length === 1 ? parts[0]! : Mesh.MergeMeshes(parts, true, true);
  if (!merged) return null;
  merged.name = name;
  return merged;
}

function placeholderMaterial(scene: Scene, p: Placement): StandardMaterial {
  const mat = new StandardMaterial(`ph-${p.slot}`, scene);
  mat.diffuseColor = colorOf(p.color);
  mat.specularColor = new Color3(0.06, 0.06, 0.06);
  return mat;
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.material?.freeze();
  mesh.doNotSyncBoundingInfo = true;
}

export function createMapView(scene: Scene, map: MapDef, lighting: Lighting, manifest: Manifest): MapView {
  const meshes: AbstractMesh[] = [];
  const art = new Set<string>();
  const bySlot = new Map<string, MapBox[]>();
  for (const b of map.boxes) if (b.slot) bySlot.set(b.slot, [...(bySlot.get(b.slot) ?? []), b]);

  for (const p of map.placements) {
    const placeholder = mergedBoxes(scene, `ph-${p.slot}`, bySlot.get(p.slot) ?? []);
    if (placeholder) {
      placeholder.material = placeholderMaterial(scene, p);
      placeholder.receiveShadows = true;
      if (p.castsShadow) lighting.addCaster(placeholder);
      freeze(placeholder);
      meshes.push(placeholder);
    }
    const entry = manifest.assets[p.asset];
    if (!entry) continue;
    void loadAsset(scene, entry).then((root) => {
      if (!root) return;
      root.position.set(p.pos[0], p.pos[1], p.pos[2]);
      root.rotationQuaternion = null;
      root.rotation.y = p.yaw;
      for (const m of root.getChildMeshes(false).concat(root)) {
        m.receiveShadows = true;
        if (p.castsShadow) lighting.addCaster(m);
      }
      root.computeWorldMatrix(true);
      for (const m of root.getChildMeshes(false)) freeze(m);
      if (placeholder) {
        lighting.removeCaster(placeholder);
        placeholder.dispose();
      }
      art.add(p.slot);
      meshes.push(root);
    });
  }

  // The ceiling: drawn only from below, outside collision (the bounds top is the ceiling).
  const ceiling = CreatePlane("ceiling", { width: map.bounds.max[0] - map.bounds.min[0], height: map.bounds.max[2] - map.bounds.min[2] }, scene);
  ceiling.position = new Vector3((map.bounds.min[0] + map.bounds.max[0]) / 2, map.bounds.max[1], (map.bounds.min[2] + map.bounds.max[2]) / 2);
  ceiling.rotation.x = -Math.PI / 2;
  const cm = new StandardMaterial("ceiling", scene);
  cm.diffuseColor = new Color3(0.95, 0.93, 0.88).toLinearSpace();
  cm.specularColor = Color3.Black();
  cm.emissiveColor = new Color3(0.2, 0.19, 0.17);
  ceiling.material = cm;
  freeze(ceiling);
  meshes.push(ceiling);

  // Development overlay: every collision box as a wireframe over the art.
  let debug: Mesh | null = null;
  const view: MapView = {
    artSlots: art,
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
      debug?.dispose(false, true);
      for (const m of meshes) m.dispose(false, true);
    },
  };
  return view;
}
