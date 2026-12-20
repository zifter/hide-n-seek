// Player avatars: gray-box mouse (hiders), a taller figure with a net (seeker), a translucent
// ghost, and disguises with the flaw (hider-disguise): a wobble at random 3-7 s intervals seeded
// by the player id, a mouse tail tip peeking out, and a slight hue shift.
import * as THREE from "three";
import { BODY, DISGUISE, MOVE, NET, PALETTE, PROP_SIZE, type PropKind } from "../../shared/constants";
import { wobbleTilt as sharedWobbleTilt } from "../../shared/flaw";
import { hashString, mulberry32 } from "../../shared/rng";
import type { CharacterRig } from "../art/characters";
import type { AvatarKit } from "../art/dress";
import { makeNet, netSwingPose } from "./net";
import { cheeseMesh, propMesh } from "./scene";

export type AvatarKind = "mouse" | "seeker" | "ghost";

/** Length of the disguise poof in seconds (the mouse's "disguise" clip). */
const POOF_S = 0.35;
/** A disguise counts as observed when the mouse was seen undisguised at most this long before. */
const OBSERVED_MS = 250;
/** Vertical speed above which a character plays its jump clip. */
const AIRBORNE_VY = 0.6;

/** The name tag over a player (interface v3): a small ink plate, the player's colour as a dot, the
 * name in the interface typeface (system fallback until it has loaded). */
function labelSprite(text: string, color: number): THREE.Sprite {
  if (typeof document === "undefined") return new THREE.Sprite();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  const H = 48;
  const font = '500 28px Geologica, system-ui, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 52;
  canvas.width = w;
  canvas.height = H;
  ctx.font = font;
  ctx.fillStyle = "rgba(23,19,15,0.66)";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, H, 8);
  ctx.fill();
  ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  ctx.beginPath();
  ctx.roundRect(14, H / 2 - 7, 14, 14, 7);
  ctx.fill();
  ctx.fillStyle = "#f3eadb";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 36, H / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const s = new THREE.Sprite(mat);
  s.scale.set((w / H) * 0.14, 0.14, 1);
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

/** The butterfly net (src/client/game/net.ts): first person, the fallback and the cat rig share it. */
export function netModel(): THREE.Group {
  return makeNet();
}

export { netSwingPose };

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
  private lastSwing: number | null = null;
  /** Seconds left of the disguise poof (the mouse spins into the prop). */
  private poof = 0;
  /** When this client last saw the mouse undisguised (ms, `clock`). */
  private plainSeenAt = -Infinity;
  /** Page clock (tests replace it). */
  clock: () => number = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  /** Vertical speed estimate for the airborne clip (m/s), from the interpolated height. */
  private vy = 0;
  private airborne = false;
  private levelTime = 0;
  private lastY: number | null = null;
  /** The caught mouse's body playing its last clip while the ghost appears. */
  private leaving: { rig: CharacterRig; body: THREE.Object3D; left: number } | null = null;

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
    this.rig = null;
    if (this.kit) {
      this.rig = kind === "seeker" ? this.kit.seeker(color, this.bot, null) : kind === "ghost" ? this.kit.ghost(color, this.bot) : this.kit.mouse(color, this.bot);
      this.net = this.rig.net;
      if (kind === "ghost") this.rig.play("arrival");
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
    this.dropLeaving();
    this.setCarrying(false);
    this.last = null;
    this.lastY = null;
    this.speed = 0;
    this.vy = 0;
    this.airborne = false;
    this.levelTime = 0;
    this.lastSwing = this.swingStartAt = null;
    // A caught mouse plays its "caught" clip while its ghost appears (rich-house-art D6), but only
    // for an observer who could see the mouse (its avatar was shown). The body moves out of the
    // avatar into the scene, so hiding the ghost from this observer does not hide the clip; a
    // disguised mouse is revealed for it (the prop drops), since the catch exposes it.
    const canSee = this.root.visible && !!this.root.parent;
    if (kind === "ghost" && this.kind === "mouse" && canSee && this.rig?.play("caught")) {
      const holder = new THREE.Group();
      this.root.updateMatrixWorld(true);
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(this.root.matrixWorld);
      holder.add(this.body);
      this.body.visible = true;
      this.root.parent!.add(holder);
      this.leaving = { rig: this.rig, body: holder, left: this.rig.duration("caught") + 0.25 };
      if (this.disguise) {
        this.root.remove(this.disguise.mesh);
        this.disguise = null;
        this.poof = 0;
      }
    } else {
      this.rig?.dispose();
      this.root.remove(this.body);
    }
    this.rig = null;
    this.kind = kind;
    this.plainSeenAt = -Infinity;
    // A rebuild ends any disguise poof: the new body starts hidden and the prop at full size.
    if (this.poof > 0) {
      this.poof = 0;
      this.disguise?.mesh.scale.setScalar(1);
    }
    this.body = this.makeBody(kind, PALETTE[this.colorIndex] ?? 0xffffff);
    // A rebuilt body under an existing disguise stays hidden (no one-frame reveal).
    this.body.visible = !this.disguise;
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

  setPose(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  startSwing(startAt: number) {
    this.lastSwing = this.swingStartAt = startAt;
    this.rig?.play("catch");
  }

  /** Apply displayed travel every frame, even when secondary animation is sampled at a lower rate. */
  animate(dt: number, distance = 0, now?: number, localAirborne?: boolean): void {
    if (!this.rig || dt <= 0) return;
    const p = this.root.position;
    if (this.last) {
      const v = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt;
      this.speed = Math.min(v, 6);
    }
    this.last = { x: p.x, z: p.z };
    const vertical = this.lastY === null ? 0 : (p.y - this.lastY) / dt;
    this.vy = this.vy * 0.5 + vertical * 0.5;
    this.lastY = p.y;
    // A slow or flat interpolated segment can straddle the apex. Enter on clear
    // motion, then require a level segment after descent or a full upload interval
    // at rest (e.g. stepping up onto a ledge). Local physics already knows contact.
    this.levelTime = Math.abs(vertical) < 0.01 ? this.levelTime + dt : 0;
    if (localAirborne !== undefined) this.airborne = localAirborne;
    else if (this.levelTime === 0) this.airborne ||= Math.abs(this.vy) > AIRBORNE_VY;
    else if (this.vy < -AIRBORNE_VY || this.levelTime > MOVE.uploadIntervalMs / 1000) this.airborne = false;
    if (this.swingStartAt !== this.lastSwing) {
      if (this.swingStartAt !== null) this.startSwing(this.swingStartAt);
      else this.lastSwing = null;
    }
    if (this.poof > 0) {
      this.poof = Math.max(0, this.poof - dt);
      if (this.disguise) this.disguise.mesh.scale.setScalar(Math.min(1, 1 - this.poof / POOF_S + 0.05));
      this.body.visible = this.poof > 0 || !this.disguise;
    }
    this.rig.update(dt, {
      speed: this.speed,
      airborne: this.airborne,
      carrying: !!this.cheese,
      vertical: this.vy,
      world: true,
      distance,
      swingMs: this.swingStartAt !== null && now !== undefined ? Math.max(0, now - this.swingStartAt) : undefined,
    });
    if (this.cheese) {
      const socket = this.rig.root.getObjectByName("load");
      if (socket) this.root.worldToLocal(socket.getWorldPosition(this.cheese.position));
    }
    if (this.leaving) {
      this.leaving.rig.update(dt, { speed: 0, airborne: false });
      this.leaving.left -= dt;
      if (this.leaving.left <= 0) this.dropLeaving();
    }
  }

  private dropLeaving(): void {
    if (!this.leaving) return;
    this.leaving.body.removeFromParent();
    this.leaving.rig.dispose();
    this.leaving = null;
  }

  /**
   * Disguise rendering; `outline` adds the faint mouse outline and name (hiders and ghosts).
   * `snapAt` is the server time of the snapshot this state comes from (remote avatars): the
   * game replays the last snapshot every frame, so the disguise gate counts distinct snapshots,
   * not render frames. Without it (the local avatar, live state) the page clock is used.
   */
  setDisguise(kind: PropKind | null, propYaw: number, outline: boolean, variant = "a", snapAt?: number): void {
    const t = snapAt ?? this.clock();
    if (!kind) {
      if (this.disguise) {
        this.root.remove(this.disguise.mesh);
        this.disguise = null;
        this.poof = 0;
        if (!this.rig?.play("reveal")) this.rig?.settle();
      }
      if (this.outline) {
        this.root.remove(this.outline);
        this.outline = null;
      }
      this.body.visible = true;
      // This client saw the mouse undisguised in this snapshot (or now): a disguise in a snapshot
      // that follows within OBSERVED_MS is a transition it observed (and may animate).
      this.plainSeenAt = t;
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
      // Animate only a transition this client observed: the mouse was seen undisguised in the
      // previous update. A disguise that already exists when the avatar first appears (the
      // seeker's first snapshot in the seeking phase, a rebuilt avatar) is shown silently, so the
      // mouse is never revealed by the animation.
      const observed = !this.disguise && t - this.plainSeenAt <= OBSERVED_MS;
      this.disguise = { kind, mesh: pivot, tail };
      this.wobbleTimes = [];
      // Taking a disguise: the mouse spins and shrinks while the prop grows in its place.
      if (observed && this.rig?.play("disguise")) {
        this.poof = POOF_S;
        pivot.scale.setScalar(0.05);
      }
    }
    this.disguise.mesh.rotation.y = propYaw - this.root.rotation.y;
    this.body.visible = this.poof > 0;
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
    this.dropLeaving();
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
