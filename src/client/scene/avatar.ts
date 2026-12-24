// Characters on screen: the accepted skinned GLBs of the mouse and the cat with the net
// (rebuild-on-babylon 4.3, loaded by characters.ts), with a small placeholder built from primitives
// while they load or if they fail. The player colour tints each. The game talks to the Avatar
// interface only.
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { BODY, MOVE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import { instantiateCharacter, isPlayerPart, loadCharacter, locomotion, type CharacterInstance } from "./characters";
import { lanternCopy } from "./lamp-mesh";
import type { Lighting } from "./lights";
import { fadesInDark } from "./ambient-shade";
import { matte } from "./materials";
import { mine } from "./shown-mouse";

export type AvatarKind = "mouse" | "cat";

export interface Avatar {
  readonly kind: AvatarKind;
  readonly root: TransformNode;
  /** Feet position and facing; `speed` in m/s drives the walk bob. */
  setPose(pos: Vec3, yaw: number, speed: number, airborne: boolean): void;
  /** Plays the net swing (cat only), `offsetMs` after its start. */
  swing(offsetMs?: number): void;
  /** Plays the caught reaction (mouse only). */
  caught(): void;
  setVisible(on: boolean): void;
  /** Whether anything of it can be on the screen from where the eye is (world.ts): out of sight it costs no draw calls. */
  setSeen(on: boolean): void;
  /** Ghost look: see-through and not casting a shadow. */
  setGhost(on: boolean): void;
  /**
   * The mouse around its disguise: its size, how much of it shows (1 all, 0 nothing) and a turn on
   * top of its facing. Call it after `setPose`.
   */
  setShape(size: number, opacity: number, turn?: number): void;
  /** Plays the artist's clip for turning into an object or back; false when the model has none. */
  change(toObject: boolean): boolean;
  /** Holds a piece of cheese over its head (mouse only). */
  setCarrying(on: boolean): void;
  /** It is my own: the light of the mouse holes, which shows through walls, is not drawn over it. */
  setMine(): void;
  /** Hangs the lantern of an evening round on the net (cat only). */
  setLantern(on: boolean): void;
  /** Holds this in the paw in place of the net (cat only), or the net again. It stays the caller's. */
  setGun(gun: TransformNode | null): void;
  dispose(): void;
}

/** From the frame of a gun (up +y, its way +z) to that of the paw, where the stick of the net runs along -z and its bag hangs at +y. */
const GUN_TURN = Quaternion.RotationAxis(new Vector3(0, 1, -1).normalize(), Math.PI);

/** Where the lantern hangs, from the end of the stick, just under the hoop. It hangs straight down (`plumb`). */
const LANTERN_AT: Vec3 = [0.02, -0.05, -0.016];

/** A ghost lets the room through, but its colour still tells who it is. */
const GHOST_OPACITY = 0.55;

const GINGER = new Color3(0.89, 0.49, 0.17);
const MOUSE_GREY = new Color3(0.62, 0.6, 0.58);
const PINK = new Color3(0.93, 0.62, 0.62);

/** A flat material; `c` is a gamma-space colour (or already linear when `linear`). */
function mat(scene: Scene, name: string, c: Color3, linear = false): PBRMaterial {
  return matte(scene, name, linear ? c : c.toLinearSpace(), 0.7);
}

/** A colour in linear space, as the materials expect. */
export function hexColor(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, "0")}`).toLinearSpace();
}

/** A net for the cat: a handle and a hoop with a see-through bag. */
export function createNet(scene: Scene, name: string): TransformNode {
  const net = new TransformNode(name, scene);
  const handle = CreateCylinder(`${name}-handle`, { height: 0.7, diameter: 0.03, tessellation: 8 }, scene);
  handle.material = mat(scene, `${name}-wood`, new Color3(0.55, 0.38, 0.22));
  handle.position.y = 0.35;
  handle.parent = net;
  const hoop = CreateTorus(`${name}-hoop`, { diameter: 0.34, thickness: 0.025, tessellation: 20 }, scene);
  hoop.material = mat(scene, `${name}-rim`, new Color3(0.3, 0.3, 0.32));
  hoop.position.y = 0.86;
  hoop.rotation.x = Math.PI / 2;
  hoop.parent = net;
  const bag = CreateSphere(`${name}-bag`, { diameter: 0.32, segments: 8 }, scene);
  const bagMat = mat(scene, `${name}-mesh`, new Color3(0.9, 0.9, 0.86));
  bagMat.alpha = 0.35;
  bag.material = bagMat;
  bag.scaling.y = 1.2;
  bag.position.set(0, 0.86, 0.12);
  bag.parent = net;
  return net;
}

/**
 * A character on screen: the accepted GLB once it has loaded (`useModels`), the primitive
 * placeholder until then or without it.
 */
export function createAvatar(scene: Scene, kind: AvatarKind, color: number, lighting: Lighting | null, name: string = kind, useModels = true): Avatar {
  const root = new TransformNode(name, scene);
  const body = new TransformNode(`${name}-body`, scene);
  body.parent = root;
  const parts: Mesh[] = [];
  const add = (m: Mesh) => {
    m.parent = body;
    parts.push(m);
    return m;
  };
  let net: TransformNode | null = null;
  const player = hexColor(color);

  if (kind === "mouse") {
    const h = BODY.mouse.height;
    const torso = add(CreateCapsule(`${name}-torso`, { radius: 0.13, height: 0.36, tessellation: 12 }, scene));
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.15, -0.02);
    torso.material = mat(scene, `${name}-fur`, MOUSE_GREY);
    const vest = add(CreateCapsule(`${name}-vest`, { radius: 0.135, height: 0.2, tessellation: 12 }, scene));
    vest.rotation.x = Math.PI / 2;
    vest.position.set(0, 0.16, -0.04);
    vest.material = mat(scene, `${name}-colour`, player, true);
    const head = add(CreateSphere(`${name}-head`, { diameter: 0.19, segments: 10 }, scene));
    head.position.set(0, h - 0.12, 0.15);
    head.material = torso.material;
    for (const s of [-1, 1]) {
      const ear = add(CreateCylinder(`${name}-ear`, { height: 0.015, diameter: 0.11, tessellation: 12 }, scene));
      ear.rotation.x = Math.PI / 2;
      ear.position.set(s * 0.07, h - 0.02, 0.12);
      ear.material = mat(scene, `${name}-ear`, PINK);
    }
    const tail = add(CreateCylinder(`${name}-tail`, { height: 0.3, diameterTop: 0.01, diameterBottom: 0.025, tessellation: 6 }, scene));
    tail.rotation.x = -Math.PI / 2.6;
    tail.position.set(0, 0.07, -0.3);
    tail.material = mat(scene, `${name}-tail`, PINK);
  } else {
    const torso = add(CreateCapsule(`${name}-torso`, { radius: 0.2, height: 0.7, tessellation: 12 }, scene));
    torso.position.set(0, 0.45, 0);
    torso.material = mat(scene, `${name}-fur`, GINGER);
    const collar = add(CreateTorus(`${name}-collar`, { diameter: 0.3, thickness: 0.05, tessellation: 16 }, scene));
    collar.position.set(0, 0.74, 0);
    collar.material = mat(scene, `${name}-colour`, player, true);
    const head = add(CreateSphere(`${name}-head`, { diameter: 0.3, segments: 12 }, scene));
    head.position.set(0, 0.86, 0.04);
    head.material = torso.material;
    for (const s of [-1, 1]) {
      const ear = add(CreateCylinder(`${name}-ear`, { height: 0.12, diameterTop: 0, diameterBottom: 0.1, tessellation: 4 }, scene));
      ear.position.set(s * 0.09, 1.0, 0.02);
      ear.material = torso.material;
    }
    net = createNet(scene, `${name}-net`);
    net.parent = body;
    net.position.set(0.24, 0.35, 0.1);
    net.rotation.x = 0.35;
    for (const m of net.getChildMeshes()) parts.push(m as Mesh);
  }
  for (const m of parts) {
    m.receiveShadows = true;
    lighting?.addCaster(m);
  }

  let swingT = -1;
  let bob = 0;
  let last = performance.now();
  let ghost = false;
  let disposed = false;
  let visible = true;
  let seen = true;
  /** The accepted GLB character once loaded (the placeholder until then). */
  let model: CharacterInstance | null = null;
  /** A swing that started before the GLB arrived (performance time of its start). */
  let pendingSwingAt: number | null = null;
  let lastSpeed = 0;
  let lastAir = false;
  let carrying = false;
  /** Paws up only where the model has the clips. */
  const clipNow = (speed: number, air: boolean) => locomotion(speed, air, kind, carrying && !!model?.clips.has("carry") && model.clips.has("carryIdle"));
  let size = 1;
  let opacity = 1;
  let casting = true;
  let own = false;
  let lit = false;
  let lantern: InstancedMesh | null = null;
  let gun: TransformNode | null = null;
  const boneNow = (name: string) => model?.entries.rootNodes.flatMap((r) => (r as TransformNode).getChildTransformNodes(false)).find((n) => n.name === name) ?? null;
  /** The frame of the paw that holds the net, and the end of its stick. */
  let grip: TransformNode | null = null;
  let hoop: TransformNode | null = null;
  const up = new Vector3();
  /** The net is part of the cat's mesh: its paw shrinks it to nothing. No clip touches that. */
  const hold = () => {
    if (!grip) return;
    grip.scaling.setAll(gun ? 0.0001 : 1);
    if (!gun) return;
    gun.parent = grip.parent;
    gun.setEnabled(true);
    gun.rotationQuaternion ??= new Quaternion();
    gun.position.copyFrom(grip.position);
    (grip.rotationQuaternion ?? Quaternion.Identity()).multiplyToRef(GUN_TURN, gun.rotationQuaternion);
  };
  /** On the model's grip, once it is there; it goes with the model. */
  const hang = () => {
    grip = boneNow("grip");
    hoop = boneNow("hoop");
    hold();
    if (!grip) return;
    if (lit && !lantern) {
      lantern = lanternCopy(scene);
      lantern.parent = hoop;
      lantern.position.set(...LANTERN_AT);
      lantern.rotationQuaternion = new Quaternion();
      lantern.scaling.setAll(1.6);
    }
    lantern?.setEnabled(lit);
  };
  /** However the paw turns, the lantern hangs down, and where the net lies on the floor it stands beside it. The model is mirrored on import, and so is the lantern (lamp-mesh.ts). */
  const plumb = () => {
    if (!lit || !lantern || !hoop) return;
    // Up in the world, seen from the stick. The rows as they are: getRotationMatrixToRef would take the mirror out of them.
    const m = hoop.computeWorldMatrix(true).m;
    up.set(m[1]!, m[5]!, m[9]!);
    const scale = up.length();
    up.scaleInPlace(1 / scale);
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, lantern.rotationQuaternion!);
    const [x, y, z] = LANTERN_AT;
    const foot = x * m[1]! + y * m[5]! + z * m[9]! + m[13]! + lantern.getBoundingInfo().minimum.y * lantern.scaling.y * scale;
    lantern.position.set(x, y, z).addInPlace(up.scaleInPlace(Math.max(0, root.position.y - foot) / scale));
  };
  const opacityNow = () => (ghost ? GHOST_OPACITY : 1) * opacity;
  /** The materials of a model say themselves whether they are see-through, and then `visibility` alone changes nothing. */
  let clear = false;
  const setClear = (on: boolean) => {
    if (!model || on === clear) return;
    clear = on;
    for (const m of new Set(model.meshes.map((x) => x.material as PBRMaterial | null))) {
      if (!m) continue;
      const cut = m.needAlphaTesting();
      if (on) m.transparencyMode = cut ? PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND : PBRMaterial.PBRMATERIAL_ALPHABLEND;
      else m.transparencyMode = cut ? PBRMaterial.PBRMATERIAL_ALPHATEST : PBRMaterial.PBRMATERIAL_OPAQUE;
      // Its depth first: nobody sees the far side of a body, or its teeth, through the near one. It has no shadow then, so it is no draw more.
      m.needDepthPrePass = on;
    }
  };
  /** Applies the ghost look and the disguise to the meshes there are now. */
  const refresh = () => {
    const meshes = [...parts, ...(model?.meshes ?? [])];
    for (const m of meshes) m.visibility = opacityNow();
    setClear(opacityNow() < 1);
    const cast = !ghost && opacity === 1;
    if (cast !== casting) setCasting(meshes, cast);
    casting = cast;
    root.setEnabled(visible && seen && opacity > 0 && size > 0.01);
  };
  const setCasting = (meshes: readonly AbstractMesh[], on: boolean) => {
    for (const m of meshes) {
      // A root would bring all below it. The scarf lies on the body, whose shadow covers its own: one draw less each.
      if (!m.getTotalVertices() || isPlayerPart(m)) continue;
      if (on) lighting?.addCaster(m);
      else lighting?.removeCaster(m);
    }
  };
  if (useModels) {
    void loadCharacter(scene, kind).then((container) => {
      if (!container || disposed) return;
      model = instantiateCharacter(container, name, player);
      // The characters face -Z after import; the game faces +Z.
      const holder = new TransformNode(`${name}-model`, scene);
      holder.parent = root;
      holder.rotation.y = Math.PI;
      for (const r of model.entries.rootNodes) r.parent = holder;
      for (const m of model.meshes) {
        m.receiveShadows = true;
        if (kind === "mouse") fadesInDark(m.material);
        m.visibility = opacityNow();
        if (own) mine(m as Mesh);
      }
      setClear(opacityNow() < 1);
      if (casting) setCasting(model.meshes, true);
      // The placeholder goes.
      setCasting(parts, false);
      body.dispose(false, true);
      parts.length = 0;
      net = null;
      model.play(clipNow(lastSpeed, lastAir));
      // A swing in progress carries over to the model at the right point of the clip.
      if (pendingSwingAt !== null && kind === "cat") {
        const offset = performance.now() - pendingSwingAt;
        if (offset < model.durationMs("catch")) model.action("catch", offset);
      }
      pendingSwingAt = null;
      refresh();
      hang();
    });
  }
  const avatar: Avatar = {
    kind,
    root,
    setPose(pos, yaw, speed, airborne) {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      lastSpeed = speed;
      lastAir = airborne;
      root.position.set(pos[0], pos[1], pos[2]);
      root.rotation.y = yaw;
      if (model) {
        const clip = clipNow(speed, airborne);
        const pace = clip === "run" ? MOVE.mouseSpeed : clip === "carry" ? MOVE.carrierSpeed : 1.6;
        if (gun) hold();
        plumb();
        model.play(clip, clip === "walk" || clip === "run" || clip === "carry" ? Math.max(0.6, Math.min(1.6, speed / pace)) : 1);
        return;
      }
      bob += dt * speed * (kind === "mouse" ? 9 : 5);
      body.position.y = airborne || speed < 0.1 ? 0 : Math.abs(Math.sin(bob)) * (kind === "mouse" ? 0.03 : 0.04);
      if (net && swingT >= 0) {
        swingT += dt;
        const k = Math.min(1, swingT / 0.4);
        net.rotation.x = 0.35 + Math.sin(k * Math.PI) * 1.6;
        if (k >= 1) swingT = -1;
      }
    },
    swing(offsetMs = 0) {
      swingT = offsetMs / 1000;
      if (kind !== "cat") return;
      if (model) model.action("catch", offsetMs);
      else pendingSwingAt = performance.now() - offsetMs;
    },
    caught() {
      if (model && kind === "mouse") model.action("caught");
    },
    setVisible(on) {
      if (on === visible) return;
      visible = on;
      refresh();
    },
    setSeen(on) {
      if (on === seen) return;
      seen = on;
      refresh();
    },
    setGhost(on) {
      if (on === ghost) return;
      ghost = on;
      refresh();
    },
    setShape(s, o, turn = 0) {
      if (turn) root.rotation.y += turn;
      if (s === size && o === opacity) return;
      size = s;
      opacity = o;
      root.scaling.setAll(Math.max(0.01, s));
      refresh();
    },
    change(toObject) {
      return model?.action(toObject ? "transform" : "revert") ?? false;
    },
    setCarrying(on) {
      carrying = on;
    },
    setMine() {
      own = true;
      for (const m of [...parts, ...(model?.meshes ?? [])]) mine(m as Mesh);
    },
    setLantern(on) {
      if (kind !== "cat" || on === lit) return;
      lit = on;
      hang();
    },
    setGun(next) {
      if (kind !== "cat" || next === gun) return;
      if (gun) gun.parent = null;
      gun = next;
      gun?.setEnabled(!!grip);
      hold();
    },
    dispose() {
      disposed = true;
      // What is not this cat's does not go with it.
      if (gun) gun.parent = null;
      gun = null;
      lantern?.dispose();
      setCasting([...parts, ...(model?.meshes ?? [])], false);
      model?.dispose();
      root.dispose(false, true);
    },
  };
  return avatar;
}
