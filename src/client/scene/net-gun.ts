// The cat's net gun on screen (OpenSpec net-gun): the gun before my own eyes and in the paw of another cat, the net on its
// way, and the net over a mouse. Everything that flies or lies goes by the server's clock, so all players see the same.
// assets/blender/cage_gun.py makes the models.
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { NET_GUN } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { NET_LIES_MS, netAt, type FlyingNet } from "../../shared/net-gun";
import { supportBelow } from "../../shared/physics";
import type { Manifest } from "./assets";
import type { Avatar } from "./avatar";
import { VIEW_MODEL_GROUP } from "./fp-net";
import { lanternMesh } from "./lamp-mesh";
import { Models, placeModel, type Part } from "./models";
import type { Motion } from "./moving";
import type { SharedMaterials } from "./shared-materials";

/** Origin in the grip, the muzzle toward +z. Nodes: body, and the packed nets net_1 and net_2. */
export const GUN = "house/netgun";
/** Origin in the middle of its rim, it flies toward +z. Node: net. */
export const GUN_NET = "house/gun-net";
/** Stands over a mouse, origin on the floor. Node: net. */
export const NET_COVER = "house/net-cover";

/** A net opens in this time after the shot, ms. */
const OPEN_MS = 160;
const FALL = 9;
/** The gun before my eyes, in the frame of the camera, m and rad. */
const HAND = { at: [0.26, -0.27, 0.62], turn: [-0.06, -0.1, 0] } as const;
/** From the line of sight to the muzzle: there a net seems to begin, m (right, up). */
const MUZZLE = [0.2, -0.2] as const;
const KICK_MS = 260;
/** Where the lantern of an evening round hangs on the gun. */
const LANTERN: Vec3 = [0, -0.06, 0.17];

export interface NetPose {
  pos: Vec3;
  size: number;
  /** About its way, and down to lying on its face, rad. */
  spin: number;
  down: number;
}

/** A net seen from outside begins with the shot and comes to the delayed clock of the mice it flies at within this time, ms. */
const SLOW_MS = 300;
export const netClock = (n: Pick<FlyingNet, "at">, now: number, delay: number): number => now - delay * Math.max(0, Math.min(1, (now - n.at) / SLOW_MS));

/** A net at `now`: it opens, flies, and where it caught nobody it falls to `floor` and goes. Null when it is over. */
export function netPose(n: FlyingNet, floor: number, now: number, calm = false): NetPose | null {
  const t = now - n.at;
  const over = now - n.endAt;
  if (over >= NET_LIES_MS) return null;
  const pos = netAt(n, now);
  const open = calm ? 1 : 0.3 + 0.7 * Math.min(1, Math.max(0, t) / OPEN_MS);
  if (over <= 0) {
    // Out of the muzzle beside the eye, and onto its true line.
    const aside = Math.max(0, 1 - t / 250);
    const len = Math.hypot(n.to[0] - n.from[0], n.to[2] - n.from[2]) || 1;
    const [fx, fz] = [(n.to[0] - n.from[0]) / len, (n.to[2] - n.from[2]) / len];
    return { pos: [pos[0] + fz * MUZZLE[0] * aside, pos[1] + MUZZLE[1] * aside, pos[2] - fx * MUZZLE[0] * aside], size: open, spin: calm ? 0 : t * 0.006, down: 0 };
  }
  const s = over / 1000;
  const lies = floor + 0.03;
  const y = calm ? lies : Math.max(lies, pos[1] - (FALL / 2) * s * s);
  const k = Math.min(1, s / 0.3);
  return { pos: [pos[0], y, pos[2]], size: Math.max(0.01, Math.min(1, (NET_LIES_MS - over) / 250)), spin: calm ? 0 : (n.endAt - n.at) * 0.006, down: calm ? 1 : k * k * (3 - 2 * k) };
}

export interface CoverPose {
  wide: number;
  high: number;
  /** A lean to the side, rad. */
  lean: number;
}

/** The net over a mouse with `left` ms to go, to be seen for `t` ms: it drops over it, shakes while the mouse struggles, and slips off. */
export function coverPose(left: number, calm = false, t = NET_GUN.holdMs - left): CoverPose {
  const off = Math.max(0.01, Math.min(1, left / 220));
  if (calm) return { wide: off, high: off, lean: 0 };
  const drop = t < 0 ? 1 : 1 - (1 - Math.min(1, t / 140)) ** 2;
  // It fights in bursts.
  const fight = Math.max(0, Math.sin(t / 260)) * 0.06;
  return { wide: off * (1.25 - 0.25 * drop) * (1 + fight * 0.4 * Math.sin(t / 45)), high: off * (0.55 + 0.45 * drop), lean: fight * Math.sin(t / 38) };
}

/** How far the gun kicks back after a shot `ms` ago, 0..1. */
export function kick(ms: number, calm = false): number {
  if (calm || ms < 0 || ms >= KICK_MS) return 0;
  const k = ms / KICK_MS;
  return k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82;
}

export interface NetGunView {
  /** Downloads the models, once. */
  preload(): Promise<void>;
  /** Draws these nets and the mice under one, and no others. Server ms; `delay` is how far behind the mice are drawn, 0 for a mouse, which has to see the net where it is. */
  update(map: Pick<MapDef, "boxes" | "bounds">, nets: readonly FlyingNet[], under: readonly { id: string; pos: Vec3; yaw: number; left: number }[], now: number, delay?: number): void;
  /** The gun before my own eyes with the nets it has left, shot `ago` ms ago; null: not in my paw. */
  hand(camera: Camera, shots: number | null, ago: number, lantern: boolean): void;
  /** The gun in the paw of another cat, in place of its net; null: in nobody's. */
  paw(cat: Pick<Avatar, "setGun"> | null, shots: number, lantern: boolean): void;
  clear(): void;
  dispose(): void;
}

/** The node a mesh was, without its level of detail. */
const nodeOf = (m: AbstractMesh): string => m.name.replace(/_LOD\d$/, "");

export function createNetGunView(scene: Scene, manifest: Manifest, shared: SharedMaterials, motion: Motion): NetGunView {
  const models = new Models(scene, manifest, shared, motion);
  const loaded = new Map<string, readonly Part[]>();
  /** Asked for, also while still on the way. */
  const asked: string[] = [];
  const slots = new Map<string, { slot: TransformNode; floor: number; born: number }>();
  let own: { node: TransformNode; nets: AbstractMesh[]; lantern: Mesh } | null = null;
  let other: { cat: Pick<Avatar, "setGun">; key: string; node: TransformNode; lantern: Mesh | null } | null = null;
  let loading: Promise<void> | null = null;
  let disposed = false;

  const load = async (asset: string) => {
    if (!models.has(asset)) return;
    asked.push(asset);
    const got = await models.use(asset);
    if (got && !disposed) loaded.set(asset, got);
  };

  /** Without a model there is nothing to see of it: what it does is told by the mouse that stands still. */
  const place = (id: string, asset: string, now: number, floor: () => number) => {
    let s = slots.get(id);
    const parts = loaded.get(asset);
    if (s || !parts) return s;
    const slot = new TransformNode(id, scene);
    slot.rotationQuaternion = Quaternion.Identity();
    free(placeModel(parts, slot));
    slots.set(id, (s = { slot, floor: floor(), born: now }));
    return s;
  };
  const free = (meshes: AbstractMesh[]) => {
    for (const m of meshes) {
      m.isPickable = false;
      m.unfreezeWorldMatrix();
      m.doNotSyncBoundingInfo = false;
    }
    return meshes;
  };
  const lamp = (parent: TransformNode): Mesh => {
    const l = lanternMesh(scene);
    l.parent = parent;
    l.position.set(...LANTERN);
    return l;
  };

  const api: NetGunView = {
    preload: () => (loading ??= Promise.all([load(GUN), load(GUN_NET), load(NET_COVER)]).then(() => undefined)),
    update(map, nets, under, now, delay = 0) {
      const live = new Set<string>();
      const calm = !motion.on;
      for (const n of nets) {
        const id = `gun-net-${n.id}`;
        const s = place(id, GUN_NET, now, () => supportBelow(map.boxes, n.to[0], n.to[2], 0.1, n.to[1]) ?? map.bounds.min[1]);
        const pose = s && netPose(n, s.floor, netClock(n, now, delay), calm);
        if (!s || !pose) continue;
        live.add(id);
        const [dx, dy, dz] = n.to.map((v, i) => v - n.from[i]!) as Vec3;
        const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
        s.slot.position.set(...pose.pos);
        s.slot.scaling.setAll(pose.size);
        Quaternion.RotationYawPitchRollToRef(Math.atan2(dx, dz), pitch + (Math.PI / 2 - pitch) * pose.down, pose.spin, s.slot.rotationQuaternion!);
      }
      for (const m of under) {
        const id = `net-cover-${m.id}`;
        const s = place(id, NET_COVER, now, () => 0);
        if (!s) continue;
        live.add(id);
        const pose = coverPose(m.left, calm, now - s.born);
        s.slot.position.set(...m.pos);
        s.slot.scaling.set(pose.wide, pose.high, pose.wide);
        Quaternion.RotationYawPitchRollToRef(m.yaw, 0, pose.lean, s.slot.rotationQuaternion!);
      }
      for (const [id, s] of slots)
        if (!live.has(id)) {
          s.slot.dispose();
          slots.delete(id);
        }
    },
    hand(camera, shots, ago, lantern) {
      const parts = loaded.get(GUN);
      if (shots === null || !parts) return own?.node.setEnabled(false);
      if (!own) {
        const node = new TransformNode("fp-gun", scene);
        node.parent = camera;
        // Copies of its own: an instance would share the drawing group with the guns in the room.
        const meshes = parts.map(({ mesh, at }) => {
          const m = mesh.clone(mesh.name, node);
          for (const l of m.getLODLevels().slice()) m.removeLODLevel(l.mesh!);
          m.setEnabled(true);
          m.scaling.copyFrom(at.scale);
          m.rotationQuaternion = at.turn.clone();
          m.position.copyFrom(at.pos);
          m.renderingGroupId = VIEW_MODEL_GROUP;
          m.receiveShadows = true;
          return m;
        });
        free(meshes);
        const l = lamp(node);
        l.renderingGroupId = VIEW_MODEL_GROUP;
        own = { node, nets: meshes.filter((m) => nodeOf(m).startsWith("net_")).sort((a, b) => (nodeOf(a) < nodeOf(b) ? -1 : 1)), lantern: l };
      }
      const k = kick(ago, !motion.on);
      own.node.setEnabled(true);
      own.node.position.set(HAND.at[0], HAND.at[1] + 0.02 * k, HAND.at[2] - 0.09 * k);
      own.node.rotation.set(HAND.turn[0] - 0.3 * k, HAND.turn[1], HAND.turn[2]);
      own.nets.forEach((m, i) => m.setEnabled(i < shots));
      own.lantern.setEnabled(lantern);
    },
    paw(cat, shots, lantern) {
      const key = `${shots} ${lantern}`;
      if (other && (other.cat !== cat || other.key !== key)) {
        other.cat.setGun(null);
        other.lantern?.dispose(false, true);
        other.node.dispose();
        other = null;
      }
      const parts = loaded.get(GUN);
      if (!cat || other || !parts) return;
      const node = new TransformNode("paw-gun", scene);
      for (const m of free(placeModel(parts, node))) {
        const n = /^net_(\d)$/.exec(nodeOf(m));
        if (n) m.setEnabled(+n[1]! <= shots);
      }
      other = { cat, key, node, lantern: lantern ? lamp(node) : null };
      cat.setGun(node);
    },
    clear() {
      for (const s of slots.values()) s.slot.dispose();
      slots.clear();
      api.paw(null, 0, false);
      // Its materials are those of the house.
      own?.lantern.dispose(false, true);
      own?.node.dispose();
      own = null;
    },
    dispose() {
      disposed = true;
      api.clear();
      for (const asset of asked.splice(0)) models.release(asset);
    },
  };
  return api;
}
