// The cage for caught mice on screen (OpenSpec cage-rescue): it stands in its place from the beginning of a round, its
// brass fish turns while a friend opens it, and the door swings open. The mice in it are ordinary avatars.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { CAGE } from "../../shared/constants";
import type { Box, Vec3 } from "../../shared/geom";
import type { CageSite } from "../../shared/maps/types";
import type { Manifest } from "./assets";
import { CAGE_MODEL, CAGE_POSE, cagePose } from "./cage-pose";
import { matte } from "./materials";
import { Models, type Part, placeModel } from "./models";
import type { Motion } from "./moving";
import type { SharedMaterials } from "./shared-materials";

export interface CageModel {
  /** Downloads the model, once. */
  preload(): Promise<void>;
  /** Draws it at `site`, or not at all. `progress` 0..1 while it is being opened; `opened`: seconds since it was opened, null while shut. */
  update(site: CageSite | null, progress: number, opened: number | null): void;
  /** Leaves it out of a frame in which it cannot be on the screen, and its small movements from far away. */
  look(sees: (box: Box) => boolean, eye: Vec3): void;
  dispose(): void;
}

/** From here on nobody makes out the fish turning and the door rattling, m. */
const FAR = 7;

/** The shut cage in one piece: one draw in place of one for each part. Null when its parts do not share a material. */
function shutCage(parts: readonly Part[]): Mesh | null {
  if (parts.length < 2 || parts.some((p) => p.mesh.material !== parts[0]!.mesh.material)) return null;
  const all = parts.map(({ mesh, at }) => {
    const copy = mesh.clone("shut", null, true);
    copy.makeGeometryUnique();
    copy.parent = null;
    copy.scaling.copyFrom(at.scale);
    copy.rotationQuaternion = at.turn.clone();
    copy.position.copyFrom(at.pos);
    copy.unfreezeWorldMatrix();
    copy.computeWorldMatrix(true);
    return copy;
  });
  const shut = Mesh.MergeMeshes(all, true, true);
  if (!shut) return null;
  shut.name = "shut";
  shut.material = parts[0]!.mesh.material;
  shut.receiveShadows = true;
  shut.isPickable = false;
  return shut;
}

/** Bars and a floor until the model is here, or without it: a mouse must see what it runs into, and who is inside. */
function plainCage(scene: Scene): Mesh {
  const r = CAGE.size / 2;
  const bars = [CreateBox("cage-floor", { width: CAGE.size, height: 0.08, depth: CAGE.size }, scene), CreateBox("cage-roof", { width: CAGE.size, height: 0.05, depth: CAGE.size }, scene)];
  bars[0]!.position.y = 0.04;
  bars[1]!.position.y = CAGE.height - 0.025;
  for (const side of [0, 1, 2, 3])
    for (const k of [-1, -0.5, 0, 0.5]) {
      const bar = CreateBox("cage-bar", { width: 0.03, height: CAGE.height, depth: 0.03 }, scene);
      const [a, b] = [k * r, r - 0.015];
      bar.position.set(...((side === 0 ? [a, 0, b] : side === 1 ? [b, 0, -a] : side === 2 ? [-a, 0, -b] : [-b, 0, a]) as [number, number, number]));
      bar.position.y = CAGE.height / 2;
      bars.push(bar);
    }
  const all = Mesh.MergeMeshes(bars, true)!;
  all.name = "base";
  all.material = matte(scene, "cage-plain", new Color3(0.28, 0.2, 0.13), 0.6);
  return all;
}

export function createCageModel(scene: Scene, manifest: Manifest, shared: SharedMaterials, motion: Motion): CageModel {
  const models = new Models(scene, manifest, shared, motion);
  let loading: Promise<void> | null = null;
  let parts: readonly Part[] | null = null;
  let plain: Mesh | null = null;
  let shut: Mesh | null = null;
  let far = false;
  let still = true;
  let disposed = false;
  let used = false;
  let placed: { site: CageSite; slot: TransformNode; model: boolean; turning: Map<string, { mesh: InstancedMesh; turn: Quaternion }> } | null = null;
  const axes = { door: Vector3.Up(), lock: new Vector3(...CAGE_POSE.lockAxis) };

  const place = (site: CageSite) => {
    placed?.slot.dispose();
    const slot = new TransformNode("cage", scene);
    slot.position.set(...site.pos);
    slot.rotation.y = site.yaw;
    if (!parts && !plain) {
      plain = plainCage(scene);
      plain.setEnabled(false);
    }
    const source: readonly Part[] = parts ?? [{ mesh: plain!, at: { scale: Vector3.One(), turn: Quaternion.Identity(), pos: Vector3.Zero() } }];
    const turning = new Map<string, { mesh: InstancedMesh; turn: Quaternion }>();
    for (const mesh of placeModel(source, slot)) {
      mesh.isPickable = false;
      const name = mesh.name.split("_")[0]!;
      if (name !== "door" && name !== "lock") continue;
      mesh.unfreezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = false;
      turning.set(name, { mesh, turn: mesh.rotationQuaternion!.clone() });
    }
    if (shut) {
      shut.position.set(...site.pos);
      shut.rotation.y = site.yaw;
    }
    placed = { site, slot, model: !!parts, turning };
    return placed;
  };

  return {
    preload: () =>
      (loading ??= (async () => {
        if (!models.has(CAGE_MODEL)) return;
        used = true;
        const got = await models.use(CAGE_MODEL);
        if (!got || disposed) return;
        parts = got;
        shut = shutCage(got);
        shut?.setEnabled(false);
      })()),
    update(site, progress, opened) {
      if (!site) {
        placed?.slot.dispose();
        placed = null;
        shut?.setEnabled(false);
        return;
      }
      const now = placed && placed.site === site && placed.model === !!parts ? placed : place(site);
      const pose = cagePose(progress, opened, !motion.on);
      still = opened === null && (progress <= 0 || far);
      for (const name of ["door", "lock"] as const) {
        const part = now.turning.get(name);
        if (part) Quaternion.RotationAxis(axes[name], pose[name]).multiplyToRef(part.turn, part.mesh.rotationQuaternion!);
      }
    },
    look(sees, eye) {
      if (!placed) return;
      const [x, y, z] = placed.site.pos;
      // As far as its open door reaches.
      const on = sees({ min: [x - CAGE.size, y, z - CAGE.size], max: [x + CAGE.size, y + CAGE.height, z + CAGE.size] });
      far = Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) > FAR;
      const whole = !!shut && placed.model && still;
      placed.slot.setEnabled(on && !whole);
      shut?.setEnabled(on && whole);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      placed?.slot.dispose();
      placed = null;
      plain?.dispose(false, true);
      shut?.dispose();
      if (used) models.release(CAGE_MODEL);
    },
  };
}
