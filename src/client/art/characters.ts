// Characters made in code (rich-house-art D6; owner decisions of 2026-12-19): the mouse in the
// player's color on a scarf and a small backpack, and the seeker, a big ginger cat in a nightcap
// with a butterfly net. Low-poly, matte, each under 3k triangles, with keyframed clips (idle,
// run, crouch, crouch walk for the mouse; idle, walk, crouch for the cat) played by an
// AnimationMixer. Bots wear a small antenna (the bot marker). Both face -z (the game's forward).
import * as THREE from "three";
import { BODY, Posture } from "../../shared/constants";

export type ClipName = "idle" | "run" | "crouch" | "crouchWalk" | "walk";

export interface CharacterRig {
  root: THREE.Group;
  /** The seeker's net (animated by the swing pose), null for mice. */
  net: THREE.Group | null;
  clipNames: ClipName[];
  current: ClipName;
  update(dt: number, speed: number, posture: Posture): void;
  triangles(): number;
  dispose(): void;
}

/** Clip from the interpolated state. */
export function clipFor(speed: number, posture: Posture, seeker = false): ClipName {
  const moving = speed > 0.25;
  if (posture === Posture.crouching) return moving ? (seeker ? "walk" : "crouchWalk") : "crouch";
  if (!moving) return "idle";
  return seeker ? "walk" : "run";
}

const mat = (color: number, opts: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...opts });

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

function whiskers(len: number, y: number, z: number, x0: number): THREE.LineSegments {
  const pts: number[] = [];
  for (const side of [-1, 1]) for (const dy of [-0.012, 0, 0.012]) pts.push(side * x0, y, z, side * (x0 + len), y + dy * 2, z + 0.01);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3a3330 }));
}

function tail(points: THREE.Vector3[], r: number, m: THREE.Material): THREE.Mesh {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 10, r, 5, false), m);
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

function track(name: string, times: number[], values: number[], kind: "vector" | "quaternion" | "number" = "vector"): THREE.KeyframeTrack {
  if (kind === "quaternion") return new THREE.QuaternionKeyframeTrack(name, times, values);
  if (kind === "number") return new THREE.NumberKeyframeTrack(name, times, values);
  return new THREE.VectorKeyframeTrack(name, times, values);
}

const qy = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a).toArray();
const qx = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray();

class Rig implements CharacterRig {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  current: ClipName = "idle";
  constructor(
    readonly root: THREE.Group,
    readonly net: THREE.Group | null,
    clips: THREE.AnimationClip[],
    private readonly seeker: boolean,
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.actions.set(c.name as ClipName, this.mixer.clipAction(c));
    this.actions.get("idle")!.play();
  }
  get clipNames(): ClipName[] {
    return [...this.actions.keys()];
  }
  update(dt: number, speed: number, posture: Posture): void {
    const want = clipFor(speed, posture, this.seeker);
    if (want !== this.current && this.actions.has(want)) {
      const next = this.actions.get(want)!;
      next.reset().play();
      this.actions.get(this.current)!.crossFadeTo(next, 0.15, false);
      this.current = want;
    }
    this.mixer.update(dt);
  }
  triangles(): number {
    let t = 0;
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== "blob") {
        const g = o.geometry as THREE.BufferGeometry;
        t += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
      }
    });
    return Math.round(t);
  }
  dispose(): void {
    this.mixer.stopAllAction();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
    });
  }
}

/** The mouse: grey-brown body, big round ears, pink nose, whiskers, long tail; scarf and backpack in the player color. */
export function makeMouse(color: number, bot = false): CharacterRig {
  const H = BODY.hider.height;
  const fur = mat(0x8b7a6b);
  const furLight = mat(0xb6a493);
  const pink = mat(0xe9a0ae);
  const dark = mat(0x1d1714);
  const player = mat(color);
  const root = new THREE.Group();
  const pose = new THREE.Group();
  pose.name = "pose";
  root.add(pose);
  const body = sphere(0.1, 1.15, 1.25, 1.35, fur);
  body.position.set(0, 0.14, 0.02);
  const belly = sphere(0.08, 1, 1.2, 0.8, furLight);
  belly.position.set(0, 0.13, -0.06);
  pose.add(body, belly);
  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.25, -0.08);
  head.add(sphere(0.075, 1, 0.95, 1.1, fur));
  const snout = mesh(new THREE.ConeGeometry(0.045, 0.09, 8), fur);
  snout.rotation.x = -Math.PI / 2;
  snout.position.set(0, -0.012, -0.1);
  const nose = sphere(0.016, 1, 1, 1, pink, 6, 4);
  nose.position.set(0, -0.012, -0.145);
  head.add(snout, nose);
  for (const s of [-1, 1]) {
    const eye = sphere(0.013, 1, 1, 1, dark, 6, 4);
    eye.position.set(s * 0.035, 0.018, -0.065);
    const ear = new THREE.Group();
    ear.name = s < 0 ? "earL" : "earR";
    ear.position.set(s * 0.055, 0.06, 0.0);
    const outer = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 12), fur);
    outer.rotation.x = Math.PI / 2;
    const inner = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.013, 12), pink);
    inner.rotation.x = Math.PI / 2;
    inner.position.z = -0.002;
    ear.add(outer, inner);
    ear.rotation.z = s * -0.35;
    head.add(eye, ear);
  }
  head.add(whiskers(0.07, -0.01, -0.12, 0.02));
  if (bot) head.add(antenna(0.07, player));
  pose.add(head);
  // Scarf: a ring around the neck plus a short loose end, in the player color.
  const scarf = mesh(new THREE.TorusGeometry(0.068, 0.02, 5, 12), player, "scarf");
  scarf.rotation.x = Math.PI / 2 - 0.25;
  scarf.position.set(0, 0.205, -0.045);
  const end = mesh(new THREE.BoxGeometry(0.035, 0.07, 0.015), player);
  end.position.set(0.04, 0.17, -0.105);
  end.rotation.z = 0.25;
  pose.add(scarf, end);
  // Backpack in the player color with a darker flap.
  const pack = mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), player, "backpack");
  pack.position.set(0, 0.17, 0.12);
  const flap = mesh(new THREE.BoxGeometry(0.112, 0.035, 0.062), mat(new THREE.Color(color).multiplyScalar(0.7).getHex()));
  flap.position.set(0, 0.215, 0.12);
  pose.add(pack, flap);
  const feet: THREE.Mesh[] = [];
  for (const [x, z, n] of [
    [-0.06, -0.07, "footFL"],
    [0.06, -0.07, "footFR"],
    [-0.065, 0.08, "footBL"],
    [0.065, 0.08, "footBR"],
  ] as const) {
    const f = sphere(0.028, 1, 0.6, 1.4, pink, 6, 4);
    f.name = n;
    f.position.set(x, 0.015, z);
    pose.add(f);
    feet.push(f);
  }
  const tailPivot = new THREE.Group();
  tailPivot.name = "tail";
  tailPivot.position.set(0, 0.06, 0.15);
  tailPivot.add(tail([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.03, 0.12), new THREE.Vector3(0.05, 0.02, 0.24), new THREE.Vector3(0.02, 0.1, 0.3)], 0.008, pink));
  pose.add(tailPivot);
  root.add(blobShadow(BODY.hider.radius * 1.3));

  const crouchY = BODY.hider.crouchHeight / H;
  const ft = (f: THREE.Mesh, amp: number, phase: number, period: number): THREE.KeyframeTrack => {
    const t = [0, period / 4, period / 2, (3 * period) / 4, period];
    const z0 = f.position.z;
    const ph = (k: number) => Math.sin(k * Math.PI * 0.5 * 4 * 0.25 + phase);
    return track(`${f.name}.position`, t, t.flatMap((_, k) => [f.position.x, f.position.y + Math.max(0, ph(k)) * 0.015, z0 + ph(k) * amp]));
  };
  const idle = new THREE.AnimationClip("idle", 2, [
    track("pose.position", [0, 1, 2], [0, 0, 0, 0, 0.004, 0, 0, 0, 0]),
    track("tail.quaternion", [0, 1, 2], [...qy(-0.25), ...qy(0.25), ...qy(-0.25)], "quaternion"),
    track("head.quaternion", [0, 1, 2], [...qx(0), ...qx(0.08), ...qx(0)], "quaternion"),
  ]);
  const run = new THREE.AnimationClip("run", 0.36, [
    track("pose.position", [0, 0.09, 0.18, 0.27, 0.36], [0, 0, 0, 0, 0.03, 0, 0, 0, 0, 0, 0.03, 0, 0, 0, 0]),
    track("pose.quaternion", [0, 0.36], [...qx(-0.12), ...qx(-0.12)], "quaternion"),
    track("tail.quaternion", [0, 0.18, 0.36], [...qy(-0.45), ...qy(0.45), ...qy(-0.45)], "quaternion"),
    ft(feet[0]!, 0.04, 0, 0.36),
    ft(feet[1]!, 0.04, Math.PI, 0.36),
    ft(feet[2]!, 0.04, Math.PI, 0.36),
    ft(feet[3]!, 0.04, 0, 0.36),
  ]);
  const crouchTracks = (moving: boolean): THREE.KeyframeTrack[] => [
    track("pose.scale", [0, 1], [1, crouchY, 1, 1, crouchY, 1]),
    track("earL.quaternion", [0, 1], [...qx(0.7), ...qx(0.7)], "quaternion"),
    track("earR.quaternion", [0, 1], [...qx(0.7), ...qx(0.7)], "quaternion"),
    track("tail.quaternion", moving ? [0, 0.3, 0.6] : [0, 1, 2], [...qy(-0.2), ...qy(0.2), ...qy(-0.2)], "quaternion"),
  ];
  const crouch = new THREE.AnimationClip("crouch", 2, crouchTracks(false));
  const crouchWalk = new THREE.AnimationClip("crouchWalk", 0.6, [...crouchTracks(true), ft(feet[0]!, 0.03, 0, 0.6), ft(feet[1]!, 0.03, Math.PI, 0.6), ft(feet[2]!, 0.03, Math.PI, 0.6), ft(feet[3]!, 0.03, 0, 0.6)]);
  return new Rig(root, null, [idle, run, crouch, crouchWalk], false);
}

/** The seeker: a big ginger house cat in a nightcap with a butterfly net; collar in the player color. */
export function makeSeeker(color: number, bot = false, net: THREE.Group | null = null): CharacterRig {
  const H = BODY.seeker.height;
  const ginger = mat(0xd9853b);
  const cream = mat(0xf2d2a2);
  const stripe = mat(0xb5652a);
  const pink = mat(0xe39aa4);
  const dark = mat(0x1d1714);
  const green = mat(0x8fbf4a);
  const cap = mat(0x3f5f9e);
  const white = mat(0xf4f1ea);
  const root = new THREE.Group();
  const pose = new THREE.Group();
  pose.name = "pose";
  root.add(pose);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.name = s < 0 ? "legL" : "legR";
    leg.position.set(s * 0.09, 0.3, 0);
    const l = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 8), ginger);
    l.position.y = -0.15;
    const paw = sphere(0.07, 1, 0.6, 1.3, cream, 8, 5);
    paw.position.set(0, -0.29, -0.03);
    leg.add(l, paw);
    pose.add(leg);
  }
  const body = sphere(0.2, 1, 1.25, 0.85, ginger, 12, 8);
  body.position.y = 0.48;
  const belly = sphere(0.15, 1, 1.25, 0.5, cream, 10, 6);
  belly.position.set(0, 0.46, -0.1);
  pose.add(body, belly);
  for (const y of [0.4, 0.5, 0.6]) {
    const band = mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 14, Math.PI), stripe);
    band.position.set(0, y, 0.02);
    band.rotation.set(Math.PI / 2, 0, Math.PI);
    pose.add(band);
  }
  const collar = mesh(new THREE.TorusGeometry(0.13, 0.025, 5, 14), mat(color), "collar");
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.68;
  pose.add(collar);
  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.8, -0.02);
  head.add(sphere(0.16, 1.1, 0.95, 1, ginger, 12, 8));
  const muzzle = sphere(0.075, 1.3, 0.8, 0.8, cream, 8, 6);
  muzzle.position.set(0, -0.05, -0.13);
  const nose = sphere(0.022, 1.2, 0.8, 1, pink, 6, 4);
  nose.position.set(0, -0.025, -0.19);
  head.add(muzzle, nose, whiskers(0.14, -0.05, -0.17, 0.06));
  for (const s of [-1, 1]) {
    const eye = sphere(0.03, 1, 1.2, 0.6, green, 8, 5);
    eye.position.set(s * 0.065, 0.025, -0.135);
    const pupil = sphere(0.012, 0.6, 1.6, 0.5, dark, 5, 4);
    pupil.position.set(s * 0.065, 0.025, -0.155);
    const ear = mesh(new THREE.ConeGeometry(0.06, 0.11, 4), ginger);
    ear.position.set(s * 0.1, 0.14, 0.01);
    ear.rotation.z = s * -0.35;
    head.add(eye, pupil, ear);
  }
  // Nightcap: striped cone with a brim and a pompom, flopping to one side.
  const capG = new THREE.Group();
  capG.position.set(-0.02, 0.1, 0.02);
  capG.rotation.z = 0.5;
  const cone = mesh(new THREE.ConeGeometry(0.15, 0.36, 10), cap, "nightcap");
  cone.position.y = 0.18;
  const brim = mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 14), white);
  brim.rotation.x = Math.PI / 2;
  const stripeBand = mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.06, 10, 1, true), white);
  stripeBand.position.y = 0.1;
  const pom = sphere(0.045, 1, 1, 1, white, 8, 6);
  pom.position.y = 0.37;
  capG.add(cone, brim, stripeBand, pom);
  head.add(capG);
  if (bot) head.add(antenna(0.3, mat(color)));
  pose.add(head);
  const tailPivot = new THREE.Group();
  tailPivot.name = "tail";
  tailPivot.position.set(0, 0.32, 0.17);
  tailPivot.add(tail([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.05, 0.15), new THREE.Vector3(0.08, 0.25, 0.22), new THREE.Vector3(0.05, 0.42, 0.16)], 0.035, ginger));
  pose.add(tailPivot);
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 7), ginger);
    arm.position.set(s * 0.21, 0.56, -0.04);
    arm.rotation.z = s * 0.35;
    arm.rotation.x = s > 0 ? -0.7 : 0;
    pose.add(arm);
  }
  if (net) {
    net.position.set(0.25, H * 0.62, -0.18);
    pose.add(net);
  }
  root.add(blobShadow(BODY.seeker.radius * 1.4));
  const legs = (amp: number, period: number): THREE.KeyframeTrack[] =>
    (["legL", "legR"] as const).map((n, i) => track(`${n}.quaternion`, [0, period / 2, period], [...qx(i ? amp : -amp), ...qx(i ? -amp : amp), ...qx(i ? amp : -amp)], "quaternion"));
  const idle = new THREE.AnimationClip("idle", 2.4, [
    track("tail.quaternion", [0, 1.2, 2.4], [...qy(-0.3), ...qy(0.3), ...qy(-0.3)], "quaternion"),
    track("head.quaternion", [0, 1.2, 2.4], [...qy(-0.05), ...qy(0.05), ...qy(-0.05)], "quaternion"),
  ]);
  const walk = new THREE.AnimationClip("walk", 0.6, [track("pose.position", [0, 0.15, 0.3, 0.45, 0.6], [0, 0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0.02, 0, 0, 0, 0]), ...legs(0.5, 0.6), track("tail.quaternion", [0, 0.3, 0.6], [...qy(-0.4), ...qy(0.4), ...qy(-0.4)], "quaternion")]);
  const crouch = new THREE.AnimationClip("crouch", 1, [track("pose.scale", [0, 1], [1, BODY.seeker.crouchHeight / H, 1, 1, BODY.seeker.crouchHeight / H, 1])]);
  return new Rig(root, net, [idle, walk, crouch], true);
}
