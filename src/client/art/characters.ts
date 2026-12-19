// Characters made in code (rich-house-art D6, living-hall-art D5; owner decisions of 2026-12-19):
// - the mouse: an upright vinyl-toy mouse with a big head and ears, a scarf and a small backpack
//   in the player's color; clips idle, run, jump, carry (cheese overhead), caught and disguise;
// - the seeker: a big ginger house cat in a striped nightcap holding a butterfly net; clips idle,
//   run, jump and catch (wind-up and sweep, timed to the net's NET.windUpMs + NET.swingMs);
// - the ghost: a translucent mouse spirit with a wispy tail instead of feet, still wearing the
//   scarf in the player's color; clips idle and run (drift).
// No crouch (owner decision of 2026-12-19: crouching is removed from the game). Low-poly, matte,
// each under 3k triangles, rigidly skinned to one SkinnedMesh per character (one draw call plus
// its blob shadow). Bots wear a small antenna (the bot marker). All face -z (the game's forward).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BODY, NET } from "../../shared/constants";

export type ClipName = "idle" | "run" | "jump" | "carry" | "caught" | "disguise" | "catch";
export type CharacterKind = "mouse" | "seeker" | "ghost";

/** Interpolated state the looping clip is chosen from. */
export interface AnimState {
  /** Horizontal speed in m/s. */
  speed: number;
  airborne: boolean;
  carrying?: boolean;
}

/** One-shot clips: played on an event, they hold their last pose until the next state change. */
export const ONE_SHOTS: readonly ClipName[] = ["caught", "disguise", "catch"];

export interface CharacterRig {
  kind: CharacterKind;
  root: THREE.Group;
  /** The seeker's net (animated by the swing pose), null for mice and ghosts. */
  net: THREE.Group | null;
  clipNames: ClipName[];
  /** The clip playing now (a one-shot while it runs). */
  current: ClipName;
  update(dt: number, state: AnimState): void;
  /** Plays a one-shot clip (caught, disguise, catch); false if the character has no such clip. */
  play(clip: ClipName): boolean;
  /** Duration of a clip in seconds (0 if missing). */
  duration(clip: ClipName): number;
  /** Ends a held one-shot (for example the disguise pose when the disguise drops). */
  settle(): void;
  triangles(): number;
  dispose(): void;
}

/** The looping clip for a state (one-shots are triggered by events, not chosen here). */
export function clipFor(s: AnimState, kind: CharacterKind = "mouse"): ClipName {
  const moving = s.speed > 0.25;
  if (kind === "ghost") return moving ? "run" : "idle";
  if (s.airborne) return "jump";
  if (kind === "mouse" && s.carrying) return "carry";
  return moving ? "run" : "idle";
}

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, name = ""): THREE.Mesh {
  const x = new THREE.Mesh(geo, m);
  x.name = name;
  return x;
}

function sphere(r: number, sx: number, sy: number, sz: number, m: THREE.Material, w = 10, h = 7): THREE.Mesh {
  const s = mesh(new THREE.SphereGeometry(r, w, h), m);
  s.scale.set(sx, sy, sz);
  return s;
}

function group(name: string, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
}

/** A capsule-like limb from the group origin down by `len` (rotate the group to swing it). */
function limb(len: number, r: number, m: THREE.Material, seg = 6): THREE.Mesh {
  const c = mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 2, seg), m);
  c.position.y = -len / 2;
  return c;
}

function whiskers(len: number, y: number, z: number, x0: number): THREE.Group {
  const g = new THREE.Group();
  const m = mat(0x3a3330);
  for (const side of [-1, 1]) {
    for (const dy of [-0.01, 0.006]) {
      const w = mesh(new THREE.BoxGeometry(len, 0.003, 0.003), m);
      w.position.set(side * (x0 + len / 2), y + dy, z);
      w.rotation.z = side * dy * 8;
      g.add(w);
    }
  }
  return g;
}

/** A tapered tail along a curve (radius from r0 to r1). */
function taperedTail(points: THREE.Vector3[], r0: number, r1: number, m: THREE.Material, seg = 10, radial = 5): THREE.Mesh {
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, 1, radial, false);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const curve = new THREE.CatmullRomCurve3(points);
  // Tube vertices are laid out ring by ring: scale each ring towards its centre.
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const c = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      const v = new THREE.Vector3().fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return mesh(geo, m);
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
  const m = mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: blobTex ? 0xffffff : 0x000000, opacity: blobTex ? 1 : 0.3 }), "blob");
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  m.renderOrder = 1;
  return m;
}

function antenna(y: number, m: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = "botMarker";
  const stick = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 4), mat(0x444444));
  stick.position.y = y + 0.045;
  const ball = mesh(new THREE.SphereGeometry(0.014, 6, 4), m);
  ball.position.y = y + 0.095;
  g.add(stick, ball);
  return g;
}

// ---- Keyframe helpers ------------------------------------------------------------------------

type Track = THREE.KeyframeTrack;
const V = (name: string, times: number[], values: number[]): Track => new THREE.VectorKeyframeTrack(name, times, values);
const Q = (name: string, times: number[], eulers: [number, number, number][]): Track =>
  new THREE.QuaternionKeyframeTrack(
    name.includes(".") ? name : `${name}.quaternion`,
    times,
    eulers.flatMap((e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2])).toArray()),
  );
/** A looping sine on one Euler axis: `n` keys over `period`. */
function swing(name: string, period: number, amp: number, axis: 0 | 1 | 2, phase = 0, base: [number, number, number] = [0, 0, 0], n = 8): Track {
  const t: number[] = [];
  const e: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    t.push((i / n) * period);
    const v: [number, number, number] = [...base];
    v[axis] += Math.sin((i / n) * Math.PI * 2 + phase) * amp;
    e.push(v);
  }
  return Q(name, t, e);
}
/** A looping bounce of a position (y offset |sin| twice per period for steps). */
function bounce(name: string, period: number, base: THREE.Vector3, amp: number, n = 8, steps = 2): Track {
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 0; i <= n; i++) {
    t.push((i / n) * period);
    v.push(base.x, base.y + Math.abs(Math.sin((i / n) * Math.PI * steps)) * amp, base.z);
  }
  return V(name, t, v);
}
const hold = (name: string, e: [number, number, number], d = 1): Track => Q(name, [0, d], [e, e]);
const holdPos = (name: string, p: THREE.Vector3, d = 1): Track => V(name, [0, d], [p.x, p.y, p.z, p.x, p.y, p.z]);

/**
 * Rigid skinning: the part hierarchy (groups and meshes) becomes one SkinnedMesh whose bones keep
 * the group names, so the clips that animate "pose", "head", "tail", ... drive the bones and a
 * character costs one draw call (plus its blob shadow and name label) instead of one per part.
 * Colors move from the part materials into vertex colors.
 */
export function rigidSkin(root: THREE.Group, keep: (o: THREE.Object3D) => boolean = () => false, material?: THREE.Material): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bones: THREE.Bone[] = [];
  const boneOf = new Map<THREE.Object3D, THREE.Bone>();
  const rootBone = new THREE.Bone();
  rootBone.name = "rigRoot";
  bones.push(rootBone);
  boneOf.set(root, rootBone);
  const parts: THREE.BufferGeometry[] = [];
  const names: string[] = [];
  const kept: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D, parentBone: THREE.Bone) => {
    for (const c of [...o.children]) {
      if (keep(c)) {
        kept.push(c);
        continue;
      }
      if (c instanceof THREE.Mesh) {
        const g = (c.geometry as THREE.BufferGeometry).index ? (c.geometry as THREE.BufferGeometry).toNonIndexed() : (c.geometry as THREE.BufferGeometry).clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        const n = g.getAttribute("position").count;
        const col = (c.material as THREE.MeshLambertMaterial).color ?? new THREE.Color(1, 1, 1);
        const colors = new Float32Array(n * 3);
        const si = new Uint16Array(n * 4);
        const sw = new Float32Array(n * 4);
        const bi = bones.indexOf(parentBone);
        for (let i = 0; i < n; i++) {
          colors.set([col.r, col.g, col.b], i * 3);
          si[i * 4] = bi;
          sw[i * 4] = 1;
        }
        for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
        g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
        g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
        parts.push(g);
        if (c.name) names.push(c.name);
        // A mesh's own children (rare) follow the same bone.
        if (c.children.length) visit(c, parentBone);
        continue;
      }
      // Groups become bones with the same name and local transform.
      const b = new THREE.Bone();
      b.name = c.name;
      b.position.copy(c.position);
      b.quaternion.copy(c.quaternion);
      b.scale.copy(c.scale);
      parentBone.add(b);
      bones.push(b);
      boneOf.set(c, b);
      visit(c, b);
    }
  };
  visit(root, rootBone);
  const geo = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  const skinned = new THREE.SkinnedMesh(geo, material ?? new THREE.MeshLambertMaterial({ vertexColors: true }));
  skinned.name = "body";
  skinned.userData.parts = names;
  skinned.frustumCulled = false;
  skinned.add(rootBone);
  skinned.bind(new THREE.Skeleton(bones));
  const out = new THREE.Group();
  out.add(skinned);
  // Kept objects (blob shadow, the net) stay separate; the net follows its bone.
  for (const k of kept) {
    const parentBone = boneOf.get(k.parent!) ?? rootBone;
    parentBone.add(k);
  }
  return out;
}

class Rig implements CharacterRig {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  current: ClipName = "idle";
  /** The looping clip the state asks for (resumed when a one-shot ends). */
  private loop: ClipName = "idle";
  private oneShotLeft = 0;
  private holding = false;
  private lastState: string = "";
  constructor(
    readonly kind: CharacterKind,
    readonly root: THREE.Group,
    readonly net: THREE.Group | null,
    clips: THREE.AnimationClip[],
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) {
      const a = this.mixer.clipAction(c);
      if (ONE_SHOTS.includes(c.name as ClipName)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      this.actions.set(c.name as ClipName, a);
    }
    this.actions.get("idle")!.play();
  }
  get clipNames(): ClipName[] {
    return [...this.actions.keys()];
  }
  duration(clip: ClipName): number {
    return this.actions.get(clip)?.getClip().duration ?? 0;
  }
  private fadeTo(want: ClipName, fade: number): void {
    if (want === this.current) return;
    const next = this.actions.get(want);
    if (!next) return;
    next.reset().play();
    this.actions.get(this.current)!.crossFadeTo(next, fade, false);
    this.current = want;
  }
  play(clip: ClipName): boolean {
    if (!this.actions.has(clip)) return false;
    const a = this.actions.get(clip)!;
    if (this.current === clip) a.reset().play();
    else this.fadeTo(clip, 0.06);
    this.oneShotLeft = a.getClip().duration;
    // Caught and disguise hold their last pose until the state changes (the avatar swaps body).
    this.holding = clip !== "catch";
    return true;
  }
  settle(): void {
    this.holding = false;
    this.oneShotLeft = 0;
    this.fadeTo(this.loop, 0.1);
  }
  update(dt: number, state: AnimState): void {
    this.loop = clipFor(state, this.kind);
    const key = `${this.loop}`;
    if (this.oneShotLeft > 0) {
      this.oneShotLeft -= dt;
      if (this.oneShotLeft <= 0 && !this.holding) this.fadeTo(this.loop, 0.12);
    } else if (this.holding) {
      // A held one-shot ends when the looping state changes (for example the mouse starts running).
      if (key !== this.lastState && this.lastState !== "") {
        this.holding = false;
        this.fadeTo(this.loop, 0.15);
      }
    } else this.fadeTo(this.loop, this.loop === "jump" ? 0.08 : 0.15);
    this.lastState = key;
    this.mixer.update(dt);
  }
  triangles(): number {
    let t = 0;
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== "blob" && !(this.net && isInside(o, this.net))) {
        const g = o.geometry as THREE.BufferGeometry;
        t += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
      }
    });
    return Math.round(t);
  }
  dispose(): void {
    this.mixer.stopAllAction();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }

  /** Draw calls this character costs (meshes). */
  drawCalls(): number {
    let n = 0;
    this.root.traverse((o) => o instanceof THREE.Mesh && n++);
    return n;
  }
}

function isInside(o: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

// ---- Mouse -------------------------------------------------------------------------------------

const FUR = 0x8b7a6b;
const FUR_LIGHT = 0xc9b8a6;
const PINK = 0xe9a0ae;
const EYE = 0x1d1714;

/** The mouse's head (shared by the ghost): big round head, ears, snout, eyes, whiskers. */
function mouseHead(fur: THREE.Material, light: THREE.Material, pink: THREE.Material, dark: THREE.Material, white: THREE.Material): THREE.Group {
  const head = group("head", 0, 0.255, -0.01);
  head.add(sphere(0.085, 1.05, 0.95, 1, fur, 12, 8));
  const muzzle = sphere(0.045, 1.1, 0.8, 1, light, 8, 6);
  muzzle.position.set(0, -0.025, -0.07);
  const nose = sphere(0.016, 1.2, 1, 1, pink, 6, 4);
  nose.position.set(0, -0.012, -0.115);
  head.add(muzzle, nose);
  for (const s of [-1, 1]) {
    const eye = sphere(0.017, 0.9, 1.25, 0.6, dark, 6, 5);
    eye.position.set(s * 0.036, 0.012, -0.072);
    const glint = sphere(0.005, 1, 1, 1, white, 4, 3);
    glint.position.set(s * 0.036 + 0.006, 0.021, -0.082);
    const blush = sphere(0.014, 1.3, 0.7, 0.4, pink, 6, 3);
    blush.position.set(s * 0.058, -0.022, -0.058);
    const ear = group(s < 0 ? "earL" : "earR", s * 0.06, 0.065, 0.01);
    const outer = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 12), fur);
    outer.rotation.x = Math.PI / 2;
    outer.position.y = 0.035;
    const inner = mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.015, 12), pink);
    inner.rotation.x = Math.PI / 2;
    inner.position.set(0, 0.035, -0.003);
    ear.add(outer, inner);
    ear.rotation.z = s * -0.4;
    head.add(eye, glint, blush, ear);
  }
  head.add(whiskers(0.06, -0.02, -0.1, 0.03));
  return head;
}

/** The mouse: upright toy mouse; scarf and backpack in the player color. */
export function makeMouse(color: number, bot = false): CharacterRig {
  const fur = mat(FUR);
  const furLight = mat(FUR_LIGHT);
  const pink = mat(PINK);
  const dark = mat(EYE);
  const white = mat(0xffffff);
  const player = mat(color);
  const playerDark = mat(new THREE.Color(color).multiplyScalar(0.72).getHex());
  const strap = mat(0x5a4636);
  const root = new THREE.Group();
  const pose = group("pose");
  root.add(pose);
  const torso = group("torso", 0, 0.05, 0);
  pose.add(torso);
  // Body: a pear with a lighter belly.
  const body = sphere(0.1, 1.0, 1.05, 0.92, fur, 12, 8);
  body.position.set(0, 0.1, 0.005);
  const belly = sphere(0.074, 1, 1.15, 0.6, furLight, 10, 6);
  belly.position.set(0, 0.09, -0.048);
  torso.add(body, belly);
  const head = mouseHead(fur, furLight, pink, dark, white);
  head.position.y -= 0.05;
  if (bot) head.add(antenna(0.12, player));
  torso.add(head);
  // Scarf: a ring round the neck and two loose ends that flutter (bone "scarfEnd").
  const scarf = mesh(new THREE.TorusGeometry(0.07, 0.027, 6, 14), player, "scarf");
  scarf.rotation.x = Math.PI / 2 - 0.12;
  scarf.position.set(0, 0.145, -0.005);
  const knot = sphere(0.026, 1, 0.8, 0.8, playerDark, 6, 4);
  knot.position.set(0.04, 0.14, -0.07);
  torso.add(scarf, knot);
  const scarfEnd = group("scarfEnd", 0.045, 0.135, -0.075);
  for (const [dx, len, rz] of [
    [0, 0.07, 0.15],
    [0.022, 0.058, -0.1],
  ] as const) {
    const e = mesh(new THREE.BoxGeometry(0.03, len, 0.012), player);
    e.position.set(dx, -len / 2, 0);
    e.rotation.z = rz;
    scarfEnd.add(e);
    const fringe = mesh(new THREE.BoxGeometry(0.03, 0.008, 0.013), playerDark);
    fringe.position.set(dx + Math.sin(rz) * len * 0.5, -len + 0.004, 0);
    scarfEnd.add(fringe);
  }
  torso.add(scarfEnd);
  // Backpack: rounded pack in the player color, darker flap and pocket, brass buckle, straps.
  const pack = group("backpack", 0, 0.11, 0.085);
  const bag = mesh(new THREE.BoxGeometry(0.11, 0.115, 0.06, 1, 1, 1), player, "backpack");
  const top = sphere(0.055, 1, 0.45, 0.55, player, 8, 4);
  top.position.y = 0.057;
  const flap = mesh(new THREE.BoxGeometry(0.114, 0.045, 0.064), playerDark);
  flap.position.set(0, 0.04, 0.001);
  const pocket = mesh(new THREE.BoxGeometry(0.07, 0.04, 0.018), playerDark);
  pocket.position.set(0, -0.025, 0.035);
  const buckle = mesh(new THREE.BoxGeometry(0.018, 0.014, 0.008), mat(0xd9b45a));
  buckle.position.set(0, 0.02, 0.034);
  pack.add(bag, top, flap, pocket, buckle);
  for (const s of [-1, 1]) {
    const st = mesh(new THREE.TorusGeometry(0.075, 0.007, 3, 8, Math.PI * 0.9), strap);
    st.rotation.set(0, Math.PI / 2, Math.PI * 0.55);
    st.position.set(s * 0.045, 0.0, -0.075);
    pack.add(st);
  }
  torso.add(pack);
  // Arms (front paws) and legs (hind feet).
  for (const s of [-1, 1]) {
    const arm = group(s < 0 ? "armL" : "armR", s * 0.085, 0.15, -0.02);
    arm.add(limb(0.08, 0.018, fur));
    const paw = sphere(0.02, 1, 0.9, 1, pink, 6, 4);
    paw.position.y = -0.08;
    arm.add(paw);
    arm.rotation.z = s * 0.35;
    torso.add(arm);
    const leg = group(s < 0 ? "legL" : "legR", s * 0.05, 0.06, 0.01);
    leg.add(limb(0.05, 0.022, fur));
    const foot = sphere(0.026, 1, 0.55, 1.6, pink, 6, 4);
    foot.position.set(0, -0.055, -0.02);
    leg.add(foot);
    pose.add(leg);
  }
  // Tail: a long tapered curl from the back.
  const tailPivot = group("tail", 0, 0.09, 0.08);
  const tail2 = group("tailTip", 0.02, 0.03, 0.16);
  tailPivot.add(taperedTail([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.06, 0.07), new THREE.Vector3(0.02, 0.0, 0.16)], 0.012, 0.008, pink, 6, 5));
  tail2.add(taperedTail([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 0.07, 0.04), new THREE.Vector3(-0.01, 0.12, 0.0)], 0.008, 0.003, pink, 6, 4));
  tailPivot.add(tail2);
  torso.add(tailPivot);
  root.add(blobShadow(BODY.hider.radius * 1.3));

  const p0 = new THREE.Vector3(0, 0, 0);
  const sL = (name: string, per: number, amp: number, ax: 0 | 1 | 2, ph = 0, base: [number, number, number] = [0, 0, 0]) => swing(name, per, amp, ax, ph, base);
  const armBaseL: [number, number, number] = [0, 0, -0.35];
  const armBaseR: [number, number, number] = [0, 0, 0.35];
  const idle = new THREE.AnimationClip("idle", 2.4, [
    bounce("pose.position", 2.4, p0, 0.004, 8, 1),
    sL("tail", 2.4, 0.3, 1),
    sL("tailTip", 1.2, 0.25, 0, 0.5),
    sL("head", 2.4, 0.06, 0, 0.4),
    sL("earL", 1.2, 0.08, 0, 0, [0, 0, -0.4]),
    sL("earR", 1.2, 0.08, 0, 0.6, [0, 0, 0.4]),
    sL("armL", 2.4, 0.06, 0, 0, armBaseL),
    sL("armR", 2.4, 0.06, 0, Math.PI, armBaseR),
    sL("scarfEnd", 2.4, 0.08, 0),
  ]);
  const runPer = 0.34;
  const run = new THREE.AnimationClip("run", runPer, [
    bounce("pose.position", runPer, p0, 0.025),
    hold("pose", [-0.22, 0, 0], runPer),
    sL("legL", runPer, 0.9, 0),
    sL("legR", runPer, 0.9, 0, Math.PI),
    sL("armL", runPer, 0.8, 0, Math.PI, armBaseL),
    sL("armR", runPer, 0.8, 0, 0, armBaseR),
    sL("tail", runPer, 0.45, 1),
    sL("tailTip", runPer, 0.3, 0, 1),
    sL("head", runPer, 0.05, 0, 0.5, [0.15, 0, 0]),
    sL("earL", runPer, 0.1, 0, 0, [0.5, 0, -0.4]),
    sL("earR", runPer, 0.1, 0, 0.4, [0.5, 0, 0.4]),
    sL("scarfEnd", runPer / 2, 0.25, 0, 0, [0.9, 0, 0]),
  ]);
  const jump = new THREE.AnimationClip("jump", 0.6, [
    Q("pose", [0, 0.3, 0.6], [[-0.15, 0, 0], [0.1, 0, 0], [-0.15, 0, 0]]),
    hold("legL", [-0.9, 0, 0], 0.6),
    hold("legR", [-0.6, 0, 0], 0.6),
    Q("armL", [0, 0.3, 0.6], [[0, 0, -2.4], [0, 0, -2.6], [0, 0, -2.4]]),
    Q("armR", [0, 0.3, 0.6], [[0, 0, 2.4], [0, 0, 2.6], [0, 0, 2.4]]),
    hold("earL", [0.35, 0, -0.55], 0.6),
    hold("earR", [0.35, 0, 0.55], 0.6),
    sL("tail", 0.6, 0.3, 0),
    hold("scarfEnd", [1.2, 0, 0], 0.6),
  ]);
  const carryPer = 0.42;
  const carry = new THREE.AnimationClip("carry", carryPer, [
    bounce("pose.position", carryPer, p0, 0.012),
    sL("legL", carryPer, 0.6, 0),
    sL("legR", carryPer, 0.6, 0, Math.PI),
    // Both paws up over the head, steadying the cheese.
    Q("armL", [0, carryPer / 2, carryPer], [[0, 0, -2.75], [0.05, 0, -2.7], [0, 0, -2.75]]),
    Q("armR", [0, carryPer / 2, carryPer], [[0, 0, 2.75], [0.05, 0, 2.7], [0, 0, 2.75]]),
    sL("head", carryPer, 0.05, 2, 0, [-0.12, 0, 0]),
    sL("tail", carryPer, 0.5, 1),
    sL("scarfEnd", carryPer, 0.15, 0, 0, [0.4, 0, 0]),
  ]);
  // Caught: a jolt, a spin and a flop onto the back, ears drooping, tail limp (0.8 s, held).
  const caught = new THREE.AnimationClip("caught", 0.8, [
    V("pose.position", [0, 0.12, 0.35, 0.8], [0, 0, 0, 0, 0.09, 0, 0, 0.05, 0, 0, 0, 0]),
    Q("pose", [0, 0.12, 0.35, 0.55, 0.8], [[0, 0, 0], [0, Math.PI * 0.5, 0], [0.4, Math.PI, 0], [0.9, Math.PI * 1.5, 0], [1.4, Math.PI * 2, 0]]),
    Q("armL", [0, 0.12, 0.8], [[0, 0, -0.35], [0, 0, -2.6], [0, 0, -1.4]]),
    Q("armR", [0, 0.12, 0.8], [[0, 0, 0.35], [0, 0, 2.6], [0, 0, 1.4]]),
    Q("earL", [0, 0.12, 0.8], [[0, 0, -0.4], [-0.4, 0, -0.2], [1.2, 0, -0.9]]),
    Q("earR", [0, 0.12, 0.8], [[0, 0, 0.4], [-0.4, 0, 0.2], [1.2, 0, 0.9]]),
    Q("tail", [0, 0.8], [[0, 0, 0], [-0.6, 0, 0]]),
    Q("head", [0, 0.8], [[0, 0, 0], [0.3, 0, 0.3]]),
  ]);
  // Disguise: a quick spin that shrinks the mouse into the prop's place (0.35 s, held).
  const disguise = new THREE.AnimationClip("disguise", 0.35, [
    Q("pose", [0, 0.12, 0.24, 0.35], [[0, 0, 0], [0, Math.PI * 0.7, 0], [0, Math.PI * 1.4, 0], [0, Math.PI * 2, 0]]),
    V("pose.scale", [0, 0.1, 0.35], [1, 1, 1, 1.12, 0.9, 1.12, 0.05, 0.05, 0.05]),
    V("pose.position", [0, 0.1, 0.35], [0, 0, 0, 0, 0.05, 0, 0, 0.02, 0]),
    hold("armL", [0, 0, -2.4], 0.35),
    hold("armR", [0, 0, 2.4], 0.35),
  ]);
  return new Rig("mouse", rigidSkin(root, (o) => o.name === "blob"), null, [idle, run, jump, carry, caught, disguise]);
}

// ---- Ghost -------------------------------------------------------------------------------------

/** The ghost: a translucent mouse spirit with a wispy tail instead of feet, scarf in the player color. */
export function makeGhost(color: number, bot = false): CharacterRig {
  const spirit = mat(0xdfe9ff);
  const spiritDeep = mat(0xb9c9f0);
  const pink = mat(0xf1c4d2);
  const dark = mat(0x3b4a6b);
  const white = mat(0xffffff);
  const player = mat(color);
  const root = new THREE.Group();
  const pose = group("pose", 0, 0.05, 0);
  root.add(pose);
  const body = sphere(0.1, 1, 1.0, 0.9, spirit, 12, 8);
  body.position.set(0, 0.12, 0);
  pose.add(body);
  // The wisp: a cone curling back and up like a flame.
  const wisp = group("wisp", 0, 0.06, 0.02);
  wisp.add(taperedTail([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, -0.04, 0.06), new THREE.Vector3(0.02, -0.03, 0.15), new THREE.Vector3(-0.01, 0.03, 0.22)], 0.08, 0.004, spiritDeep, 10, 8));
  pose.add(wisp);
  const head = mouseHead(spirit, spiritDeep, pink, dark, white);
  head.position.y += 0.0;
  if (bot) head.add(antenna(0.12, player));
  pose.add(head);
  const scarf = mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 14), player, "scarf");
  scarf.rotation.x = Math.PI / 2 - 0.12;
  scarf.position.set(0, 0.155, -0.005);
  pose.add(scarf);
  const scarfEnd = group("scarfEnd", 0.045, 0.145, 0.065);
  const end = mesh(new THREE.BoxGeometry(0.03, 0.07, 0.012), player);
  end.position.y = -0.035;
  scarfEnd.add(end);
  pose.add(scarfEnd);
  for (const s of [-1, 1]) {
    const arm = group(s < 0 ? "armL" : "armR", s * 0.085, 0.16, -0.02);
    arm.add(limb(0.07, 0.017, spirit));
    arm.rotation.z = s * 0.5;
    pose.add(arm);
  }
  const p0 = new THREE.Vector3(0, 0.05, 0);
  const idle = new THREE.AnimationClip("idle", 2.0, [
    V("pose.position", [0, 1, 2], [0, 0.05, 0, 0, 0.09, 0, 0, 0.05, 0]),
    swing("wisp", 2.0, 0.35, 1),
    swing("armL", 2.0, 0.25, 2, 0, [0, 0, -0.5]),
    swing("armR", 2.0, 0.25, 2, Math.PI, [0, 0, 0.5]),
    swing("scarfEnd", 1.0, 0.3, 0, 0, [0.6, 0, 0]),
    swing("head", 2.0, 0.08, 2),
  ]);
  const run = new THREE.AnimationClip("run", 0.8, [
    bounce("pose.position", 0.8, p0, 0.03, 8, 1),
    hold("pose", [-0.35, 0, 0], 0.8),
    swing("wisp", 0.4, 0.5, 1, 0, [0.4, 0, 0]),
    hold("armL", [0.9, 0, -0.6], 0.8),
    hold("armR", [0.9, 0, 0.6], 0.8),
    swing("scarfEnd", 0.4, 0.3, 0, 0, [1.2, 0, 0]),
  ]);
  const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, emissive: new THREE.Color(0x2a3550) });
  return new Rig("ghost", rigidSkin(root, () => false, ghostMat), null, [idle, run]);
}

// ---- Seeker ------------------------------------------------------------------------------------

/** The seeker: a big ginger house cat in a nightcap with a butterfly net; collar in the player color. */
export function makeSeeker(color: number, bot = false, net: THREE.Group | null = null): CharacterRig {
  const ginger = mat(0xd9853b);
  const cream = mat(0xf2d2a2);
  const stripe = mat(0xb5652a);
  const pink = mat(0xe39aa4);
  const dark = mat(0x1d1714);
  const green = mat(0x8fbf4a);
  const capBlue = mat(0x3f5f9e);
  const white = mat(0xf4f1ea);
  const root = new THREE.Group();
  const pose = group("pose");
  root.add(pose);
  for (const s of [-1, 1]) {
    const leg = group(s < 0 ? "legL" : "legR", s * 0.1, 0.3, 0);
    leg.add(limb(0.27, 0.065, ginger, 8));
    const paw = sphere(0.07, 1, 0.55, 1.35, cream, 8, 5);
    paw.position.set(0, -0.28, -0.035);
    leg.add(paw);
    pose.add(leg);
  }
  const torso = group("torso", 0, 0.3, 0);
  pose.add(torso);
  const body = sphere(0.2, 1, 1.25, 0.85, ginger, 12, 8);
  body.position.y = 0.19;
  const belly = sphere(0.15, 1, 1.2, 0.5, cream, 10, 6);
  belly.position.set(0, 0.16, -0.1);
  torso.add(body, belly);
  // Tabby stripes over the back (the cream belly stays plain), hugging the body's ellipsoid.
  for (const y of [0.1, 0.2, 0.3]) {
    const dy = (y - 0.19) / (0.2 * 1.25);
    const r = 0.2 * Math.sqrt(Math.max(0.1, 1 - dy * dy));
    const band = mesh(new THREE.TorusGeometry(r * 0.985 - 0.004, 0.014, 4, 14, Math.PI * 0.8), stripe);
    band.position.set(0, y, 0);
    band.rotation.set(Math.PI / 2, 0, Math.PI * 0.1);
    band.scale.set(1.0, 0.86, 1);
    torso.add(band);
  }
  const collar = mesh(new THREE.TorusGeometry(0.13, 0.025, 5, 14), mat(color), "collar");
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.38;
  const bell = sphere(0.025, 1, 1, 1, mat(0xd9b45a), 6, 4);
  bell.position.set(0, 0.35, -0.13);
  torso.add(collar, bell);
  const head = group("head", 0, 0.5, -0.02);
  head.add(sphere(0.165, 1.1, 0.95, 1, ginger, 12, 8));
  const muzzle = sphere(0.075, 1.3, 0.8, 0.8, cream, 8, 6);
  muzzle.position.set(0, -0.05, -0.13);
  const nose = sphere(0.022, 1.2, 0.8, 1, pink, 6, 4);
  nose.position.set(0, -0.025, -0.19);
  head.add(muzzle, nose, whiskers(0.14, -0.05, -0.17, 0.06));
  for (const s of [-1, 1]) {
    const eye = sphere(0.032, 1, 1.15, 0.6, green, 8, 5);
    eye.position.set(s * 0.066, 0.025, -0.135);
    const pupil = sphere(0.012, 0.6, 1.7, 0.5, dark, 5, 4);
    pupil.position.set(s * 0.066, 0.025, -0.156);
    const lid = sphere(0.034, 1, 0.5, 0.65, ginger, 8, 4);
    lid.position.set(s * 0.066, 0.05, -0.13);
    const ear = mesh(new THREE.ConeGeometry(0.06, 0.11, 4), ginger);
    ear.position.set(s * 0.1, 0.14, 0.01);
    ear.rotation.z = s * -0.35;
    const earIn = mesh(new THREE.ConeGeometry(0.035, 0.07, 4), pink);
    earIn.position.set(s * 0.1, 0.13, -0.012);
    earIn.rotation.z = s * -0.35;
    const stripeH = mesh(new THREE.BoxGeometry(0.02, 0.06, 0.02), stripe);
    stripeH.position.set(s * 0.03, 0.14, -0.08);
    stripeH.rotation.z = s * 0.4;
    head.add(eye, pupil, lid, ear, earIn, stripeH);
  }
  // Nightcap: striped cone with a brim and a pompom; the tip flops on its own bone ("cap").
  const capBase = group("capBase", -0.02, 0.1, 0.02);
  capBase.rotation.z = 0.35;
  const cone = mesh(new THREE.CylinderGeometry(0.075, 0.15, 0.2, 10), capBlue, "nightcap");
  cone.position.y = 0.1;
  const brim = mesh(new THREE.TorusGeometry(0.15, 0.032, 5, 14), white);
  brim.rotation.x = Math.PI / 2;
  const band = mesh(new THREE.CylinderGeometry(0.105, 0.122, 0.05, 10, 1, true), white);
  band.position.y = 0.11;
  capBase.add(cone, brim, band);
  const capTip = group("cap", 0, 0.2, 0);
  const tipCone = mesh(new THREE.ConeGeometry(0.075, 0.2, 10), capBlue);
  tipCone.position.y = 0.1;
  const tipBand = mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.04, 8, 1, true), white);
  tipBand.position.y = 0.06;
  const pom = sphere(0.045, 1, 1, 1, white, 8, 6);
  pom.position.y = 0.2;
  capTip.add(tipCone, tipBand, pom);
  capTip.rotation.z = 0.6;
  capBase.add(capTip);
  head.add(capBase);
  if (bot) head.add(antenna(0.3, mat(color)));
  torso.add(head);
  const tailPivot = group("tail", 0, 0.03, 0.17);
  tailPivot.add(taperedTail([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.05, 0.15), new THREE.Vector3(0.08, 0.25, 0.22), new THREE.Vector3(0.05, 0.42, 0.16)], 0.04, 0.03, ginger, 10, 6));
  const tip = sphere(0.032, 1, 1, 1, cream, 6, 4);
  tip.position.set(0.05, 0.42, 0.16);
  tailPivot.add(tip);
  torso.add(tailPivot);
  // Arms: the right paw holds the net (the net hangs off the armR bone and keeps its own swing pose).
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = group(s < 0 ? "armL" : "armR", s * 0.2, 0.33, -0.03);
    arm.add(limb(0.26, 0.045, ginger, 7));
    const paw = sphere(0.05, 1, 0.9, 1, cream, 6, 4);
    paw.position.y = -0.26;
    arm.add(paw);
    arm.rotation.set(s > 0 ? -0.9 : -0.2, 0, s * 0.3);
    torso.add(arm);
    arms.push(arm);
  }
  if (net) {
    // The net origin sits at the chest (NET.chestFraction) in front of the right shoulder, as in
    // the server's reach geometry; it is parented to the torso so body clips carry it.
    net.position.set(0.25, BODY.seeker.height * NET.chestFraction - 0.3, -0.18);
    torso.add(net);
  }
  root.add(blobShadow(BODY.seeker.radius * 1.4));
  const t0 = new THREE.Vector3(0, 0.3, 0);
  const idle = new THREE.AnimationClip("idle", 2.4, [
    bounce("torso.position", 2.4, t0, 0.008, 8, 1),
    swing("tail", 2.4, 0.3, 1),
    swing("head", 2.4, 0.05, 1),
    swing("cap", 1.2, 0.12, 2, 0, [0, 0, 0.6]),
    swing("armL", 2.4, 0.05, 0, 0, [-0.2, 0, -0.3]),
    hold("armR", [-0.9, 0, 0.3], 2.4),
  ]);
  const per = 0.5;
  const run = new THREE.AnimationClip("run", per, [
    bounce("torso.position", per, t0, 0.03),
    hold("pose", [-0.1, 0, 0], per),
    swing("legL", per, 0.6, 0),
    swing("legR", per, 0.6, 0, Math.PI),
    swing("armL", per, 0.5, 0, Math.PI, [-0.2, 0, -0.3]),
    swing("armR", per, 0.2, 0, 0, [-0.9, 0, 0.3]),
    swing("tail", per, 0.4, 1),
    swing("cap", per / 2, 0.25, 2, 0, [0.2, 0, 0.6]),
  ]);
  const jump = new THREE.AnimationClip("jump", 0.6, [
    hold("legL", [-0.6, 0, 0], 0.6),
    hold("legR", [0.3, 0, 0], 0.6),
    hold("armL", [-1.6, 0, -0.6], 0.6),
    hold("armR", [-1.2, 0, 0.4], 0.6),
    Q("cap", [0, 0.3, 0.6], [[-0.5, 0, 0.3], [-0.8, 0, 0.2], [-0.5, 0, 0.3]]),
    swing("tail", 0.6, 0.2, 0, 0, [0.4, 0, 0]),
  ]);
  // Catch: wind-up (twist right, net back) then the sweep to the left, then a short follow-through.
  const w = NET.windUpMs / 1000;
  const s = NET.swingMs / 1000;
  const catchClip = new THREE.AnimationClip("catch", w + s + 0.2, [
    Q("torso", [0, w, w + s, w + s + 0.2], [[0, 0, 0], [0.05, -0.5, 0], [-0.1, 0.55, 0], [0, 0.2, 0]]),
    Q("armR", [0, w, w + s, w + s + 0.2], [[-0.9, 0, 0.3], [-1.6, 0, 0.9], [-1.3, 0, -0.2], [-1.0, 0, 0.2]]),
    Q("armL", [0, w, w + s], [[-0.2, 0, -0.3], [-0.6, 0, -0.8], [-0.3, 0, -0.2]]),
    Q("legL", [0, w, w + s], [[0, 0, 0], [0.25, 0, 0], [-0.2, 0, 0]]),
    Q("legR", [0, w, w + s], [[0, 0, 0], [-0.2, 0, 0], [0.25, 0, 0]]),
    Q("cap", [0, w, w + s, w + s + 0.2], [[0, 0, 0.6], [0, 0, 1.1], [0, 0, 0.1], [0, 0, 0.6]]),
    Q("tail", [0, w, w + s], [[0, 0, 0], [0, 0.6, 0], [0, -0.6, 0]]),
  ]);
  void arms;
  return new Rig("seeker", rigidSkin(root, (o) => o.name === "blob" || o === net), net, [idle, run, jump, catchClip]);
}

/** The butterfly net lives with the game code (first person uses it too). */
export { makeNet } from "../game/net";
