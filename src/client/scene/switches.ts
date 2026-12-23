// The light cords and the fuse box of an evening round (OpenSpec lights-out). They are not among the placements of the
// map: a round by day has none. All cords are instances of one model, so those on screen together are one draw per part.
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { LightSwitch, MapDef, RoomId } from "../../shared/maps/types";
import type { Manifest } from "./assets";
import { matte } from "./materials";
import { Models, type Part, placeModel } from "./models";
import type { Motion } from "./moving";
import type { SharedMaterials } from "./shared-materials";

export const CORD = "house/light-cord";
export const FUSE_BOX = "house/fuse-box";
/** The parts that move, by the names of their nodes. */
const MOVES = /^(pull|lever)/;

/** A cord goes down this far, m, and is down and up again after these times, s. */
const PULL = { by: 0.06, down: 0.09, up: 0.4 } as const;
/** The lever points up while the box can be used; it swings down past the side away from the box, radians, in this time, s. */
const LEVER = { turn: Math.PI, time: 0.25 } as const;

/** How far down a cord is, 0 to 1, `t` seconds after somebody pulled it. */
export function pullPose(t: number): number {
  if (t <= 0 || t >= PULL.up) return 0;
  return t < PULL.down ? Math.sin((t / PULL.down) * (Math.PI / 2)) : (1 + Math.cos(((t - PULL.down) / (PULL.up - PULL.down)) * Math.PI)) / 2;
}

export interface Switches {
  /** Downloads the models, once. */
  preload(): Promise<void>;
  /** Hangs up the cords and the box of a map; null takes them away. */
  setMap(map: MapDef | null): void;
  /** Somebody pulled this cord. */
  pull(id: string): void;
  /** Whether the box can still be used. */
  setFuse(ready: boolean): void;
  /** Every frame: draws those in the rooms that are seen (null: all). */
  look(rooms: ReadonlySet<RoomId> | null, dt: number): void;
  dispose(): void;
}

interface Hung {
  at: LightSwitch;
  slot: TransformNode;
  moving: { mesh: InstancedMesh; y: number; turn: Quaternion }[];
  /** Seconds since it was pulled. */
  since: number;
}

export function createSwitches(scene: Scene, manifest: Manifest, shared: SharedMaterials, motion: Motion): Switches {
  const models = new Models(scene, manifest, shared, motion);
  const parts = new Map<string, readonly Part[]>();
  let loading: Promise<void> | null = null;
  let map: MapDef | null = null;
  let hung: Hung[] = [];
  let ready = true;
  /** 0 up, 1 down. */
  let lever = 0;
  let disposed = false;

  const partsOf = (asset: string): readonly Part[] => {
    let p = parts.get(asset);
    if (!p) parts.set(asset, (p = plain(scene, asset)));
    return p;
  };
  const hang = (at: LightSwitch, asset: string): Hung => {
    const slot = new TransformNode(`switch-${at.id}`, scene);
    slot.position.set(...at.pos);
    slot.rotation.y = at.yaw;
    const moving = placeModel(partsOf(asset), slot).flatMap((mesh) => {
      mesh.isPickable = false;
      if (!MOVES.test(mesh.name)) return [];
      mesh.unfreezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = false;
      return [{ mesh, y: mesh.position.y, turn: mesh.rotationQuaternion!.clone() }];
    });
    return { at, slot, moving, since: Infinity };
  };
  const clear = () => {
    for (const h of hung) h.slot.dispose();
    hung = [];
  };
  const hangAll = () => {
    clear();
    if (!map) return;
    hung = map.cords.map((c) => hang(c, CORD));
    if (map.fuseBox) hung.push(hang(map.fuseBox, FUSE_BOX));
  };
  const load = async (asset: string) => {
    if (!models.has(asset)) return;
    const got = await models.use(asset);
    if (!got || disposed) return;
    const before = parts.get(asset);
    parts.set(asset, got);
    if (!before) return;
    hangAll();
    dropPlain(before);
  };
  return {
    preload: () => (loading ??= Promise.all([load(CORD), load(FUSE_BOX)]).then(() => undefined)),
    setMap(next) {
      map = next;
      ready = true;
      lever = 0;
      hangAll();
    },
    pull(id) {
      const h = hung.find((x) => x.at.id === id);
      if (h) h.since = 0;
    },
    setFuse(on) {
      ready = on;
    },
    look(rooms, dt) {
      const to = ready ? 0 : 1;
      // Reduced motion: the lever is just where it belongs, and the cords hang still.
      const calm = !motion.on;
      lever = calm ? to : lever < to ? Math.min(to, lever + dt / LEVER.time) : Math.max(to, lever - dt / LEVER.time);
      for (const h of hung) {
        h.slot.setEnabled(!rooms || rooms.has(h.at.room));
        h.since += dt;
        for (const { mesh, y, turn } of h.moving) {
          if (h.at === map?.fuseBox) Quaternion.RotationAxis(Vector3.Forward(), -lever * LEVER.turn).multiplyToRef(turn, mesh.rotationQuaternion!);
          else mesh.position.y = y - (calm ? 0 : pullPose(h.since) * PULL.by);
        }
      }
    },
    dispose() {
      disposed = true;
      clear();
      for (const [asset, p] of parts) {
        if (p[0]?.mesh.name.startsWith("plain")) dropPlain(p);
        else models.release(asset);
      }
    },
  };
}

type Block = readonly [size: readonly [number, number, number], at: readonly [number, number, number], paint: readonly [number, number, number]];
const PALE = [0.86, 0.78, 0.62] as const;
const METAL = [0.2, 0.24, 0.27] as const;

/** Simple shapes until the model is here, or when it does not come. */
function plain(scene: Scene, asset: string): readonly Part[] {
  const fixed: Block[] = asset === CORD ? [[[0.09, 0.12, 0.05], [0, 1.35, 0.025], PALE]] : [[[0.6, 0.8, 0.12], [0, 1.15, 0.06], METAL]];
  const moving: Block[] = asset === CORD ? [[[0.012, 0.75, 0.012], [0, 0.92, 0.035], PALE], [[0.05, 0.09, 0.05], [0, 0.5, 0.035], PALE]] : [[[0.05, 0.26, 0.05], [0, 0.13, 0], PALE]];
  const material = matte(scene, `plain-${asset}`, Color3.White(), 0.7);
  const make = (name: string, blocks: Block[], pos: Vector3): Part => {
    const mesh = Mesh.MergeMeshes(
      blocks.map(([[width, height, depth], at, paint]) => {
        const b = CreateBox(name, { width, height, depth }, scene);
        b.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: b.getTotalVertices() }, () => [...paint, 1]).flat());
        b.position.set(...at);
        return b;
      }),
      true,
    )!;
    mesh.name = name;
    mesh.material = material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return { mesh, at: { scale: Vector3.One(), turn: Quaternion.Identity(), pos } };
  };
  return [make("plain", fixed, Vector3.Zero()), make(asset === CORD ? "pull" : "lever", moving, asset === CORD ? Vector3.Zero() : new Vector3(0.36, 1.15, 0.06))];
}

function dropPlain(parts: readonly Part[]): void {
  parts[0]?.mesh.material?.dispose();
  for (const { mesh } of parts) mesh.dispose();
}
