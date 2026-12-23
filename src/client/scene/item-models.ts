// The mousetraps and poppers on screen (spec room-economy), and the mice a popper shows the cat through walls. Everything
// goes by the server's clock, so all players see a trap snap and a popper pop at the same moment.
import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import type { Popper, Trap } from "../../shared/items";
import type { Manifest } from "./assets";
import { MOUSETRAP, POP, popperTilt, POPPER, popPose, trapPose } from "./gadgets";
import { matte } from "./materials";
import { Models, type Part, placeModel } from "./models";
import type { Motion } from "./moving";
import { SharedMaterials } from "./shared-materials";

/** How high a popper flies above the straight way, m. */
const ARC = 0.5;
/** A trap that is over shrinks away in this time, s. */
const LEAVE_S = 0.25;
/** A mouse shown through walls comes and goes softly, ms. */
const SOFT_MS = 150;
const SHOWN = new Color3(1, 0.72, 0.22);

export interface ItemModels {
  /** Downloads the models, once. */
  preload(): Promise<void>;
  /** Draws these and no others. `snapped`: when that trap went off, or null; `snappedMs`: how long it is then drawn. Server ms. */
  update(traps: readonly (Trap & { snapped: number | null })[], poppers: readonly Popper[], now: number, snappedMs: number): void;
  /** The mice to show through walls, for `left` ms more. */
  reveal(mice: readonly { id: string; pos: Vec3; yaw: number }[], left: number, total: number): void;
  clear(): void;
  dispose(): void;
}

interface Placed {
  slot: TransformNode;
  parts: Map<string, { mesh: InstancedMesh; turn: Quaternion; scale: Vector3; pos: Vector3 }>;
  model: boolean;
}

export function createItemModels(scene: Scene, manifest: Manifest, shared: SharedMaterials = new SharedMaterials(scene, manifest.materials), motion: Motion = { time: 0, on: true, light: false }): ItemModels {
  const models = new Models(scene, manifest, shared, motion);
  const loaded = new Map<string, readonly Part[]>();
  const plains = new Map<string, readonly Part[]>();
  const placed = new Map<string, Placed>();
  const shown = new Map<string, InstancedMesh>();
  let loading: Promise<void> | null = null;
  let disposed = false;
  let figure: Mesh | null = null;

  /** A simple shape until the model is here: nobody runs into a trap that is not drawn. */
  const plain = (asset: string): readonly Part[] => {
    let p = plains.get(asset);
    if (p) return p;
    const mesh = asset === MOUSETRAP ? CreateBox("base", { width: 0.4, height: 0.05, depth: 0.4 }, scene) : CreateSphere("tube", { diameter: 2 * POP.ball, segments: 8 }, scene);
    mesh.material = matte(scene, `plain-${asset}`, new Color3(0.42, 0.24, 0.1), 0.7);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    plains.set(asset, (p = [{ mesh, at: { scale: Vector3.One(), turn: Quaternion.Identity(), pos: new Vector3(0, asset === MOUSETRAP ? 0.025 : 0, 0) } }]));
    return p;
  };

  const place = (id: string, asset: string): Placed => {
    const has = placed.get(id);
    const model = loaded.get(asset);
    if (has && (has.model || !model)) return has;
    has?.slot.dispose();
    const slot = new TransformNode(`item-${id}`, scene);
    const parts: Placed["parts"] = new Map();
    for (const mesh of placeModel(model ?? plain(asset), slot)) {
      mesh.isPickable = false;
      mesh.unfreezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = false;
      parts.set(mesh.name.split("_")[0]!, { mesh, turn: mesh.rotationQuaternion!.clone(), scale: mesh.scaling.clone(), pos: mesh.position.clone() });
    }
    const p = { slot, parts, model: !!model };
    placed.set(id, p);
    return p;
  };

  const turnX = (part: { mesh: InstancedMesh; turn: Quaternion } | undefined, by: number) => {
    if (part) Quaternion.RotationAxis(Vector3.Right(), by).multiplyToRef(part.turn, part.mesh.rotationQuaternion!);
  };

  const drawTrap = (t: Trap & { snapped: number | null }, now: number, snappedMs: number) => {
    const { slot, parts } = place(t.id, MOUSETRAP);
    const s = t.snapped === null ? 0 : Math.max(0.001, (now - t.snapped) / 1000);
    slot.position.set(...t.pos);
    slot.rotation.y = t.yaw;
    slot.scaling.setAll(Math.max(0.01, Math.min(1, (snappedMs / 1000 - s) / LEAVE_S)));
    const pose = trapPose(s, !motion.on);
    turnX(parts.get("hoop"), pose.hoop);
    const pedal = parts.get("pedal");
    if (pedal) pedal.mesh.position.y = pedal.pos.y + pose.pedal;
  };

  const drawPopper = (p: Popper, now: number) => {
    const { slot, parts } = place(p.id, POPPER);
    const k = Math.max(0, Math.min(1, (now - p.at) / (p.landAt - p.at)));
    const y = p.from[1] + (p.to[1] + POP.ball - p.from[1]) * k + ARC * 4 * k * (1 - k);
    slot.position.set(p.from[0] + (p.to[0] - p.from[0]) * k, y, p.from[2] + (p.to[2] - p.from[2]) * k);
    // In the air it turns over once, and lands lying.
    slot.rotation.x = k < 1 ? (motion.on ? POP.lie - (1 - k) * 2 * Math.PI : 0) : popperTilt((now - p.landAt) / 1000, (p.popAt - p.landAt) / 1000, !motion.on);
    slot.rotation.y = Math.atan2(p.to[0] - p.from[0], p.to[2] - p.from[2]);
    const pose = popPose((now - p.popAt) / 1000, !motion.on);
    const [lid, paper] = [parts.get("lid"), parts.get("confetti")];
    if (lid) {
      lid.mesh.setEnabled(!!pose.lid);
      if (pose.lid) {
        lid.mesh.position.set(lid.pos.x, lid.pos.y + pose.lid.up, lid.pos.z + pose.lid.aside);
        lid.mesh.scaling.copyFrom(lid.scale).scaleInPlace(Math.max(0.01, pose.lid.size));
        turnX(lid, pose.lid.turn);
      }
    }
    if (paper) {
      paper.mesh.setEnabled(!!pose.confetti);
      if (pose.confetti) {
        paper.mesh.scaling.copyFrom(paper.scale).scaleInPlace(Math.max(0.01, pose.confetti.size));
        paper.mesh.position.y = paper.pos.y - pose.confetti.fall;
      }
    }
    // The paper outlives the tube by nothing: both go when it has come down.
    const left = 1.4 - (now - p.popAt) / 1000;
    slot.scaling.setAll(Math.max(0.01, Math.min(1, left / LEAVE_S)));
  };

  /** A mouse as one flat shape that is drawn over everything. */
  const mouse = (): Mesh => {
    if (figure) return figure;
    const ball = (d: Vec3, at: Vec3) => {
      const m = CreateSphere("shown", { diameterX: d[0], diameterY: d[1], diameterZ: d[2], segments: 10 }, scene);
      m.position.set(...at);
      return m;
    };
    figure = Mesh.MergeMeshes([ball([0.25, 0.28, 0.3], [0, 0.14, -0.02]), ball([0.2, 0.18, 0.21], [0, 0.31, 0.05]), ball([0.17, 0.18, 0.05], [0.12, 0.42, 0.03]), ball([0.17, 0.18, 0.05], [-0.12, 0.42, 0.03])], true)!;
    figure.name = "shown-mouse";
    const m = new StandardMaterial("shown-mouse", scene);
    m.disableLighting = true;
    m.emissiveColor = SHOWN;
    m.depthFunction = Constants.ALWAYS;
    m.disableDepthWrite = true;
    // Among the see-through things: those are drawn after the walls.
    m.alpha = 0.99;
    figure.material = m;
    figure.isPickable = false;
    figure.setEnabled(false);
    return figure;
  };

  const drop = <T extends { dispose(): void }>(all: Map<string, T>, live: ReadonlySet<string>, gone: (x: T) => void) => {
    for (const [id, x] of all)
      if (!live.has(id)) {
        gone(x);
        all.delete(id);
      }
  };
  const load = async (asset: string) => {
    if (!models.has(asset)) return;
    const got = await models.use(asset);
    if (got && !disposed) loaded.set(asset, got);
  };
  const api: ItemModels = {
    preload: () => (loading ??= Promise.all([load(MOUSETRAP), load(POPPER)]).then(() => undefined)),
    update(traps, poppers, now, snappedMs) {
      const live = new Set([...traps, ...poppers].map((x) => x.id));
      for (const [id, p] of placed)
        if (!live.has(id)) {
          p.slot.dispose();
          placed.delete(id);
        }
      for (const t of traps) drawTrap(t, now, snappedMs);
      for (const p of poppers) drawPopper(p, now);
    },
    reveal(mice, left, total) {
      drop(shown, new Set(mice.map((m) => m.id)), (m) => m.dispose());
      const size = Math.max(0.01, Math.min(1, left / SOFT_MS, (total - left) / SOFT_MS));
      for (const m of mice) {
        let i = shown.get(m.id);
        if (!i) {
          shown.set(m.id, (i = mouse().createInstance(`shown-${m.id}`)));
          i.isPickable = false;
          i.alwaysSelectAsActiveMesh = true;
        }
        i.position.set(...m.pos);
        i.rotation.y = m.yaw;
        i.scaling.setAll(size);
      }
    },
    clear() {
      api.update([], [], 0, 0);
      api.reveal([], 0, 0);
    },
    dispose() {
      disposed = true;
      api.clear();
      for (const [p] of plains.values()) p!.mesh.dispose(false, true);
      for (const asset of loaded.keys()) models.release(asset);
      figure?.dispose(false, true);
    },
  };
  return api;
}
