// Prime Time cast. World travel is read-only. Pose offsets are in units of body height.
import * as THREE from "three";
import { BODY } from "../../shared/constants";
import { attack, MISS_HOLD_MS, netGeometry, netSwingPose, RECOVERY_MS, SWEEP_END } from "../game/net";
import { generate, side, type Lod } from "./cast";
import { solve, Stride, v, wave, type Bones } from "./stride";
export { makeNet } from "../game/net";

export type CharacterKind = "mouse" | "seeker" | "ghost";
const timings = {
  idle: 90,
  walk: 24,
  run: 14,
  jump: 4,
  air: 8,
  land: 8,
  carry: 12,
  disguise: 10.5,
  reveal: 8,
  caught: 24,
  catch: (SWEEP_END + MISS_HOLD_MS + RECOVERY_MS) * 0.03,
  success: 16,
  emote: 36,
  fidget: 60,
  float: 60,
  drift: 24,
  prank: 18,
  arrival: 24,
};
export type ClipName = keyof typeof timings;
const mouseTimings: Partial<Record<ClipName, number>> = { idle: 72, run: 10, walk: 18, jump: 3, land: 6, emote: 30, fidget: 22 };
const lists: Record<CharacterKind, ClipName[]> = {
  mouse: ["idle", "walk", "run", "jump", "air", "land", "carry", "disguise", "reveal", "caught", "emote", "fidget"],
  seeker: ["idle", "walk", "run", "jump", "air", "land", "catch", "success", "emote", "fidget"],
  ghost: ["idle", "run", "float", "drift", "arrival", "prank"],
};
export interface AnimState {
  speed: number;
  airborne: boolean;
  carrying?: boolean;
  vertical?: number;
  world?: boolean;
  distance?: number;
  swingMs?: number;
}
export function clipFor(s: AnimState, kind: CharacterKind = "mouse"): ClipName {
  if (kind === "ghost") return Math.hypot(s.speed, s.vertical ?? 0) > 0.18 ? "run" : "idle";
  if (s.airborne) return "jump";
  if (s.carrying && kind === "mouse") return "carry";
  return s.speed < 0.18 ? "idle" : s.speed < (kind === "mouse" ? 1.05 : 1.6) ? "walk" : "run";
}
/** A soft round shadow under a character (Low and Medium have no character shadows). */
let blobTex: THREE.Texture | null = null;
export function blobShadow(radius: number): THREE.Mesh {
  if (!blobTex && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: blobTex ? 0xffffff : 0x000000, opacity: blobTex ? 1 : 0.3 }),
  );
  m.name = "blob";
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  m.renderOrder = 1;
  return m;
}
const { lerp, smoothstep: ease } = THREE.MathUtils;
const envelope = (f: number, inEnd: number, outStart: number, end: number) => ease(f, 0, inEnd) * (1 - ease(f, outStart, end));

/** Public surface shared by the production and PR #12 rollback rigs. */
export interface CharacterRig {
  readonly root: THREE.Group;
  readonly kind: CharacterKind;
  readonly net: THREE.Group | null;
  readonly clipNames: ClipName[];
  current: ClipName;
  update(dt: number, state: AnimState): void;
  play(clip: ClipName): boolean;
  duration(clip: ClipName): number;
  settle(): void;
  triangles(): number;
  drawCalls(): number;
  dispose(): void;
}

class PrimeTimeRig implements CharacterRig {
  readonly root = new THREE.Group();
  readonly clipNames: ClipName[];
  current: ClipName = "idle";
  private readonly body: THREE.SkinnedMesh;
  private readonly b: Bones;
  private readonly stride: Stride;
  private readonly height: number;
  private readonly skins = new Map<Lod, THREE.BufferGeometry>();
  private readonly nets: THREE.BufferGeometry[] = [];
  private lod: Lod = 0;
  private time = 0;
  private secondaryDt = 0;
  private airborneTime = 0;
  private action: ClipName | null = null;
  private frame = 0;
  private carry = 0;
  private packOffset = 0;
  private initialScale = 1;
  private initialTurn = 0;
  private idleTime = 0;
  private success = false;
  private readonly seed: number;
  constructor(
    readonly kind: CharacterKind,
    private color: number,
    private bot: boolean,
    readonly net: THREE.Group | null,
  ) {
    this.clipNames = [...lists[kind]];
    this.seed = color % 3;
    const ghost = kind === "ghost",
      cat = kind === "seeker";
    this.height = cat ? BODY.seeker.height : BODY.hider.height;
    this.stride = new Stride(cat, this.height);
    const { geometry, pose, bones } = generate(kind, color, bot, 0);
    this.skins.set(0, geometry);
    this.b = Object.fromEntries(bones.map((b) => [b.name, b]));
    this.body = new THREE.SkinnedMesh(
      geometry,
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        transparent: ghost,
        opacity: ghost ? 0.66 : 1,
        depthWrite: !ghost,
        emissive: ghost ? 0x293459 : 0,
      }),
    );
    this.body.add(pose);
    this.body.bind(new THREE.Skeleton(bones));
    this.body.name = "body";
    this.body.userData.parts = bones.map((b) => b.name);
    this.body.frustumCulled = false;
    this.body.scale.setScalar(this.height);
    this.root.add(this.body);
    if (!ghost) this.root.add(blobShadow(cat ? 0.355 : 0.156));
    if (net) {
      this.root.add(net);
      this.nets.push((net.getObjectByName("netMesh") as THREE.Mesh).geometry);
    }
    this.update(0, { speed: 0, airborne: false });
  }
  private tier(distance: number) {
    const next: Lod = distance > (this.lod === 2 ? 14.5 : 15.5) ? 2 : distance > (this.lod ? 7.5 : 8.5) ? 1 : 0;
    if (next === this.lod) return;
    if (!this.skins.has(next)) this.skins.set(next, generate(this.kind, this.color, this.bot, next).geometry);
    this.body.geometry = this.skins.get(next)!;
    if (this.net) {
      if (!this.nets[1]) this.nets.push(netGeometry(true));
      (this.net.getObjectByName("netMesh") as THREE.Mesh).geometry = this.nets[next === 2 ? 1 : 0]!;
    }
    this.lod = next;
  }
  duration(clip: ClipName) {
    if (!this.clipNames.includes(clip)) return 0;

    return (this.kind === "mouse" ? (mouseTimings[clip] ?? timings[clip]) : timings[clip]) / 30;
  }
  play(clip: ClipName) {
    if (!this.clipNames.includes(clip)) return false;
    if (clip === "catch") this.success = false;
    if (clip === "success") {
      this.success = true;
      if (this.action === "catch") return true;
    }
    if (clip === "reveal") {
      this.initialScale = this.action === "disguise" ? this.b.pose!.scale.x : 0.05;
      this.initialTurn = this.action === "disguise" ? this.b.pose!.rotation.y : 0;
    }
    this.action = this.current = clip;
    this.frame = 0;
    return true;
  }
  settle() {
    this.action = null;
    this.frame = 0;
  }
  update(dt: number, state: AnimState) {
    const b = this.b,
      cat = this.kind === "seeker",
      ghost = this.kind === "ghost",
      stride = this.stride;
    this.time += dt;
    this.tier(state.distance ?? 0);
    if (state.world) this.body.updateWorldMatrix(true, false);
    const world = state.world ? this.body.matrixWorld : undefined;
    const vertical = THREE.MathUtils.clamp(state.vertical ?? 0, -6, 6);
    // Explicit playback for the clip viewer. Live locomotion is selected by travel.
    const preview = this.action;
    if (preview === "run" || preview === "drift" || preview === "walk" || preview === "float" || preview === "idle") {
      state = { ...state, speed: preview === "walk" ? (cat ? 0.9 : 0.6) : preview === "run" || preview === "drift" ? 3 : 0 };
    }
    if (preview === "jump" || preview === "air") state = { ...state, airborne: true };
    if (preview === "carry") state = { ...state, carrying: true };
    if (preview === "land" && this.frame === 0) stride.airborne = true;
    this.airborneTime = state.airborne ? this.airborneTime + dt : 0;
    stride.advance(dt, state.speed, state.airborne, !!state.carrying, world);
    this.carry = THREE.MathUtils.clamp(this.carry + (state.carrying ? 5 : -6) * dt, 0, 1);
    const base = clipFor(state, this.kind);
    this.idleTime = base === "idle" ? this.idleTime + dt : 0;
    if (!this.action && !ghost && this.idleTime > this.duration("idle") * (2 + this.seed)) {
      this.play("fidget");
      this.idleTime = 0;
    }
    if (this.action === "fidget" && base !== "idle") this.settle();
    this.frame += dt * 30;
    if (this.action === "catch") {
      if (state.swingMs !== undefined) this.frame = Math.max(0, state.swingMs * 0.03);
      if (this.success && this.frame >= SWEEP_END * 0.03) {
        this.action = "success";
        this.frame -= SWEEP_END * 0.03;
      }
    }
    if (this.action && this.frame >= this.duration(this.action) * 30 && this.action !== "caught" && this.action !== "disguise") this.settle();
    const a = this.action,
      f = this.frame;
    this.current = a ?? (ghost ? (base === "run" ? "drift" : "float") : stride.landing > 0 ? "land" : this.airborneTime > this.duration("jump") ? "air" : base);
    const ms = a === "catch" ? f / 0.03 : a === "success" ? SWEEP_END + f / 0.03 : -1;
    const motion = attack(ms, this.success);
    const { coil, reach, lift } = motion;
    const gait = stride.blend,
      run = stride.run * gait,
      t = stride.phase;
    const pump = wave(t + 0.25) * gait;
    const clock = this.time / (cat ? 3 : ghost ? 2 : 2.4),
      breath = wave(clock) * (1 - gait);
    const look = a === "fidget" ? (cat ? envelope(f, 5, 22, 29) - 0.56 * envelope(f - 22, 7, 26, 36) : envelope(f, 6, 14, 22)) : 0;
    const blink =
      1 -
      0.96 * Math.max(a === "arrival" ? envelope(f, 10, 14, 17) : 0, envelope((clock % 1) * 60 - 41, 1.8, 2, 4), a === "fidget" ? envelope(f - 2, 2, 2, 4) : 0);
    const emote = a === "emote" ? envelope(f, 8, cat ? 25 : 20, cat ? 36 : 30) : 0;
    const prank = a === "prank" ? envelope(f, 3, 5, 18) : 0;
    const caught = a === "caught" ? ease(f, 6, 17) : 0;
    const entry = a === "disguise" ? ease(f, 0, 10.5) : 0;
    const exit = a === "reveal" ? 1 - ease(f, 0, 5) : 0;
    const pose = b.pose!;
    pose.scale.setScalar(1 - 0.95 * entry - (1 - this.initialScale) * exit + (a === "reveal" ? 0.1 * envelope(f, 4, 5, 8) : 0));
    const spin = entry + (a === "caught" ? ease(f, 0, 13) : 0);
    pose.rotation.set(caught * 1.5, Math.PI * 2 * spin + this.initialTurn * exit, 0, "YXZ");
    pose.position.y = a === "caught" ? 0.15 * envelope(f, 3, 4, 12) + 0.27 * caught : 0;
    const hip = b.pelvis!,
      chest = b.torso!,
      head = b.head!;
    const bob = gait * (0.02 - (0.026 + 0.031 * stride.run) * wave(2 * t + 0.06));
    const land = Math.sin(Math.PI * stride.landing);
    hip.position.set(0.085 * coil - 0.095 * reach + 0.02 * pump, 0.33 + bob - 0.079 * coil - 0.046 * reach - 0.071 * land, 0.046 * coil - 0.094 * reach);
    if (ghost) {
      hip.position.y = 0.36 + 0.065 * (1 - wave(clock + 0.25)) + 0.055 * prank - (a === "arrival" ? 0.15 * (1 - ease(f, 0, 18)) : 0);
      hip.position.x = 0.036 * wave(clock);
    }
    const drift = ghost ? ease(Math.hypot(stride.speed, vertical), 0, 4) : 0;
    const lean = ghost ? -0.07 - 0.31 * drift : -0.075 - 0.345 * run + 0.16 * this.carry;
    chest.rotation.set(
      lean + 0.13 * coil - 0.31 * reach + 0.032 * breath + 0.2 * prank,
      0.16 * pump - 0.69 * coil + 0.81 * reach,
      0.08 * pump - 0.11 * coil + 0.14 * reach - 0.09 * emote + 0.13 * drift * wave(this.time / 0.8),
    );
    chest.scale.y = 1 + 0.025 * breath - 0.05 * land;
    head.rotation.set(
      -lean * 0.76 + 0.23 * reach - 0.12 * coil + 0.23 * lift,
      0.55 * look - 0.14 * pump + 0.55 * coil - 0.65 * reach,
      -0.19 * look - 0.11 * reach - 0.21 * emote + 0.15 * prank,
    );
    // Keep the pose, grip and stance at display rate at all distances.
    this.secondaryDt += dt;
    if (this.lod !== 2 || this.secondaryDt >= 1 / 15) {
      if (cat) {
        b.cap!.rotation.z = -1.05 - 0.35 * run * wave(2 * t - 0.2) - 0.14 * breath - 0.64 * coil + 0.58 * reach;
        b.pom!.position.x = 0.024 * run * wave(2 * t - 0.32) + 0.03 * land;
      } else {
        b.scarfEnd!.rotation.set(-0.28 - 1.08 * run + 0.19 * wave(clock * 2), 0, 0.41);
        b.scarfShort!.rotation.set(-0.1 - 0.85 * run + 0.2 * wave(clock * 2 - 0.18), 0, 0.75);
        for (const s of [-1, 1]) b["fringe" + side(s)]!.rotation.x = 0.29 * wave(clock * 2 + s * 0.1) + 0.26 * run * wave(2 * t - 0.17);
        if (!ghost) {
          this.packOffset = lerp(this.packOffset, THREE.MathUtils.clamp(-bob + 0.035 * land, -0.025, 0.025), 1 - Math.exp(-this.secondaryDt * 20));
          b.backpack!.position.y = 0.19 + this.packOffset;
          b.flap!.rotation.x = -0.19 - 0.26 * gait * wave(2 * t - 0.17) - 0.28 * land;
        }
      }
      for (let i = 0; i < (ghost ? 3 : 6); i++) {
        const l = b[i === 0 ? (ghost ? "wisp" : "tail") : "link" + (i - 1)]!;
        l.rotation.x = ghost
          ? [0.55, -0.58, -0.86][i]! + 0.23 * wave(clock - i * 0.13) + vertical * 0.04 + 0.21 * drift * wave(this.time / 0.8 - i * 0.11)
          : [0.19, -0.18, -0.31, -0.44, -0.48, -0.64][i]! * (1 - 0.64 * run) + 0.12 * lerp(wave(clock - i * 0.09), wave(t - i * 0.09), gait);
        // Fold the tail clear of the support plane as the mouse falls onto its pack.
        if (i === 0 && !ghost) l.rotation.x -= caught * 1.65;
        l.rotation.y = (ghost ? -0.35 : -0.15) + 0.132 * lerp(wave(clock - i * 0.08), wave(t - i * 0.08), gait) + 0.161 * coil - 0.14 * reach + 0.18 * prank;
      }
      this.secondaryDt = 0;
    }
    if (!ghost) stride.feet(b, hip.position, world, vertical);
    const load = b.load!;
    load.position.set(0, hip.position.y + 0.837, -0.066);
    for (const s of [-1, 1]) {
      const id = side(s);
      b["eye" + id]!.scale.y = blink * ((cat ? 0.78 : 1) + 0.18 * look - 0.17 * run + 0.21 * coil - 0.34 * prank);
      const brow = b["brow" + id]!;
      brow.rotation.z = s * ((cat ? 0.21 : 0.07) + 0.21 * run + 0.22 * reach - 0.35 * look - 0.4 * emote);
      brow.position.y = (cat ? 0.045 : 0.077) + 0.02 * look * s - 0.011 * run + 0.014 * coil;
      b["ear" + id]!.rotation.set(
        0.6 * run + 0.6 * coil + 0.36 * look * s + 0.15 * wave(clock * 2 + s * 0.14) + 0.82 * caught + 0.62 * this.carry,
        0,
        -s * (0.12 * land + 0.4 * prank + 0.31 * this.carry),
      );
      const shoulder = v(s * 0.14, 0.238, 0)
        .multiply(chest.scale)
        .applyQuaternion(chest.quaternion)
        .add(hip.position);
      const paw = shoulder
        .clone()
        .add(v(s * (0.116 + 0.132 * reach), -0.17 + 0.11 * run + 0.17 * reach, s * 0.246 * pump - 0.145 + 0.44 * reach - 0.14 * coil));
      if (cat && s > 0) {
        paw.set(
          0.294 + 0.13 * coil - 0.414 * reach,
          0.577 + 0.12 * coil - 0.014 * reach + bob + 0.014 * breath + 0.091 * lift,
          -0.252 + 0.29 * coil - 0.245 * reach - 0.07 * run,
        );
        if (this.net) {
          motion.angles[0] += (0.06 * breath + 0.042 * run * wave(2 * t)) * (ms < 0 ? 1 : 0);
          this.net.position.copy(paw).add(v(0, 0, 0.105).applyEuler(new THREE.Euler(...motion.angles, "YXZ")));
          netSwingPose(this.net, ms, this.time * 1000, motion);
        }
      } else {
        if (ghost) paw.set(s * (0.295 - 0.19 * prank), 0.47 + 0.086 * wave(clock + s * 0.12) + 0.22 * prank, -0.12 - 0.239 * prank);
        else {
          paw.lerp(v(s * 0.315, 0.763, -0.129), Math.max(stride.jump, entry, caught));
          if (s < 0) paw.lerp(v(-0.232, 0.855, -0.161), emote);
          if (!cat) paw.lerp(load.position.clone().add(v(s * 0.184, -0.038, 0)), ease(this.carry, 0, 1));
        }
      }
      solve(b, s, false, shoulder, paw, v(s * 0.72, -1, 0.83), 0.188);
    }
  }
  triangles() {
    return this.body.geometry.getAttribute("position").count / 3;
  }
  drawCalls() {
    let n = 0;
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) n++;
    });
    return n;
  }
  dispose() {
    for (const g of [...this.skins.values(), ...this.nets]) g.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
      if (o instanceof THREE.Mesh) {
        if (o.name === "blob" || o.name === "netTrail") o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.root.removeFromParent();
  }
}
export const makeMouse = (color: number, bot = false) => new PrimeTimeRig("mouse", color, bot, null);
export const makeGhost = (color: number, bot = false) => new PrimeTimeRig("ghost", color, bot, null);
export const makeSeeker = (color: number, bot = false, net: THREE.Group | null = null) => new PrimeTimeRig("seeker", color, bot, net);
