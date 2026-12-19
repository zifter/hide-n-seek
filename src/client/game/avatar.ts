// Player avatars: gray-box mouse (hiders), a taller figure with a net (seeker), a translucent
// ghost, and disguises with the flaw (hider-disguise): a wobble at random 3-7 s intervals seeded
// by the player id, a mouse tail tip peeking out, and a slight hue shift.
import * as THREE from "three";
import { BODY, DISGUISE, NET, PALETTE, PROP_SIZE, Posture, type PropKind } from "../../shared/constants";
import { wobbleTilt as sharedWobbleTilt } from "../../shared/flaw";
import { hashString, mulberry32 } from "../../shared/rng";
import type { CharacterRig } from "../art/characters";
import type { AvatarKit } from "../art/dress";
import { cheeseMesh, propMesh } from "./scene";

export type AvatarKind = "mouse" | "seeker" | "ghost";

function labelSprite(text: string, color: number): THREE.Sprite {
  if (typeof document === "undefined") return new THREE.Sprite();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  const font = "600 40px system-ui, sans-serif";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 28;
  canvas.width = w;
  canvas.height = 56;
  ctx.font = font;
  ctx.fillStyle = "rgba(20,20,24,0.6)";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 56, 18);
  ctx.fill();
  ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  ctx.fillRect(10, 22, 10, 12);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 26, 30);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const s = new THREE.Sprite(mat);
  s.scale.set((w / 56) * 0.16, 0.16, 1);
  s.renderOrder = 10;
  return s;
}

function mouseBody(color: number): THREE.Group {
  const g = new THREE.Group();
  const { radius, height } = BODY.hider;
  const mat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.85, height - radius * 1.7, 4, 10), mat);
  body.position.y = height / 2;
  g.add(body);
  const earMat = new THREE.MeshLambertMaterial({ color: 0xf3b6c4 });
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), earMat);
    ear.position.set(s * 0.08, height - 0.02, -0.02);
    g.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshLambertMaterial({ color: 0x222222 }));
  nose.position.set(0, height * 0.62, -radius * 0.95);
  g.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.006, 0.3, 5), earMat);
  tail.rotation.x = Math.PI / 2.4;
  tail.position.set(0, 0.05, radius + 0.1);
  g.add(tail);
  return g;
}

function seekerBody(color: number): { body: THREE.Group; net: THREE.Group } {
  const g = new THREE.Group();
  const { radius, height } = BODY.seeker;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(radius, height - radius * 2, 4, 10), new THREE.MeshLambertMaterial({ color }));
  body.position.y = height / 2;
  g.add(body);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.9, 0.25, 10), new THREE.MeshLambertMaterial({ color: 0x333333 }));
  hat.position.y = height + 0.08;
  g.add(hat);
  const net = netModel();
  net.position.set(radius * 0.9, height * NET.chestFraction, -0.1);
  g.add(net);
  return { body: g, net };
}

/** A simple butterfly net: handle plus hoop and a translucent bag. */
export function netModel(): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), new THREE.MeshLambertMaterial({ color: 0x8a6a3a }));
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.45;
  g.add(handle);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 20), new THREE.MeshLambertMaterial({ color: 0x555555 }));
  hoop.position.z = -1.05;
  g.add(hoop);
  const bag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 14, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  bag.rotation.x = -Math.PI / 2;
  bag.position.z = -1.05;
  bag.position.y = 0;
  g.add(bag);
  return g;
}

/** Net swing pose over time since the swing start (wind-up then sweep). */
export function netSwingPose(net: THREE.Object3D, msSinceStart: number): void {
  const w = NET.windUpMs;
  const s = NET.swingMs;
  if (msSinceStart < 0 || msSinceStart > w + s) {
    net.rotation.set(0, 0, 0);
    return;
  }
  if (msSinceStart < w) {
    const k = msSinceStart / w;
    net.rotation.set(0.4 * k, 0.9 * k, 0);
  } else {
    const k = (msSinceStart - w) / s;
    net.rotation.set(0.4 - 1.0 * k, 0.9 - 1.8 * k, 0);
  }
}

export class Avatar {
  readonly root = new THREE.Group();
  kind: AvatarKind;
  private body: THREE.Object3D;
  net: THREE.Group | null = null;
  private label: THREE.Sprite;
  private disguise: { kind: PropKind; mesh: THREE.Object3D; tail: THREE.Mesh } | null = null;
  private disguiseVariant = "a";
  private outline: THREE.Mesh | null = null;
  private cheese: THREE.Mesh | null = null;
  private wobbleTimes: number[] = [];
  private rng: () => number;
  swingStartAt: number | null = null;
  /** Flaw seed of the current disguise (from the snapshot; 0 = unknown). */
  flaw = 0;
  /** Art rig (new art); null on the gray-box fallback. */
  rig: CharacterRig | null = null;
  private kit: AvatarKit | null;
  private bot: boolean;
  private last: { x: number; z: number } | null = null;
  private speed = 0;
  private posture: Posture = Posture.standing;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly colorIndex: number,
    kind: AvatarKind,
    kit: AvatarKit | null = null,
    bot = false,
  ) {
    this.kit = kit;
    this.bot = bot;
    this.kind = kind;
    this.rng = mulberry32(hashString(id));
    const color = PALETTE[colorIndex] ?? 0xffffff;
    this.body = this.makeBody(kind, color);
    this.root.add(this.body);
    this.label = labelSprite(name, color);
    this.root.add(this.label);
    this.placeLabel();
  }

  private makeBody(kind: AvatarKind, color: number): THREE.Object3D {
    this.rig?.dispose();
    this.rig = null;
    if (this.kit && kind !== "ghost") {
      const net = kind === "seeker" ? netModel() : null;
      this.rig = kind === "seeker" ? this.kit.seeker(color, this.bot, net) : this.kit.mouse(color, this.bot);
      this.net = this.rig.net;
      return this.rig.root;
    }
    if (kind === "seeker") {
      const { body, net } = seekerBody(color);
      this.net = net;
      return body;
    }
    this.net = null;
    const m = mouseBody(color);
    if (kind === "ghost") {
      m.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = (o.material as THREE.Material).clone();
          (o.material as THREE.Material).transparent = true;
          (o.material as THREE.Material).opacity = 0.4;
          (o.material as THREE.Material).depthWrite = false;
        }
      });
    }
    return m;
  }

  setKind(kind: AvatarKind): void {
    if (kind === this.kind) return;
    this.root.remove(this.body);
    this.kind = kind;
    this.body = this.makeBody(kind, PALETTE[this.colorIndex] ?? 0xffffff);
    this.root.add(this.body);
    this.placeLabel();
  }

  private placeLabel(): void {
    const h = this.kind === "seeker" ? BODY.seeker.height + 0.4 : BODY.hider.height + 0.2;
    this.label.position.set(0, h, 0);
  }

  setLabelVisible(v: boolean, throughWalls = false): void {
    this.label.visible = v;
    (this.label.material as THREE.SpriteMaterial).depthTest = !throughWalls;
  }

  setPose(x: number, y: number, z: number, yaw: number, posture: Posture): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    this.posture = posture;
    if (this.rig) return; // the rig's clips crouch the body
    const crouch = posture === Posture.crouching;
    const base = this.kind === "seeker" ? BODY.seeker : BODY.hider;
    this.body.scale.y = crouch ? base.crouchHeight / base.height : 1;
  }

  /** Advances the character's clips from its movement (half rate beyond 15 m is the caller's choice). */
  animate(dt: number): void {
    if (!this.rig || dt <= 0) return;
    const p = this.root.position;
    if (this.last) {
      const v = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt;
      this.speed = this.speed * 0.7 + v * 0.3;
    }
    this.last = { x: p.x, z: p.z };
    this.rig.update(dt, this.speed, this.posture);
  }

  /** Disguise rendering; `outline` adds the faint mouse outline and name (hiders and ghosts). */
  setDisguise(kind: PropKind | null, propYaw: number, outline: boolean, variant = "a"): void {
    if (!kind) {
      if (this.disguise) {
        this.root.remove(this.disguise.mesh);
        this.disguise = null;
      }
      if (this.outline) {
        this.root.remove(this.outline);
        this.outline = null;
      }
      this.body.visible = true;
      return;
    }
    if (!this.disguise || this.disguise.kind !== kind || this.disguiseVariant !== variant) {
      if (this.disguise) this.root.remove(this.disguise.mesh);
      const pivot = new THREE.Group();
      // The same model, variant, scale and material as the real prop (rich-house-art D7); only the
      // flaw differs: a slight hue offset (+8..12 degrees) as a tint, the wobble and the tail tip.
      const shift = (DISGUISE.tintHueMinDeg + this.rng() * (DISGUISE.tintHueMaxDeg - DISGUISE.tintHueMinDeg)) / 360;
      if (this.kit) {
        const model = this.kit.prop(kind, variant);
        model.name = "disguiseModel";
        applyFlawTint(model, shift);
        pivot.add(model);
      } else {
        const mesh = propMesh(kind);
        const mat = (mesh.material as THREE.MeshLambertMaterial).clone();
        const hsl = { h: 0, s: 0, l: 0 };
        mat.color.getHSL(hsl);
        mat.color.setHSL((hsl.h + shift) % 1, hsl.s, hsl.l);
        mesh.material = mat;
        pivot.add(mesh);
      }
      this.disguiseVariant = variant;
      // The tail tip peeking out from under the object.
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.08, 5), new THREE.MeshLambertMaterial({ color: 0xf3b6c4 }));
      tail.rotation.z = Math.PI / 2.3;
      const [sx] = PROP_SIZE[kind];
      tail.position.set(sx / 2 + 0.03, 0.012, 0);
      pivot.add(tail);
      this.root.add(pivot);
      this.disguise = { kind, mesh: pivot, tail };
      this.wobbleTimes = [];
    }
    this.disguise.mesh.rotation.y = propYaw - this.root.rotation.y;
    this.body.visible = false;
    if (outline && !this.outline) {
      const { radius, height } = BODY.hider;
      this.outline = new THREE.Mesh(
        new THREE.CapsuleGeometry(radius, height - radius * 2, 3, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.18, depthWrite: false }),
      );
      this.outline.position.y = height / 2;
      this.root.add(this.outline);
    } else if (!outline && this.outline) {
      this.root.remove(this.outline);
      this.outline = null;
    }
  }

  /** Wobble every 3-7 s (seeded so all clients agree on the rhythm). */
  animateFlaw(serverNow: number): void {
    if (!this.disguise) return;
    this.disguise.mesh.rotation.z = wobbleTilt(this.flaw || hashString(this.id), serverNow);
  }

  setCarrying(v: boolean): void {
    if (v && !this.cheese) {
      this.cheese = (this.kit ? this.kit.cheese() : cheeseMesh()) as THREE.Mesh;
      this.cheese.position.y = (this.kind === "seeker" ? BODY.seeker.height : BODY.hider.height) + 0.08;
      this.root.add(this.cheese);
    } else if (!v && this.cheese) {
      this.root.remove(this.cheese);
      this.cheese = null;
    }
  }

  setVisible(v: boolean): void {
    this.root.visible = v;
  }

  dispose(): void {
    this.rig?.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        (o.geometry as THREE.BufferGeometry | undefined)?.dispose?.();
      }
    });
    this.root.removeFromParent();
  }
}

/** Wobble tilt at a server time from the disguise's flaw seed (shared with the bots, src/shared/flaw.ts). */
export function wobbleTilt(seed: number, serverNow: number): number {
  return sharedWobbleTilt(seed, serverNow);
}

/**
 * The flaw tint: every material of the disguise model is cloned once with its color hue shifted.
 * Geometry and the source material settings stay those of the real prop (identity test, D7).
 */
export function applyFlawTint(model: THREE.Object3D, hueShift: number): void {
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = (o.material as THREE.MeshLambertMaterial).clone();
    m.userData.flawTint = hueShift;
    // Vertex-colored and textured materials: tint through the material color.
    const c = new THREE.Color(1, 0.86, 0.86).offsetHSL(hueShift, 0, 0);
    m.color = m.color ? m.color.clone().multiply(c) : c;
    o.material = m;
  });
}
