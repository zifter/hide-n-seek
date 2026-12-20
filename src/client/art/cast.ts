// Geometry is authored in units of character height. Bind all sections into one draw.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CharacterKind } from "./characters";
export type Lod = 0 | 1 | 2;
export const side = (s: number) => (s < 0 ? "L" : "R");
const ginger = 0xff8a30,
  rust = 0xac3c19,
  milk = 0xffedc4,
  ink = 0x321d30;
const night = 0x384496,
  gold = 0xffbc28;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const b = new T.Bone();
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}
function bone(parent: T.Object3D, name: string, x = 0, y = 0, z = 0) {
  const b = joint(parent, x, y, z);
  b.name = name;
  return b;
}
export function generate(kind: CharacterKind, color: number, bot: boolean, lod: Lod) {
  const cat = kind === "seeker",
    ghost = kind === "ghost";
  const detail = [1, 0.72, 0.48][lod]!;
  const fur = cat ? ginger : ghost ? 0xd9edff : 0x9b7667,
    cream = ghost ? 0xb7cef4 : milk;
  const pink = ghost ? 0xebaedf : 0xf29193;
  const dark = new T.Color(color).multiplyScalar(0.48).getHex();
  const pose = new T.Bone();
  pose.name = "pose";
  const hip = bone(pose, "pelvis", 0, 0.33, 0),
    chest = bone(hip, "torso"),
    head = bone(chest, "head", 0, cat ? 0.414 : 0.438, -0.047);
  const parts: { geo: T.BufferGeometry; color: number; owner: T.Object3D; blend?: T.Bone }[] = [];
  function part(p: T.Object3D, geo: T.BufferGeometry, c: number, x = 0, y = 0, z = 0, blend?: T.Bone) {
    const m = new T.Object3D();
    p.add(m);
    m.position.set(x, y, z);
    parts.push({ geo, color: c, owner: m, blend });
    return m;
  }
  function oval(p: T.Object3D, c: number, x: number, y: number, z: number, a: number, b: number, d: number, n = 8, h = 5) {
    const m = part(p, new T.SphereGeometry(1, Math.max(4, Math.round(n * detail)), Math.max(2, Math.round(h * detail))), c, x, y, z);
    m.scale.set(a, b, d);
    return m;
  }
  // Elliptical sections, with an optional lateral offset for the folded cap.
  type Section = [number, number, number, number?, number?];
  function loft(p: T.Object3D, c: number, rows: Section[], n = 12) {
    n = Math.max(4, Math.round(n * detail));
    const pts: number[] = [],
      ix: number[] = [];
    rows.forEach(([y, w, d, z = 0, x = 0], j) => {
      for (let i = 0; i < n; i++) {
        const t = (2 * Math.PI * i) / n;
        pts.push(x + w * Math.sin(t), y, z + d * Math.cos(t));
        const a = j * n + i,
          b = j * n + ((i + 1) % n);
        if (j) ix.push(a - n, b - n, a, b - n, b, a);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return part(p, g, c);
  }
  function rod(p: T.Object3D, c: number, r: number, end = r) {
    const m = part(p, new T.CylinderGeometry(end, r, 1, r < 0.02 ? 4 : 7, 1, r < 0.02), c);
    return (a: T.Vector3, b: T.Vector3) => {
      m.position.lerpVectors(a, b, 0.5);
      m.scale.y = a.distanceTo(b) + 0.012;
      m.quaternion.setFromUnitVectors(v(0, 1), b.clone().sub(a).normalize());
    };
  }

  loft(chest, fur, [
    [-0.072, 0, 0],
    [-0.045, 0.144, 0.123],
    [0.058, 0.201, 0.167],
    [0.16, 0.19, 0.153],
    [0.276, 0.152, 0.117],
    [0.34, 0.09, 0.08],
    [0.35, 0, 0],
  ]);
  if (!ghost) oval(chest, cream, 0, 0.128, -0.091, 0.148, 0.194, 0.095, 9, 5);
  loft(
    chest,
    color,
    [
      [0.267, 0.154, 0.131],
      [0.312, 0.157, 0.129],
    ],
    10,
  );
  if (cat) {
    oval(chest, gold, 0, 0.255, -0.15, 0.041, 0.045, 0.04, 7, 4);
    if (!lod) oval(chest, ink, 0, 0.244, -0.187, 0.019, 0.005, 0.006, 5, 3);
    loft(
      head,
      ginger,
      [
        [-0.128, 0.01, 0.01],
        [-0.108, 0.145, 0.116],
        [-0.044, 0.224, 0.165],
        [0.013, 0.192, 0.157],
        [0.086, 0.16, 0.126],
        [0.132, 0.107, 0.079],
        [0.14, 0, 0],
      ],
      14,
    );

    for (const s of [-1, 1]) {
      const ear = joint(head, s * 0.132, 0.047, 0.006);
      ear.name = "ear" + side(s);
      loft(
        ear,
        ginger,
        [
          [0, 0.079, 0.053],
          [0.152, 0.008, 0.007, 0, s * 0.061],
        ],
        6,
      );
      loft(
        ear,
        0xff8676,
        [
          [0.024, 0.047, 0.021, -0.035],
          [0.123, 0.001, 0.001, -0.017, s * 0.05],
        ],
        5,
      );
      const eye = joint(head, s * 0.078, 0.009, -0.143);
      eye.name = "eye" + side(s);
      eye.rotation.y = -s * 0.31;
      if (!lod) oval(eye, ink, 0, 0, 0, 0.058, 0.055, 0.021);
      oval(eye, 0xdafb8c, 0, 0.002, -0.006, 0.052, 0.049, 0.021);
      oval(eye, ink, -s * 0.008, 0, -0.022, 0.02, 0.044, 0.013, 7, 4);
      if (!lod) oval(eye, 0xffffff, -0.012, 0.018, -0.034, 0.009, 0.009, 0.006, 5, 3);
      const brow = joint(head, s * 0.078, 0.051, -0.162);
      brow.name = "brow" + side(s);
      oval(brow, ink, 0, 0, 0, 0.068, 0.015, 0.013, 7, 4);
      oval(head, milk, s * 0.045, -0.06, -0.148, 0.073, 0.046, 0.054);
      if (!lod)
        for (const k of [-1, 1]) {
          rod(head, ink, 0.004, 0.001)(v(s * 0.09, -0.063, -0.188), v(s * 0.247, -0.06 + k * 0.032, -0.155));
          rod(head, rust, 0.014, 0.003)(v(s * 0.192, -0.02 + k * 0.017, -0.071), v(s * 0.136, -0.039 + k * 0.012, -0.124));
        }
    }
    oval(head, ink, 0, -0.088, -0.146, 0.063, 0.029, 0.03);
    loft(
      head,
      ink,
      [
        [-0.061, 0.003, 0.003, -0.202],
        [-0.029, 0.036, 0.023, -0.195],
        [-0.023, 0, 0, -0.194],
      ],
      6,
    );
    const hat = joint(head, 0, 0.095, 0.017);
    hat.name = "nightcap";
    hat.rotation.z = 0.14;
    loft(hat, milk, [
      [-0.019, 0.15, 0.13],
      [0, 0.163, 0.143],
      [0.034, 0.151, 0.132],
      [0.041, 0.131, 0.12],
    ]);
    loft(hat, night, [
      [0.032, 0.145, 0.126],
      [0.104, 0.104, 0.096, 0.033, -0.035],
      [0.146, 0.069, 0.061, 0.061, -0.099],
      [0.1465, 0.009, 0.008, 0.072, -0.135],
    ]);
    loft(hat, milk, [
      [0.075, 0.125, 0.111, 0.019, -0.02],
      [0.095, 0.114, 0.104, 0.028, -0.031],
    ]);
    const flop = joint(hat, -0.109, 0.121, 0.064);
    flop.name = "cap";
    loft(
      flop,
      night,
      [
        [-0.173, 0.016, 0.018],
        [-0.065, 0.047, 0.046],
        [0.013, 0.057, 0.058],
        [0.034, 0.015, 0.019],
      ],
      8,
    );
    loft(
      flop,
      milk,
      [
        [-0.11, 0.037, 0.039],
        [-0.09, 0.043, 0.043],
      ],
      8,
    );
    oval(bone(flop, "pom", 0, -0.174, 0), milk, 0, 0, 0, 0.048, 0.048, 0.048);
  } else {
    oval(head, fur, 0, 0, 0, 0.212, 0.176, 0.172, 12, 8);
    oval(head, cream, 0, -0.053, -0.129, 0.151, 0.088, 0.123, 8, 5);
    oval(head, ink, 0, -0.022, -0.242, 0.042, 0.032, 0.029);
    oval(head, ink, 0, -0.113, -0.194, 0.047, 0.018, 0.022, 6, 4);
    for (const s of [-1, 1]) {
      const ear = bone(head, "ear" + side(s), s * 0.13, 0.097, 0.012);
      oval(ear, fur, s * 0.047, 0.087, 0, 0.133, 0.137, 0.051, 10, 6);
      oval(ear, pink, s * 0.047, 0.087, -0.018, 0.105, 0.108, 0.043, 9, 5);
      const eye = bone(head, "eye" + side(s), s * 0.093, 0.013, -0.148);
      eye.rotation.y = -s * 0.32;
      oval(eye, ink, 0, 0, 0, 0.033, 0.052, 0.025);
      if (lod < 2) oval(eye, 0xffffff, -0.009, 0.017, -0.022, 0.01, 0.012, 0.007, 5, 3);
      oval(bone(head, "brow" + side(s), s * 0.093, 0.076, -0.151), ink, 0, 0, 0, 0.048, 0.012, 0.013, 6, 4);
      if (!lod) for (const k of [-1, 1]) rod(head, ink, 0.004, 0.001)(v(s * 0.09, -0.07, -0.212), v(s * 0.251, -0.063 + k * 0.036, -0.16));
    }
    const scarf = bone(chest, "scarf", 0, 0.253, 0);
    part(scarf, new T.TorusGeometry(0.172, 0.046, lod ? 4 : 6, lod ? 9 : 14), color).rotation.x = Math.PI / 2;
    oval(scarf, dark, 0.124, -0.012, -0.138, 0.061, 0.048, 0.051);
    for (const s of [-1, 1]) {
      const end = bone(scarf, s < 0 ? "scarfEnd" : "scarfShort", 0.136, -0.012, -0.131 + s * 0.018);
      const tip = bone(end, "fringe" + side(s), 0, -0.089);
      part(end, new T.BoxGeometry(0.061, 0.098, 0.021), color, 0, -0.044, 0, tip);
      part(tip, new T.BoxGeometry(0.062, s < 0 ? 0.12 : 0.079, 0.022), color, 0, s < 0 ? -0.052 : -0.033);
      if (!lod) part(tip, new T.BoxGeometry(0.064, 0.021, 0.023), dark, 0, s < 0 ? -0.097 : -0.058);
    }
    if (!ghost) {
      const pack = bone(chest, "backpack", 0, 0.19, 0.192);
      part(pack, new T.BoxGeometry(0.304, 0.268, 0.124), color, 0, -0.043);
      oval(pack, color, 0, 0.084, 0, 0.151, 0.054, 0.062);
      const flap = bone(pack, "flap", 0, 0.104, 0.067);
      part(flap, new T.BoxGeometry(0.302, 0.128, 0.021), dark, 0, -0.058);
      part(flap, new T.BoxGeometry(0.049, 0.054, 0.027), gold, 0, -0.116, 0.016);
      if (!lod) for (const s of [-1, 1]) rod(chest, dark, 0.018)(v(s * 0.112, 0.239, 0.159), v(s * 0.121, 0.207, -0.093));
    }
  }
  if (bot) {
    const marker = bone(head, "botMarker", 0.055, cat ? 0.206 : 0.136, 0);
    rod(marker, ink, 0.009)(v(), v(0, 0.15));
    oval(marker, color, 0, 0.151, 0, 0.035, 0.035, 0.035, 6, 4);
  }
  // Consecutive sections share half-weight seam rings to prevent cracks on bends.
  const count = ghost ? 3 : 6,
    len = ghost ? 0.195 : cat ? 0.112 : 0.138;
  let tail = bone(hip, ghost ? "wisp" : "tail", 0, ghost ? 0.024 : 0.014, ghost ? 0.031 : 0.116);
  for (let i = 0; i < count; i++) {
    const next = bone(tail, i === count - 1 ? "tailTip" : "link" + i, 0, 0, len);
    const r = (j: number) => (ghost ? 0.151 - 0.049 * j : cat ? 0.052 - 0.003 * j : 0.023 - 0.0026 * j);
    const geo = new T.CylinderGeometry(r(i + 1), r(i), len, lod ? 4 : 7, 1, !ghost || i !== 0).rotateX(Math.PI / 2);
    part(tail, geo, cat ? [ginger, rust, ginger, rust, ginger, milk][i]! : ghost ? cream : pink, 0, 0, len / 2, next);
    tail = next;
  }
  if (cat) oval(tail, milk, 0, 0, 0, 0.036, 0.036, 0.036, 6, 4);
  for (const s of [-1, 1]) {
    const id = side(s);
    for (const leg of ghost ? [false] : [true, false]) {
      const upper = bone(pose, (leg ? "leg" : "arm") + id);
      const lower = bone(pose, (leg ? "shin" : "forearm") + id, 0, -0.2);
      const end = bone(pose, (leg ? "foot" : "paw") + id, 0, -0.4);
      const r = leg ? 0.062 : 0.047;
      for (const [a, b] of [
        [upper, lower],
        [lower, end],
      ] as const) {
        const geo = new T.CylinderGeometry(r * (a === upper ? 1.18 : 1), r * 0.92, 0.2, lod ? 5 : 8, 2, true);
        part(a, geo, fur, 0, -0.1, 0, b);
      }
      if (lod !== 2) oval(lower, fur, 0, 0, 0, r, r, r, 6, 4);
      if (leg) oval(end, cat ? milk : pink, 0, 0, -0.038, 0.075, 0.05, 0.111);
      else oval(end, cat ? milk : ghost ? cream : pink, 0, 0, 0, 0.066, 0.068, 0.069);
    }
  }
  bone(pose, "load");
  pose.updateMatrixWorld(true);
  const bones: T.Bone[] = [];
  pose.traverse((o) => {
    if (o instanceof T.Bone) bones.push(o);
  });
  // Render the ghost features over its shell, keeping the near side of the scarf below the muzzle.
  if (ghost) {
    const order = (o: T.Object3D) => (o.parent === head ? 1 : /^(eye|brow)/.test(o.parent!.name) ? 2 : 0);
    parts.sort((a, b) => order(a.owner) - order(b.owner));
  }
  const sections = parts.map(({ geo, owner, color, blend }) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.getAttribute("position"),
      n = pos.count;
    const rgb = new T.Color(color),
      colors = new Float32Array(n * 3);
    const indices = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4);
    const parent = owner.parent as T.Bone;
    const index = bones.indexOf(parent),
      child = blend ? bones.indexOf(blend) : 0;
    const chain = blend && blend.parent === parent && blend.position.z > 0;
    for (let i = 0; i < n; i++) {
      rgb.toArray(colors, 3 * i);
      const seam = chain && pos.getZ(i) < 0 && parent.parent !== hip;
      const w = seam ? 0.5 : blend ? (chain ? 0.5 : pos.getY(i) < -0.001 ? 0.45 : 0) : 0;
      indices[i * 4] = index;
      indices[i * 4 + 1] = seam ? bones.indexOf(parent.parent as T.Bone) : child;
      weights[i * 4] = 1 - w;
      weights[i * 4 + 1] = w;
    }
    g.applyMatrix4(owner.matrixWorld);
    owner.removeFromParent();
    for (const key of Object.keys(g.attributes)) if (key !== "position" && key !== "normal") g.deleteAttribute(key);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    g.setAttribute("skinIndex", new T.BufferAttribute(indices, 4));
    g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
    return g;
  });
  const geometry = mergeGeometries(sections, false)!;
  return { geometry, bones, pose };
}
