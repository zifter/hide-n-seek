// The models of a map, one copy of each (OpenSpec improve-rendering D14): it is loaded for the first piece that
// uses it, every piece is an instance of it, and it goes with the last. Pieces of one model on the screen
// together are one draw.
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { type Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { Box } from "../../shared/geom";
import { kindOf } from "../../shared/disguise";
import { fadesInDark } from "./ambient-shade";
import { fetchAsset, loadAsset, type Manifest } from "./assets";
import { applyLightmap, loadLightmap } from "./lightmap";
import { type Motion, movingOf, setMoving } from "./moving";
import type { SharedMaterials } from "./shared-materials";
import { setYard, yardFor } from "./yard";

/** One mesh of a model. */
export interface Part {
  mesh: Mesh;
  /** Where it is in its model. */
  at: { scale: Vector3; turn: Quaternion; pos: Vector3 };
}

interface Model {
  uses: number;
  root: AbstractMesh | null;
  /** Null when it could not be loaded. */
  parts: Promise<readonly Part[] | null>;
}

/** Compiling ahead is given up after this long: the model is then compiled when it is first drawn. */
const COMPILE_MS = 5000;

export class Models {
  private readonly models = new Map<string, Model>();

  constructor(
    private readonly scene: Scene,
    private readonly manifest: Manifest,
    private readonly shared: SharedMaterials,
    private readonly motion: Motion,
  ) {}

  has(asset: string): boolean {
    return !!this.manifest.assets[asset];
  }

  /** Counts one more piece of this model; each needs a `release`. Resolves to null when there is no model. */
  use(asset: string): Promise<readonly Part[] | null> {
    let model = this.models.get(asset);
    if (!model) {
      const made: Model = { uses: 0, root: null, parts: Promise.resolve(null) };
      this.models.set(asset, (model = made));
      made.parts = this.load(asset, made);
    }
    model.uses++;
    return model.parts;
  }

  release(asset: string): void {
    const model = this.models.get(asset);
    if (!model || --model.uses > 0) return;
    this.models.delete(asset);
    if (model.root) this.shared.disposeModel(model.root);
    model.root = null;
  }

  private async load(asset: string, model: Model): Promise<readonly Part[] | null> {
    const entry = this.manifest.assets[asset];
    if (!entry) return null;
    // The rooms themselves come first, then what stands in them.
    const [bytes, lightmap, yard] = await Promise.all([
      fetchAsset(entry.file, entry.lightmap ? "high" : "low").then(async (got) => (got && (await this.shared.prepare(got)), got)),
      entry.lightmap ? loadLightmap(this.scene, entry.lightmap) : null,
      yardFor(this.scene, asset),
    ]);
    // Imported only now that the lightmap and the shared materials are in: an imported model is drawn at once,
    // so waiting before it is switched off would show it away from its slot.
    const loaded = bytes && model.uses > 0 ? await loadAsset(this.scene, entry, bytes) : null;
    if (!loaded || model.uses <= 0) {
      // Nobody needs it any more, or the GLB failed: drop what did load.
      loaded?.[0]!.dispose(false, true);
      lightmap?.dispose();
      return null;
    }
    const root = (model.root = loaded[0]!);
    root.setEnabled(false);
    // The frame the kits are made in (assets/APARTMENT.md): the importer's root keeps its Z reflection (glTF
    // right-handed to Babylon left-handed) but drops its half turn.
    root.rotationQuaternion = null;
    root.rotation.setAll(0);
    const moving = movingOf(asset);
    const mask = !!kindOf({ asset });
    this.shared.apply(loaded, !!lightmap || !!moving || !!yard || mask);
    if (mask) for (const m of loaded) if (!m.isAnInstance) fadesInDark(m.material);
    if (moving) setMoving(loaded, moving, this.motion);
    if (yard) setYard(loaded, asset, yard, this.motion);
    // Before the materials are frozen below.
    if (lightmap && !applyLightmap(loaded, lightmap)) lightmap.dispose();
    for (const m of loaded) m.receiveShadows = true;
    const simpler = new Set<AbstractMesh>(loaded.flatMap((m) => (m instanceof Mesh ? m.getLODLevels().flatMap((l) => l.mesh ?? []) : [])));
    root.computeWorldMatrix(true);
    const parts = loaded.flatMap((m): Part[] => {
      const world: Matrix = m.computeWorldMatrix(true);
      const mesh = m.isAnInstance ? (m as InstancedMesh).sourceMesh : m;
      if (!(mesh instanceof Mesh) || !mesh.getTotalVertices() || simpler.has(m)) return [];
      const at = { scale: new Vector3(), turn: new Quaternion(), pos: new Vector3() };
      world.decompose(at.scale, at.turn, at.pos);
      return [{ mesh, at }];
    });
    await compile(loaded);
    if (model.root) for (const m of loaded) m.material?.freeze();
    return model.root ? parts : null;
  }
}

/** Puts a model at a slot; returns its meshes there. */
export function placeModel(parts: readonly Part[], slot: TransformNode): InstancedMesh[] {
  slot.computeWorldMatrix(true);
  return parts.map(({ mesh, at }) => {
    const copy = mesh.createInstance(mesh.name);
    copy.parent = slot;
    copy.scaling.copyFrom(at.scale);
    copy.rotationQuaternion = at.turn.clone();
    copy.position.copyFrom(at.pos);
    copy.computeWorldMatrix(true);
    copy.freezeWorldMatrix();
    copy.doNotSyncBoundingInfo = true;
    return copy;
  });
}

/** Triangles whose middles are in one cube of this size share a box, m. */
const CLUSTER = 1;
/** What moves by itself leaves its place by less than this, m (moves.ts; moving.test.ts). */
export const SWAY = 0.2;

/** Boxes round the triangles of a mesh where it stands, larger by `by`. Together they hold all of it, and far less air than one box. */
export function clusters(mesh: AbstractMesh, by: number): Box[] {
  const [at, index] = [mesh.getVerticesData(VertexBuffer.PositionKind), mesh.getIndices()];
  if (!at || !index) return [];
  const world = mesh.computeWorldMatrix(true);
  const points = new Float32Array(at.length);
  const v = new Vector3();
  for (let i = 0; i < at.length; i += 3) Vector3.TransformCoordinatesFromFloatsToRef(at[i]!, at[i + 1]!, at[i + 2]!, world, v).toArray(points, i);
  const out = new Map<string, Box>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => index[i + k]! * 3);
    const cell = [0, 1, 2].map((k) => Math.floor(corners.reduce((sum, c) => sum + points[c + k]!, 0) / 3 / CLUSTER)).join();
    let box = out.get(cell);
    if (!box) out.set(cell, (box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    for (const c of corners)
      for (const k of [0, 1, 2] as const) {
        box.min[k] = Math.min(box.min[k], points[c + k]! - by);
        box.max[k] = Math.max(box.max[k], points[c + k]! + by);
      }
  }
  return [...out.values()];
}

/** Compiles the shaders of models before they are drawn, so that showing them does not stop the picture. */
async function compile(meshes: readonly AbstractMesh[]): Promise<void> {
  const all = meshes.filter((m) => m.material && !m.isAnInstance && m.getTotalVertices() > 0).map((m) => m.material!.forceCompilationAsync(m, { useInstances: true }).catch(() => undefined));
  await Promise.race([Promise.all(all), new Promise((resolve) => setTimeout(resolve, COMPILE_MS))]);
}
