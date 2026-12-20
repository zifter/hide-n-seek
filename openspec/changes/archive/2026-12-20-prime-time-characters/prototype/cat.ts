// Review maquette only. Coordinates in metres, forward -Z, clock in 30 fps frames.
import * as T from "three";
import { makeNet } from "../../../../src/client/game/net";
import { NET } from "../../../../src/shared/constants";

const ginger = 0xff8a30,
  rust = 0xac3c19,
  milk = 0xffedc4,
  ink = 0x321d30;
const night = 0x384496,
  gold = 0xffbc28;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function part(p: T.Object3D, geo: T.BufferGeometry, c: number, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, roughness: 0.82 }));
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
function oval(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  d: number,
  n = 8,
  h = 5,
) {
  const m = part(p, new T.SphereGeometry(1, n, h), c, x, y, z);
  m.scale.set(a, b, d);
  return m;
}
// Elliptical sections, with an optional lateral offset for the folded cap.
type Section = [number, number, number, number?, number?];
function loft(p: T.Object3D, c: number, rows: Section[], n = 12) {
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
const wave = (t: number) => Math.sin(t * 2 * Math.PI);
function key(f: number, ...points: [number, number][]) {
  let [x, y] = points[0]!;
  for (const [u, w] of points.slice(1)) {
    if (f <= u) return T.MathUtils.lerp(y, w, T.MathUtils.smoothstep(f, x, u));
    x = u;
    y = w;
  }
  return y;
}
export function maquette() {
  const root = new T.Group();
  const hip = joint(root),
    chest = joint(hip),
    head = joint(chest, 0, 0.395, -0.047);
  loft(chest, ginger, [
    [-0.072, 0, 0],
    [-0.045, 0.144, 0.123],
    [0.058, 0.201, 0.167],
    [0.16, 0.19, 0.153],
    [0.276, 0.152, 0.117],
    [0.34, 0.09, 0.08],
    [0.35, 0, 0],
  ]);
  oval(chest, milk, 0, 0.128, -0.091, 0.148, 0.194, 0.095, 10, 6);
  loft(
    chest,
    0xb51d40,
    [
      [0.267, 0.154, 0.131],
      [0.312, 0.157, 0.129],
    ],
    10,
  );
  oval(chest, gold, 0, 0.255, -0.15, 0.041, 0.045, 0.04, 7, 4);
  oval(chest, ink, 0, 0.244, -0.187, 0.019, 0.005, 0.006, 5, 3);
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
  const eyes: T.Group[] = [],
    ears: T.Group[] = [],
    brows: T.Group[] = [];
  for (const s of [-1, 1]) {
    const ear = joint(head, s * 0.132, 0.047, 0.006);
    ears.push(ear);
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
    eyes.push(eye);
    eye.rotation.y = -s * 0.31;
    oval(eye, ink, 0, 0, 0, 0.058, 0.055, 0.021);
    oval(eye, 0xdafb8c, 0, 0.002, -0.006, 0.052, 0.049, 0.021);
    oval(eye, ink, -s * 0.008, 0, -0.022, 0.02, 0.044, 0.013, 7, 4);
    oval(eye, 0xffffff, -0.012, 0.018, -0.034, 0.009, 0.009, 0.006, 5, 3);
    const brow = joint(head, s * 0.078, 0.051, -0.162);
    brows.push(brow);
    oval(brow, ink, 0, 0, 0, 0.068, 0.015, 0.013, 7, 4);
    oval(head, milk, s * 0.045, -0.06, -0.148, 0.073, 0.046, 0.054);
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
  oval(flop, milk, 0, -0.174, 0, 0.048, 0.048, 0.048);
  const tail = joint(hip, 0, 0.014, 0.116);
  let link = tail;
  const links: T.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const r = 0.052 - i * 0.003;
    rod(link, [ginger, rust, ginger, rust, ginger, milk][i]!, r, r - 0.002)(v(), v(0, 0, 0.112));
    links.push(link);
    link = joint(link, 0, 0, 0.112);
  }
  oval(link, milk, 0, 0, 0, 0.036, 0.036, 0.037, 6, 4);
  const net = makeNet();
  root.add(net);
  const limbs = [-1, 1].map((s) => ({
    s,
    thigh: rod(root, ginger, 0.078, 0.059),
    shin: rod(root, ginger, 0.061, 0.046),
    knee: oval(root, ginger, 0, 0, 0, 0.061, 0.061, 0.061, 6, 4),
    foot: oval(root, milk, 0, 0, 0, 0.075, 0.049, 0.111),
    upper: rod(root, ginger, 0.056, 0.042),
    lower: rod(root, ginger, 0.044, 0.05),
    elbow: oval(root, ginger, 0, 0, 0, 0.046, 0.046, 0.046, 6, 4),
    paw: oval(root, milk, 0, 0, 0, 0.066, 0.068, 0.069),
  }));
  function pose(clip: string, f: number) {
    const run = clip === "run" ? 1 : 0,
      idle = clip === "idle" ? 1 : 0;
    const a = clip === "swing" ? f - 9 : -9;
    const w = NET.windUpMs * 0.03,
      end = w + NET.swingMs * 0.03;
    const coil = key(a, [0, 0], [w, 1], [w + 3, 0]);
    const hit = key(a, [w + 1, 0], [end - 1, 1], [end + 2, 0.9], [end + 10, 0]);
    const look = idle * key(f, [12, 0], [17, 1], [34, 1], [41, -0.56], [60, -0.56], [70, 0]);
    const blink = key(f, [14, 0], [16, 1], [18, 0], [53, 0], [54, 1], [56, 0]) * idle;
    const t = f / 14,
      step = (t * 2) % 1,
      pump = wave(t + 0.25) * run;
    const breath = wave(f / 90) * (1 - run);
    const lift = run * key(step, [0, 0.012], [0.22, -0.043], [0.48, 0.018], [0.77, 0.071], [1, 0.012]);
    hip.position.set(
      0.085 * coil - 0.095 * hit + 0.021 * pump,
      0.329 + lift - 0.079 * coil - 0.046 * hit,
      0.046 * coil - 0.094 * hit,
    );
    chest.rotation.set(
      -0.085 - 0.34 * run + 0.13 * coil - 0.31 * hit + 0.032 * breath,
      0.16 * pump - 0.69 * coil + 0.81 * hit,
      0.08 * pump - 0.11 * coil + 0.14 * hit,
    );
    chest.scale.y = 1 + 0.025 * breath;
    head.rotation.set(
      0.04 + 0.29 * run + 0.23 * hit - 0.12 * coil,
      0.55 * look - 0.14 * pump + 0.55 * coil - 0.65 * hit,
      -0.19 * look - 0.11 * hit,
    );
    flop.rotation.z = -1.05 - 0.35 * run * wave(2 * t - 0.2) - 0.14 * breath - 0.64 * coil + 0.58 * hit;
    eyes.forEach((e, i) => {
      e.scale.y = (1 - 0.955 * blink) * (0.78 + 0.18 * look - 0.19 * run + 0.21 * coil);
      brows[i]!.rotation.z = (i ? 1 : -1) * (0.21 + 0.21 * run + 0.22 * hit - 0.35 * look);
      brows[i]!.position.y = 0.045 + 0.02 * look * i - 0.011 * run + 0.014 * coil;
      ears[i]!.rotation.x = 0.65 * run + 0.6 * coil + 0.36 * look * i;
    });
    links.forEach((l, i) => {
      l.rotation.x =
        [0.19, -0.18, -0.31, -0.44, -0.48, -0.64][i]! * (1 - 0.64 * run) + 0.12 * wave(f / (run ? 14 : 90) - i * 0.09);
      l.rotation.y = -0.155 + 0.088 * wave(f / (run ? 14 : 90) - i * 0.075) + 0.161 * coil - 0.14 * hit;
    });
    net.rotation.set(
      0.24 + 0.062 * breath + 0.042 * run * wave(t * 2) + 0.315 * coil - 0.194 * hit,
      key(a, [0, -0.23], [w, -1.08], [end, 0.83], [end + 2, 0.84], [end + 10, -0.23]),
      0.19 - 0.48 * coil + 0.27 * hit,
      "YXZ",
    );
    net.userData.net.bagBone.rotation.z =
      0.12 * wave(t - 0.17) * run + 0.52 * key(a, [w, 0], [end, 1], [end + 5, -0.4], [end + 10, 0]);
    root.updateMatrixWorld(true);
    for (const l of limbs) {
      const s = l.s,
        p = (t + (s < 0 ? 0.5 : 0)) % 1;
      // Four frames of stance at 3 m/s, followed by heel lift, knee drive and reach.
      const z =
        p < 4 / 14 ? -0.2 + 1.4 * p : key(p, [4 / 14, 0.2], [0.44, 0.32], [0.75, -0.126], [0.92, -0.252], [1, -0.2]);
      const y = key(p, [0, 0], [4 / 14, 0], [0.5, 0.205], [0.7, 0.16], [0.92, 0.05], [1, 0]);
      const ankle = v(s * (0.116 + 0.035 * (1 - run)), 0.049 + y * run, run * z + 0.052 * s * (1 - run));
      const socket = hip.position.clone().add(v(s * 0.1, 0, 0));
      const axis = ankle.clone().sub(socket);
      const bend = Math.sqrt(Math.max(0.0005, 0.185 ** 2 - axis.lengthSq() / 4));
      const knee = socket
        .clone()
        .lerp(ankle, 0.5)
        .addScaledVector(v(0.18 * s, -axis.z, axis.y).normalize(), bend);
      l.thigh(socket, knee);
      l.shin(knee, ankle);
      l.knee.position.copy(knee);
      const pitch = run * key(p, [0, 0], [4 / 14, 0], [0.49, -1.03], [0.82, 0.31], [1, 0]);
      l.foot.rotation.x = pitch;
      l.foot.position.copy(ankle).add(v(0, 0, -0.038).applyEuler(l.foot.rotation));
      const shoulder = chest.localToWorld(v(s * 0.14, 0.238, 0));
      const paw =
        s > 0
          ? v(
              0.294 + 0.13 * coil - 0.414 * hit,
              0.577 + 0.12 * coil - 0.014 * hit + lift + 0.014 * breath,
              -0.252 + 0.29 * coil - 0.245 * hit - 0.07 * run,
            )
          : shoulder
              .clone()
              .add(
                v(
                  -0.117 - 0.13 * hit,
                  -0.17 + 0.11 * run + 0.17 * hit,
                  -0.145 - 0.246 * pump + 0.44 * hit - 0.14 * coil,
                ),
              );
      const elbow = shoulder
        .clone()
        .lerp(paw, 0.5)
        .add(v(s * 0.078, -0.084, 0.071));
      l.upper(shoulder, elbow);
      l.lower(elbow, paw);
      l.elbow.position.copy(elbow);
      l.paw.position.copy(paw);
      if (s > 0) net.position.copy(paw).add(v(0, 0, 0.105).applyEuler(net.rotation));
    }
  }
  return { root, pose };
}
