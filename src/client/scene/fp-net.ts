// The cat's net in first person (spec player-controls): drawn in its own rendering group with the
// depth buffer cleared first, so a wall right in front never hides it, and swung by the same action
// that starts a server swing. The hoop is down in the middle of the view, as far away as it reaches there and as big as it
// catches, at the moment the server judges the catch by (NET.windUpMs), and stays there a little longer when it caught something.
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateRibbon } from "@babylonjs/core/Meshes/Builders/ribbonBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MorphTarget } from "@babylonjs/core/Morph/morphTarget";
import { MorphTargetManager } from "@babylonjs/core/Morph/morphTargetManager";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { lanternMesh } from "./lamp-mesh";
import { loadCharacter } from "./characters";
import { matte } from "./materials";

/** Rendering group of first-person view models. */
export const VIEW_MODEL_GROUP = 1;

export interface FirstPersonNet {
  swing(): void;
  /** How far away the hoop comes down, m: before it is down. */
  aim(distance: number): void;
  /** The last swing caught something: the net stays down and shakes. */
  hit(): void;
  update(dt: number): void;
  setVisible(on: boolean): void;
  /** A swing is on. */
  readonly busy: boolean;
  /** Hangs the lantern of an evening round on the net. */
  setLantern(on: boolean): void;
  dispose(): void;
}

/** Turns of the net at rest: held up at the right, the opening half turned away from the view. */
const REST = { x: 0.24, y: 0.42, z: -0.2 } as const;
/** Where the paw is at rest and when the net is down, m in the frame of the camera. */
const HAND = { rest: [0.36, -0.36, 0.72], down: [0.24, -0.46, 0.55] } as const;
/** The net at rest is drawn this much smaller: it is there all the time. */
const SMALL = 0.8;
/** From the paw to the middle of the hoop, and its width, as on the cat (assets/blender/characters.py). */
const HOOP = { radius: NET.hoop, height: 0.612 } as const;
/** The paw stays this far behind the hoop, m, and nearer than the second the hoop does not come. */
const BEHIND = 0.5;
const NEAREST = 0.5;
/** Where the lantern hangs: under the hoop, on the side of the view. */
const LANTERN = [-0.03, 0.4, -0.03] as const;
/** The way from the wrist to the elbow, in the frame of the model, where the stick runs along -z. */
const FOREARM = new Vector3(-0.22, -0.34, 0.92);
/** So much longer than on the cat: its end is never in the view. */
const LONG = 5;
/** What goes out with the hoop when the stick stretches; the wood between follows by its weights. */
const FAR_END = /^(hoop|bag)$/;
/** What of the cat is seen in first person: the net and the paw that holds it. */
const PAW = /^(grip|hoop|bag|hand1|fingers1|forearm1)$/;

const WIND = NET.windUpMs / 1000;
const LIFT = WIND * 0.55;
const HOLD = 0.1;
const BACK = (NET.windUpMs + NET.swingMs) / 1000 - WIND - HOLD;
/** After a catch the net stays down this much longer, s. */
const HIT_HOLD = 0.35;

/**
 * Where the net is in its swing, `t` seconds after the click: 0 at rest, -0.25 lifted back, 1 down.
 * It is down when the server judges the catch.
 */
export function swingPose(t: number, hold = HOLD): number {
  if (t <= 0) return 0;
  if (t < LIFT) return -0.25 * Math.sin((t / LIFT) * (Math.PI / 2));
  if (t < WIND) return -0.25 + 1.25 * ((t - LIFT) / (WIND - LIFT)) ** 2;
  if (t < WIND + hold) return 1;
  const k = Math.min(1, (t - WIND - hold) / BACK);
  return 1 - k * k * (3 - 2 * k);
}

/** Knotted cord on clear ground, one mesh of the net. */
function cord(scene: Scene): RawTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = Math.min(i % n, n - (i % n));
    const y = Math.min(Math.floor(i / n), n - Math.floor(i / n));
    const on = Math.min(x, y) < 3.2 || Math.hypot(x, y) < 6;
    px.set([255, 255, 255, on ? 255 : 0], i * 4);
  }
  const tex = new RawTexture(px, n, n, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  tex.hasAlpha = true;
  return tex;
}

interface Net {
  meshes: Mesh[];
  /** Makes the stick this much longer, m. */
  stretch(by: number): void;
}

/** The net until the cat's model is there, or without it: a wooden handle, a red hoop and a bag of cord. The paw is at y = 0. */
function placeholder(scene: Scene): Net {
  const wood = matte(scene, "fp-net-wood", new Color3(0.27, 0.12, 0.04), 0.6);
  const red = matte(scene, "fp-net-hoop", new Color3(0.42, 0.03, 0.02), 0.4);
  const cords = matte(scene, "fp-net-cord", new Color3(0.86, 0.8, 0.66), 0.95);
  cords.albedoTexture = cord(scene);
  cords.useAlphaFromAlbedoTexture = true;
  cords.transparencyMode = 2;
  cords.backFaceCulling = false;
  const handle = CreateCylinder("fp-net-handle", { height: 0.52, diameterTop: 0.024, diameterBottom: 0.034, tessellation: 12 }, scene);
  handle.material = wood;
  const hoop = CreateTorus("fp-net-hoop", { diameter: HOOP.radius * 2, thickness: 0.026, tessellation: 32 }, scene);
  hoop.material = red;
  hoop.position.y = HOOP.height;
  hoop.rotation.x = Math.PI / 2;
  const rings: Vector3[][] = [];
  const depth = 0.3;
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    const r = HOOP.radius * Math.sqrt(Math.max(0, 1 - k ** 2.6)) + 0.004;
    rings.push(
      Array.from({ length: 25 }, (_, j) => {
        const a = (j / 24) * Math.PI * 2;
        return new Vector3(Math.cos(a) * r, HOOP.height + Math.sin(a) * r, -depth * k);
      }),
    );
  }
  const bag = CreateRibbon("fp-net-bag", { pathArray: rings }, scene);
  bag.material = cords;
  // u goes around the hoop, v into the bag.
  const uv: number[] = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 24; j++) uv.push((j / 24) * 16, (i / 8) * 7);
  bag.setVerticesData("uv", uv);
  const stretch = (by: number) => {
    handle.scaling.y = 1 + by / 0.52;
    handle.position.y = 0.16 + by / 2;
    hoop.position.y = HOOP.height + by;
    bag.position.y = by;
  };
  stretch(0);
  return { meshes: [handle, hoop, bag], stretch };
}

/** The paw with the net out of the cat's own model, as one mesh with the cat's own fur and wood: what other players see is what I hold. */
export function pawOf(container: AssetContainer, scene: Scene): Net | null {
  const from = container.meshes.find((m) => /_LOD0(_primitive\d+)?$/.test(m.name) && /(^|\.)coat$/.test(m.material?.name ?? ""));
  const bones = from?.skeleton?.bones;
  const [position, weight, index] = ["position", "matricesWeights", "matricesIndices"].map((kind) => from?.getVerticesData(kind));
  const triangles = from?.getIndices();
  const grip = bones?.find((b) => b.name === "grip");
  if (!from || !bones || !position || !weight || !index || !triangles || !grip) return null;
  const at = (name: string) => Vector3.TransformCoordinates(Vector3.ZeroReadOnly, bones.find((b) => b.name === name)!.getAbsoluteInverseBindMatrix().clone().invert());
  const [origin, wrist, elbow] = [at("grip"), at("hand1"), at("forearm1")];
  // The model lies with its arm out to the side: here the arm comes from below, out of the view.
  const arm = bones.map((b) => /^(fore)?arm1$/.test(b.name));
  const [is, want] = [elbow.subtract(wrist).normalize(), FOREARM.normalizeToNew()];
  const axis = Vector3.Cross(is, want).normalize();
  const angle = Math.acos(Vector3.Dot(is, want));
  const bent = (kind: string, v: number, at: Vector3): Vector3 => {
    const k = [0, 1, 2, 3].reduce((sum, i) => sum + (arm[index[v * 4 + i]!] ? weight[v * 4 + i]! : 0), 0);
    const turn = Matrix.RotationAxis(axis, angle * k);
    if (kind !== "position") return Vector3.TransformNormal(at, turn);
    const from = at.subtract(wrist);
    from.addInPlace(is.scale(Math.max(0, Vector3.Dot(from, is)) * (LONG - 1) * k));
    return Vector3.TransformNormal(from, turn).add(wrist).subtract(origin);
  };
  const mine = bones.map((b) => PAW.test(b.name));
  const inPaw = (v: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (mine[index[v * 4 + k]!] ? weight[v * 4 + k]! : 0), 0) > 0.5;
  const far = bones.map((b) => FAR_END.test(b.name));
  const farOut = (v: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (far[index[v * 4 + k]!] ? weight[v * 4 + k]! : 0), 0);
  const place = new Map<number, number>();
  const indices: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const corner = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
    if (!corner.every(inPaw)) continue;
    for (const v of corner) {
      if (!place.has(v)) place.set(v, place.size);
      indices.push(place.get(v)!);
    }
  }
  const mesh = new Mesh("fp-net-paw", scene);
  const vertices = [...place.keys()];
  for (const [kind, n] of [["position", 3], ["normal", 3], ["tangent", 4], ["uv", 2]] as const) {
    const all = from.getVerticesData(kind);
    if (!all) continue;
    mesh.setVerticesData(
      kind,
      vertices.flatMap((v) => {
        const own = Array.from(all.slice(v * n, v * n + n));
        return kind === "uv" ? own : [...bent(kind, v, Vector3.FromArray(own)).asArray(), ...own.slice(3)];
      }),
    );
  }
  mesh.setIndices(indices);
  // The same with the stick a metre longer: the drawing goes as far between the two as the stick is long.
  const long = new MorphTarget("longer", 0, scene);
  const at0 = mesh.getVerticesData("position")!;
  long.setPositions(Float32Array.from(at0, (x, i) => (i % 3 === 2 ? x - farOut(vertices[(i - 2) / 3]!) : x)));
  const targets = new MorphTargetManager(scene);
  targets.addTarget(long);
  mesh.morphTargetManager = targets;
  // The scene keeps it, and the places in it, for longer than the mesh.
  mesh.onDisposeObservable.addOnce(() => targets.dispose());
  mesh.material = from.material;
  // The file is right-handed, and there the stick runs forwards, with the bag up.
  mesh.scaling.z = -1;
  mesh.rotation.x = -Math.PI / 2;
  return { meshes: [mesh], stretch: (by) => void (long.influence = by) };
}

export function createFirstPersonNet(scene: Scene, camera: Camera): FirstPersonNet {
  scene.setRenderingAutoClearDepthStencil(VIEW_MODEL_GROUP, true, true, false);
  const net = new TransformNode("fp-net", scene);
  net.parent = camera;
  const grip = new TransformNode("fp-net-grip", scene);
  grip.parent = net;
  net.rotationQuaternion = Quaternion.Identity();
  const rest = Quaternion.RotationYawPitchRoll(REST.y, REST.x, REST.z);
  const down = Quaternion.Identity();
  const hand = Vector3.FromArray(HAND.down);
  /** How much longer the stick is when the hoop is down, m. */
  let longer = 0;
  let disposed = false;
  const take = (meshes: readonly Mesh[]) => {
    for (const m of meshes) {
      m.parent = grip;
      m.isPickable = false;
      m.renderingGroupId = VIEW_MODEL_GROUP;
      // In the shade behind a wall the net gets no sun either.
      m.receiveShadows = true;
    }
  };
  const first = placeholder(scene);
  let drawn = first;
  take(first.meshes);
  void loadCharacter(scene, "cat").then((container) => {
    const paw = container && !disposed && pawOf(container, scene);
    if (!paw) return;
    drawn = paw;
    take(paw.meshes);
    for (const m of first.meshes) m.dispose(false, true);
    if (t < 0) place(0);
  });
  let t = -1;
  let hold = HOLD;
  let lantern: Mesh | null = null;
  const aim = (distance: number) => {
    const far = Math.max(NEAREST, distance);
    hand.z = Math.min(HAND.down[2], far - BEHIND);
    const way = new Vector3(0, 0, far).subtract(hand);
    longer = way.length() - HOOP.height;
    const y = way.normalize();
    // The opening faces the floor, as far as the stick lets it.
    const z = Vector3.Down().subtract(y.scale(-y.y)).normalize();
    Quaternion.FromRotationMatrixToRef(Matrix.FromXYZAxesToRef(Vector3.Cross(y, z), y, z, new Matrix()), down);
  };
  aim(NET.reach);
  const place = (k: number, shake = 0) => {
    const on = Math.max(0, k);
    net.position.set(...(hand.asArray().map((v, i) => HAND.rest[i]! + (v - HAND.rest[i]!) * k) as [number, number, number]));
    net.scaling.setAll(SMALL + (1 - SMALL) * on);
    grip.rotation.x = shake;
    drawn.stretch(longer * on);
    if (lantern) lantern.position.y = LANTERN[1] + longer * on;
    Quaternion.SlerpToRef(rest, down, k, net.rotationQuaternion!);
  };
  /** However the net turns, the lantern hangs down. */
  const plumb = () => {
    if (!lantern?.isEnabled()) return;
    const m = grip.computeWorldMatrix(true).m;
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up.set(m[1]!, m[5]!, m[9]!).normalize(), lantern.rotationQuaternion!);
  };
  const up = new Vector3();
  place(0);
  return {
    get busy() {
      return t >= 0;
    },
    swing() {
      t = 0;
      hold = HOLD;
    },
    aim(distance) {
      if (t < WIND) aim(distance);
    },
    hit() {
      if (t < 0) t = WIND;
      hold = Math.max(t - WIND, 0) + HIT_HOLD;
    },
    update(dt) {
      if (t < 0) return plumb();
      t += dt;
      const caught = hold > HOLD && t > WIND && t < WIND + hold;
      place(swingPose(t, hold), caught ? Math.sin(t * 60) * 0.05 : 0);
      if (t >= WIND + hold + BACK) {
        t = -1;
        place(0);
      }
      plumb();
    },
    setVisible(on) {
      net.setEnabled(on);
    },
    setLantern(on) {
      if (on && !lantern) {
        lantern = lanternMesh(scene);
        lantern.parent = grip;
        lantern.position.set(...LANTERN);
        lantern.rotationQuaternion = new Quaternion();
        lantern.scaling.setAll(1.15);
        lantern.renderingGroupId = VIEW_MODEL_GROUP;
      }
      lantern?.setEnabled(on);
    },
    dispose() {
      disposed = true;
      // The paw wears the fur of all cats: only what is the net's own goes.
      for (const m of first.meshes) if (!m.isDisposed()) m.dispose(false, true);
      lantern?.dispose(false, true);
      net.dispose();
    },
  };
}
