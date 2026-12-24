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
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { lanternMesh } from "./lamp-mesh";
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

/** Turns of the whole net at rest: held up at the right, the opening half turned to the view. */
const REST = { x: 0.3, y: -0.5, z: -0.22 } as const;
/** Where the paw is at rest and when the net is down, m in the frame of the camera. */
const PAW = { rest: [0.34, -0.74, 0.72], down: [0.28, -0.52, 0.55] } as const;
/** The net at rest is drawn this much smaller: it is there all the time. */
const SMALL = 0.8;
const HOOP = { radius: NET.hoop, height: 0.86 } as const;
/** The paw stays this far behind the hoop, m, and nearer than the second the hoop does not come. */
const BEHIND = 0.5;
const NEAREST = 0.5;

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

/** A butterfly net: a wooden handle, a brass hoop and a deep bag of cord that hangs down behind it. */
function build(scene: Scene): { net: TransformNode; head: TransformNode; handle: Mesh } {
  const net = new TransformNode("fp-net-grip", scene);
  const wood = matte(scene, "fp-net-wood", new Color3(0.27, 0.12, 0.04), 0.6);
  const brass = matte(scene, "fp-net-brass", new Color3(0.62, 0.36, 0.09), 0.35);
  brass.metallic = 0.6;
  const cords = matte(scene, "fp-net-cord", new Color3(0.86, 0.8, 0.66), 0.95);
  cords.albedoTexture = cord(scene);
  cords.useAlphaFromAlbedoTexture = true;
  cords.transparencyMode = 2;
  cords.backFaceCulling = false;
  const handle = CreateCylinder("fp-net-handle", { height: 0.7, diameterTop: 0.028, diameterBottom: 0.036, tessellation: 12 }, scene);
  handle.material = wood;
  handle.position.y = 0.34;
  const collar = CreateCylinder("fp-net-collar", { height: 0.05, diameter: 0.042, tessellation: 12 }, scene);
  collar.material = brass;
  collar.position.y = 0.675;
  const hoop = CreateTorus("fp-net-hoop", { diameter: HOOP.radius * 2, thickness: 0.02, tessellation: 32 }, scene);
  hoop.material = brass;
  hoop.position.y = HOOP.height;
  hoop.rotation.x = Math.PI / 2;
  // What sits at the end of the handle: the paw reaches out as far as the hoop has to go.
  const head = new TransformNode("fp-net-head", scene);
  head.parent = net;
  const rings: Vector3[][] = [];
  const depth = 0.34;
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    const r = HOOP.radius * Math.sqrt(Math.max(0, 1 - k ** 2.6)) + 0.004;
    rings.push(
      Array.from({ length: 25 }, (_, j) => {
        const a = (j / 24) * Math.PI * 2;
        // The bag reaches back and droops under its own weight.
        return new Vector3(Math.cos(a) * r, HOOP.height + Math.sin(a) * r - 0.16 * k * k, depth * k);
      }),
    );
  }
  const bag = CreateRibbon("fp-net-bag", { pathArray: rings }, scene);
  bag.material = cords;
  // u goes around the hoop, v into the bag.
  const uv: number[] = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 24; j++) uv.push((j / 24) * 16, (i / 8) * 7);
  bag.setVerticesData("uv", uv);
  for (const m of [handle, collar, hoop, bag]) {
    m.parent = m === handle ? net : head;
    m.renderingGroupId = VIEW_MODEL_GROUP;
    // In the shade behind a wall the net gets no sun either.
    m.receiveShadows = true;
  }
  return { net, head, handle };
}

export function createFirstPersonNet(scene: Scene, camera: Camera): FirstPersonNet {
  scene.setRenderingAutoClearDepthStencil(VIEW_MODEL_GROUP, true, true, false);
  const net = new TransformNode("fp-net", scene);
  net.parent = camera;
  const { net: grip, head, handle } = build(scene);
  grip.parent = net;
  net.rotationQuaternion = Quaternion.Identity();
  const rest = Quaternion.RotationYawPitchRoll(REST.y, REST.x, REST.z);
  const down = Quaternion.Identity();
  const paw = Vector3.FromArray(PAW.down);
  /** How much longer the handle is when the hoop is down, m. */
  let longer = 0;
  let t = -1;
  let hold = HOLD;
  let lantern: Mesh | null = null;
  const aim = (distance: number) => {
    const far = Math.max(NEAREST, distance);
    paw.z = Math.min(PAW.down[2], far - BEHIND);
    const way = new Vector3(0, 0, far).subtract(paw);
    longer = way.length() - HOOP.height;
    const y = way.normalize();
    // The opening faces the floor, as far as the handle lets it.
    const z = Vector3.Down().subtract(y.scale(-y.y)).normalize();
    Quaternion.FromRotationMatrixToRef(Matrix.FromXYZAxesToRef(Vector3.Cross(y, z), y, z, new Matrix()), down);
  };
  aim(NET.reach);
  const place = (k: number, shake = 0) => {
    const on = Math.max(0, k);
    net.position.set(...(paw.asArray().map((v, i) => PAW.rest[i]! + (v - PAW.rest[i]!) * k) as [number, number, number]));
    net.scaling.setAll(SMALL + (1 - SMALL) * on);
    // The wrist turns the opening down on the way: the bag comes over the mouse.
    grip.rotation.y = Math.PI * Math.min(1, on);
    grip.rotation.x = shake;
    head.position.y = longer * on;
    handle.scaling.y = 1 + (longer * on) / 0.7;
    handle.position.y = 0.34 + (longer * on) / 2;
    Quaternion.SlerpToRef(rest, down, k, net.rotationQuaternion!);
  };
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
      if (t < 0) return;
      t += dt;
      const caught = hold > HOLD && t > WIND && t < WIND + hold;
      place(swingPose(t, hold), caught ? Math.sin(t * 60) * 0.05 : 0);
      if (t >= WIND + hold + BACK) {
        t = -1;
        place(0);
      }
    },
    setVisible(on) {
      net.setEnabled(on);
    },
    setLantern(on) {
      if (on && !lantern) {
        lantern = lanternMesh(scene);
        lantern.parent = head;
        // Under the collar of the hoop, on the side of the view.
        lantern.position.set(-0.035, 0.66, -0.03);
        lantern.scaling.setAll(1.15);
        lantern.renderingGroupId = VIEW_MODEL_GROUP;
      }
      lantern?.setEnabled(on);
    },
    dispose() {
      net.dispose(false, true);
    },
  };
}
