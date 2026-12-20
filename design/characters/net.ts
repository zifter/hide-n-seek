// The seeker's butterfly net (seeker-tagging; rich-house-art D6; living-hall-art D7), used in first
// person, by the gray-box fallback and by the cat rig. One draw call: a SkinnedMesh with an
// alpha-tested, single-sided material (one weave layer between the eye and what is behind): a wooden handle with a grip wrap and a brass ferrule, a round navy hoop lying
// flat (opening up, readable from above in first person and from the side in third person) and a
// deep soft bag hanging under it with a woven mesh pattern. The bag has its own bone and sways
// with a damped spring when the net moves; a short whoosh trail follows the hoop during the sweep.
import * as THREE from "three";
import { NET } from "../../shared/constants";

/** Net geometry (local: handle along -z from the grip at the origin). */
export const NET_SHAPE = {
  handle: 0.86,
  handleR: 0.021,
  hoopR: 0.24,
  hoopTube: 0.016,
  bagDepth: 0.5,
} as const;

const HOOP_C = new THREE.Vector3(0, 0, -(NET_SHAPE.handle + NET_SHAPE.hoopR));

/**
 * The weave: a tileable 32 x 32 RGBA texture, one-texel cream lines (alpha 1) on empty 7 x 7 cells
 * (alpha 0), so up close about three quarters of the bag is see-through (a mouse behind it in
 * first person stays visible). Mipmaps average it to about 0.23 alpha, above the 0.15 alpha test,
 * so from far away (8 m and more) the bag reads as a solid pale shape instead of vanishing. Texel
 * (0, 0) is a line crossing: the solid parts map their UVs there and take vertex colours.
 */
let weave: THREE.DataTexture | null = null;
export function weaveTexture(): THREE.DataTexture {
  if (weave) return weave;
  const n = 32;
  const cell = 8;
  const line = 1;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const on = x % cell < line || y % cell < line;
      const i = (y * n + x) * 4;
      data[i] = 255;
      data[i + 1] = 250;
      data[i + 2] = 238;
      data[i + 3] = on ? 255 : 0;
    }
  weave = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  // Nearest when magnified keeps each thread one texel wide (a linear filter with the low alpha
  // test would fatten threads up close and hide what is behind the bag).
  weave.magFilter = THREE.NearestFilter;
  weave.minFilter = THREE.LinearMipmapLinearFilter;
  weave.generateMipmaps = true;
  // Keeps the threads thin at grazing angles (three clamps it to what the GPU supports).
  weave.anisotropy = 4;
  weave.colorSpace = THREE.SRGBColorSpace;
  weave.needsUpdate = true;
  return weave;
}

const SOLID_UV = 0.5 / 32;
/** Alpha test of the net material (below the weave's mean alpha of about 0.23). */
export const NET_ALPHA_TEST = 0.15;

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  /** Weight of the bag bone per vertex (0 = frame). */
  bag?: (p: THREE.Vector3) => number;
  /** Keep the geometry's own UVs (the bag), else map to the solid texel. */
  uv?: boolean;
}

/** The bag: a lathe hanging under the hoop, round-bottomed and slightly swept back. */
function bagGeometry(coarse: boolean): THREE.BufferGeometry {
  const r = NET_SHAPE.hoopR;
  const d = NET_SHAPE.bagDepth;
  const pts: THREE.Vector2[] = [];
  const rows = coarse ? 3 : 6;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    // Belly out a little under the rim, then close in a soft round end.
    const rad = r * (1 + 0.08 * Math.sin(t * Math.PI * 0.9)) * Math.cos(Math.pow(t, 1.6) * Math.PI * 0.5) + 0.004;
    pts.push(new THREE.Vector2(rad, -t * d));
  }
  const g = new THREE.LatheGeometry(pts, coarse ? 8 : 14);
  // Sweep the lower bag back along +z (it trails behind the hoop) and repeat the weave.
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = -y / d;
    pos.setZ(i, pos.getZ(i) + t * t * 0.12);
    uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.5);
  }
  g.translate(HOOP_C.x, HOOP_C.y, HOOP_C.z);
  g.computeVertexNormals();
  return g;
}

function nonIndexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  return out;
}

/** The net: one SkinnedMesh (frame bone + bag bone) and the whoosh trail; pose it with netSwingPose. */
export function netGeometry(coarse = false) {
  const S = NET_SHAPE;
  const parts: Part[] = [];
  const hz = -S.handle;
  // Handle: slightly tapered, a rounded butt, a striped grip wrap and a brass ferrule.
  parts.push({ geo: new THREE.CylinderGeometry(S.handleR * 0.9, S.handleR, S.handle - 0.02, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, (hz + 0.02) / 2), color: 0xa8763f });
  parts.push({ geo: new THREE.SphereGeometry(S.handleR * 1.3, 6, 3), color: 0x7a5232 });
  for (let k = 0; k < 4; k++)
    parts.push({
      geo: new THREE.CylinderGeometry(S.handleR * 1.28, S.handleR * 1.28, 0.042, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.04 - k * 0.05),
      color: k % 2 ? 0xe9dcc6 : 0x3f5f9e,
    });
  parts.push({ geo: new THREE.CylinderGeometry(S.handleR * 1.2, S.handleR * 1.1, 0.06, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, hz + 0.02), color: 0xc9a25a });
  // Hoop: flat ring (in the xz plane), and a short neck joining it to the ferrule.
  // Navy enamel (like the grip and the nightcap) so the hoop stands out against beige walls and
  // wooden floors from 8 m.
  parts.push({
    geo: new THREE.TorusGeometry(S.hoopR, S.hoopTube * 1.15, coarse ? 3 : 5, coarse ? 10 : 18).rotateX(Math.PI / 2).translate(HOOP_C.x, HOOP_C.y, HOOP_C.z),
    color: 0x2f4a7a,
  });
  // A cloth rim band where the bag is sewn to the hoop.
  parts.push({
    geo: new THREE.CylinderGeometry(S.hoopR + 0.004, S.hoopR + 0.002, 0.03, coarse ? 10 : 18, 1, true).translate(HOOP_C.x, HOOP_C.y - 0.018, HOOP_C.z),
    color: 0xf4efe2,
  });
  const bagW = (p: THREE.Vector3) => THREE.MathUtils.clamp(-(p.y - HOOP_C.y) / S.bagDepth, 0, 1);
  parts.push({ geo: bagGeometry(coarse), color: 0xf7f2e6, bag: bagW, uv: true });

  const geos: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const g = nonIndexed(part.geo);
    const n = g.getAttribute("position").count;
    const c = new THREE.Color(part.color);
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const uvs = new Float32Array(n * 2);
    const srcUv = g.getAttribute("uv") as THREE.BufferAttribute | undefined;
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      p.fromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute, i);
      const w = part.bag ? part.bag(p) : 0;
      si.set([0, 1, 0, 0], i * 4);
      sw.set([1 - w, w, 0, 0], i * 4);
      if (part.uv && srcUv) uvs.set([srcUv.getX(i), srcUv.getY(i)], i * 2);
      else uvs.set([SOLID_UV, SOLID_UV], i * 2);
    }
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    geos.push(g);
  }
  return mergeAll(geos);
}
export function makeNet(): THREE.Group {
  const merged = netGeometry();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: weaveTexture(), alphaTest: NET_ALPHA_TEST, side: THREE.FrontSide });
  const mesh = new THREE.SkinnedMesh(merged, mat);
  mesh.name = "netMesh";
  mesh.frustumCulled = false;
  const rootBone = new THREE.Bone();
  rootBone.name = "netRoot";
  const bagBone = new THREE.Bone();
  bagBone.name = "netBag";
  bagBone.position.copy(HOOP_C);
  rootBone.add(bagBone);
  mesh.add(rootBone);
  mesh.bind(new THREE.Skeleton([rootBone, bagBone]));

  // Structure: net (placed by the caller) -> pivot (posed by the swing) -> mesh; trail in net space.
  const net = new THREE.Group();
  net.name = "net";
  const pivot = new THREE.Group();
  pivot.name = "netPivot";
  pivot.add(mesh);
  net.add(pivot);
  const trail = makeTrail();
  net.add(trail);
  net.userData.net = { pivot, bagBone, trail, sway: new THREE.Vector2(), swayV: new THREE.Vector2(), last: null as THREE.Vector3 | null, lastT: -1 } satisfies NetState;
  return net;
}

function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = geos.reduce((a, g) => a + g.getAttribute("position").count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "color", "uv", "skinIndex", "skinWeight"]) {
    const a0 = geos[0]!.getAttribute(name) as THREE.BufferAttribute;
    const arr = name === "skinIndex" ? new Uint16Array(total * a0.itemSize) : new Float32Array(total * a0.itemSize);
    let off = 0;
    for (const g of geos) {
      const a = g.getAttribute(name) as THREE.BufferAttribute;
      arr.set(a.array as ArrayLike<number>, off);
      off += a.array.length;
    }
    out.setAttribute(name, name === "skinIndex" ? new THREE.Uint16BufferAttribute(arr, a0.itemSize) : new THREE.BufferAttribute(arr, a0.itemSize));
  }
  for (const g of geos) g.dispose();
  return out;
}

interface NetState {
  pivot: THREE.Group;
  bagBone: THREE.Bone;
  trail: THREE.Mesh;
  /** Bag lag angles (x: forward/back, y: side) and their velocities. */
  sway: THREE.Vector2;
  swayV: THREE.Vector2;
  last: THREE.Vector3 | null;
  lastT: number;
}

const TRAIL_STEPS = 12;

/** The whoosh: a crescent ribbon swept by the hoop during the sweep (alpha-blended, no depth write). */
function makeTrail(): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const n = (TRAIL_STEPS + 1) * 2;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  // RGBA vertex colours: the alpha fades the streak from the hoop (head) to its tail.
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  const idx: number[] = [];
  for (let i = 0; i < TRAIL_STEPS; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  m.name = "netTrail";
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 3;
  return m;
}

const easeOut = (k: number) => 1 - (1 - k) * (1 - k);
const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/**
 * The swing pose at a time since the swing start: wind-up (raise and pull to the left, ease out),
 * the sweep (down and across to the right with a wrist roll, ease in-out, NET.swingMs), then a
 * short follow-through that settles back. Returns Euler angles of the pivot.
 */
export function swingAngles(ms: number): [number, number, number] {
  const w = NET.windUpMs;
  const s = NET.swingMs;
  const f = 180;
  if (ms < 0 || ms > w + s + f) return [0, 0, 0];
  if (ms < w) {
    const k = easeOut(ms / w);
    return [0.45 * k, 0.95 * k, 0.25 * k];
  }
  if (ms < w + s) {
    const k = easeInOut((ms - w) / s);
    return [0.45 - 1.05 * k, 0.95 - 2.0 * k, 0.25 - 0.65 * k];
  }
  const k = easeOut((ms - w - s) / f);
  return [-0.6 * (1 - k), -1.05 * (1 - k), -0.4 * (1 - k)];
}

/** Presentation only. Never consulted by gameplay or the input gate. */
export const MISS_HOLD_MS = 250;
export const SWEEP_END = NET.windUpMs + NET.swingMs;
export const RECOVERY_MS = 180;
export function attack(ms: number, success = false) {
  const t = ms < 0 ? Infinity : ms;
  const { smoothstep: s } = THREE.MathUtils;
  const u = s(t, NET.windUpMs, SWEEP_END);
  const recovery = s(t, SWEEP_END + (success ? 0 : MISS_HOLD_MS), SWEEP_END + (success ? 0 : MISS_HOLD_MS) + RECOVERY_MS);
  const coil = s(t, 0, NET.windUpMs) * (1 - s(t, NET.windUpMs, NET.windUpMs + NET.swingMs * 0.55));
  const reach = s(t, NET.windUpMs + NET.swingMs * 0.13, SWEEP_END) * (1 - recovery);
  const yaw = -0.23 + (-0.85 * s(t, 0, NET.windUpMs) + 1.91 * u) * (1 - recovery);
  const lift = success ? s(t, SWEEP_END, SWEEP_END + 110) * (1 - s(t, SWEEP_END + 220, SWEEP_END + 520)) : 0;
  return { coil, reach, lift, angles: [0.24 + 0.315 * coil - 0.194 * reach + 0.18 * lift, yaw, 0.19 - 0.48 * coil + 0.27 * reach] as [number, number, number] };
}
export type AttackPose = ReturnType<typeof attack>;
const tmpE = new THREE.Euler();
const tmpQ = new THREE.Quaternion();
const near = new THREE.Vector3(0, 0, -(NET_SHAPE.handle + NET_SHAPE.hoopR * 0.4));
const far = new THREE.Vector3(0, 0, -(NET_SHAPE.handle + NET_SHAPE.hoopR * 2.1));

function placeTrail(st: NetState, ms: number, performancePose: boolean): void {
  const w = NET.windUpMs;
  const s = NET.swingMs;
  const tail = 140;
  const t = ms - w;
  if (ms < w || t > s + tail) {
    st.trail.visible = false;
    return;
  }
  const head = Math.min(1, t / s);
  const fade = t > s ? 1 - (t - s) / tail : 1;
  const start = Math.max(0, head - 0.45);
  const pos = st.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
  const col = st.trail.geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i <= TRAIL_STEPS; i++) {
    const k = start + ((head - start) * i) / TRAIL_STEPS;
    const [x, y, z] = performancePose ? attack(w + k * s).angles : swingAngles(w + k * s);
    tmpQ.setFromEuler(tmpE.set(x, y, z, performancePose ? "YXZ" : "XYZ"));
    const a = near.clone().applyQuaternion(tmpQ);
    const b = far.clone().applyQuaternion(tmpQ);
    pos.setXYZ(i * 2, a.x, a.y, a.z);
    pos.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    // A pale streak, strongest at the head and the hoop's outer edge, fading to nothing.
    const v = Math.pow(i / TRAIL_STEPS, 1.5) * fade;
    col.setXYZW(i * 2, 0.9, 0.95, 1, v * 0.1);
    col.setXYZW(i * 2 + 1, 0.94, 0.97, 1, v * 0.75);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  st.trail.visible = true;
}

/**
 * Poses the net for a time since the swing start (negative or past the swing: rest), moves the
 * whoosh trail and advances the bag's sway spring from how fast the hoop moves in the world.
 * `nowMs` defaults to the page clock (tests pass their own).
 */
export function netSwingPose(net: THREE.Object3D, msSinceStart: number, nowMs = typeof performance !== "undefined" ? performance.now() : 0, pose?: AttackPose): void {
  const st = net.userData.net as NetState | undefined;
  const [x, y, z] = pose?.angles ?? swingAngles(msSinceStart);
  if (!st) {
    net.rotation.set(x, y, z);
    return;
  }
  st.pivot.rotation.set(x, y, z, pose ? "YXZ" : "XYZ");
  placeTrail(st, msSinceStart, !!pose);
  // Sway: the bag lags behind the hoop's world velocity (a damped spring on two angles).
  st.pivot.updateWorldMatrix(true, false);
  const hoop = HOOP_C.clone().applyMatrix4(st.pivot.matrixWorld);
  const dt = st.lastT < 0 ? 0 : Math.min(0.1, (nowMs - st.lastT) / 1000);
  st.lastT = nowMs;
  if (st.last && dt > 0) {
    const v = hoop.clone().sub(st.last).divideScalar(dt);
    // Velocity in the pivot's local frame: the bag swings opposite to the motion.
    const inv = new THREE.Matrix4().copy(st.pivot.matrixWorld).invert();
    const local = v.clone().transformDirection(inv).multiplyScalar(v.length());
    // The hem hangs on -Y. Positive rotation about X moves it toward -Z,
    // positive rotation about Z moves it toward +X.
    const limit = THREE.MathUtils.degToRad(35);
    const target = new THREE.Vector2(local.z, -local.x).multiplyScalar(0.12).clampLength(0, limit);
    const kSpring = 60;
    const damp = 9;
    for (let left = dt; left > 0; left -= 1 / 60) {
      const step = Math.min(left, 1 / 60);
      st.swayV.x += ((target.x - st.sway.x) * kSpring - st.swayV.x * damp) * step;
      st.swayV.y += ((target.y - st.sway.y) * kSpring - st.swayV.y * damp) * step;
      st.sway.x += st.swayV.x * step;
      st.sway.y += st.swayV.y * step;
    }
    st.sway.clampLength(0, limit);
  }
  st.last = hoop;
  st.bagBone.rotation.set(st.sway.x, 0, st.sway.y);
}

/** Triangles of a net (for budgets). */
export function netTriangles(net: THREE.Object3D): number {
  let t = 0;
  net.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name !== "netTrail") {
      const g = o.geometry as THREE.BufferGeometry;
      t += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    }
  });
  return Math.round(t);
}
