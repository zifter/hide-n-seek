// Dev-only art preview (living-hall-art D6): contact sheets, turntables and character clip sheets
// rendered with the game's materials, lights and tone mapping, for review and the PR media.
// Served by the Vite dev server at /art-preview.html (not part of the production build).
//   ?mode=sheet&group=living/      one cell per catalog item and variant whose art id starts with group
//   ?mode=turntable&item=living/sofa&variant=a   window.__frame(k, n) turns the model
//   ?mode=chars                    characters by clip; window.__time(t) poses every clip at time t
//   ?mode=room&view=living-seeker  the living room and hall assembled from the redesigned layout
//                                  (instances, soft decor, prop clusters) at mouse or seeker eye height
import * as THREE from "three";
import { LIVING_HALL_DECOR } from "../../shared/art/decor";
import { backSide, placeItem, type PartBounds } from "../../shared/art/placement";
import type { InstanceDef, ZoneDef } from "../../shared/level/types";
import { PROP_SIZE, type PropKind } from "../../shared/constants";
import { loadArt, type ArtPack } from "../art/assets";
import { makeGhost, makeMouse, makeNet, makeSeeker, type CharacterRig, type ClipName } from "../art/characters";
import { netSwingPose } from "../game/net";
import { clonePartOf } from "../art/dress";

const q = new URLSearchParams(location.search);
const mode = q.get("mode") ?? "sheet";
const W = Number(q.get("w") ?? 1600);
const H = Number(q.get("h") ?? 1000);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setScissorTest(true);
document.body.prepend(renderer.domElement);
const labels = document.getElementById("labels")!;
const title = document.getElementById("title")!;

function lights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x9a7b5c, 1.5));
  const sun = new THREE.DirectionalLight(0xffd59a, 2.4);
  sun.position.set(-3, 5, 4);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbcd0ff, 0.35);
  fill.position.set(4, 2, -3);
  scene.add(fill);
}

/** A soft ground disc with a 10 cm grid for scale. */
function ground(r: number): THREE.Object3D {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshLambertMaterial({ color: 0xe6d6b8 }));
  disc.rotation.x = -Math.PI / 2;
  g.add(disc);
  const grid = new THREE.GridHelper(r * 2, Math.max(2, Math.round(r * 20)), 0xcdb894, 0xd8c6a4);
  grid.position.y = 0.001;
  g.add(grid);
  return g;
}

interface Cell {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Object3D;
  label: string;
  sub: string;
  rig?: CharacterRig;
  clip?: ClipName;
}

/** Frames an object's box from the front-right, a little above (3/4 view). */
function frame(camera: THREE.PerspectiveCamera, box: THREE.Box3, yaw = -0.6, pitch = 0.42, pad = 1.18): void {
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.length() / 2, 0.05) * pad;
  const d = r / Math.sin((camera.fov * Math.PI) / 360);
  camera.position.set(centre.x + Math.sin(yaw) * Math.cos(pitch) * d, centre.y + Math.sin(pitch) * d, centre.z + Math.cos(yaw) * Math.cos(pitch) * d);
  camera.near = d / 50;
  camera.far = d * 10;
  camera.lookAt(centre);
  camera.updateProjectionMatrix();
}

/** An item variant placed at its natural size (props at the gameplay prop size), bottom centre at the origin. */
function placeVariant(pack: ArtPack, artId: string, variant: string): THREE.Object3D {
  const item = pack.manifest.items[artId]!;
  const parts = item.variants[variant]!.parts;
  const bounds = (p: string): PartBounds => pack.manifest.parts[p]!.bounds;
  let min: [number, number, number];
  let max: [number, number, number];
  if (artId.startsWith("prop/")) {
    const [sx, sy, sz] = PROP_SIZE[artId.slice(5) as PropKind];
    min = [-sx / 2, 0, -sz / 2];
    max = [sx / 2, sy, sz / 2];
  } else {
    const b = bounds(parts[0]!);
    const w = b.max[0] - b.min[0];
    const d = b.max[2] - b.min[2];
    min = [-w / 2, b.min[1], -d / 2];
    max = [w / 2, b.max[1], d / 2];
  }
  const g = new THREE.Group();
  for (const pp of placeItem(item, variant, { min, max }, null, bounds)) {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.fromArray(pp.matrix);
    holder.add(clonePartOf(pack, pp.part, false));
    g.add(holder);
  }
  return g;
}

function triangles(pack: ArtPack, artId: string, variant: string): number {
  return pack.manifest.items[artId]!.variants[variant]!.parts.reduce((a, p) => a + (pack.manifest.parts[p]?.triangles ?? 0), 0);
}

function cellFor(obj: THREE.Object3D, label: string, sub: string, scaleMouse: boolean): Cell {
  const scene = new THREE.Scene();
  lights(scene);
  const pivot = new THREE.Group();
  pivot.add(obj);
  scene.add(pivot);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  scene.add(ground(Math.max(size.x, size.z) * 0.75 + 0.1));
  if (scaleMouse) {
    // A mouse for scale (0.36 m tall) beside the item.
    const m = makeMouse(0xe6194b);
    m.root.position.set(box.max.x + 0.2, 0, box.max.z * 0.5);
    m.root.rotation.y = Math.PI - 0.9;
    m.update(0.5, { speed: 0, airborne: false });
    scene.add(m.root);
    box.expandByObject(m.root);
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  frame(camera, box);
  return { scene, camera, pivot, label, sub };
}

function layout(cells: Cell[], cols: number, top = 40): void {
  const rows = Math.ceil(cells.length / cols);
  const cw = W / cols;
  const ch = (H - top) / rows;
  labels.innerHTML = "";
  cells.forEach((c, i) => {
    const x = (i % cols) * cw;
    const y = top + Math.floor(i / cols) * ch;
    c.camera.aspect = cw / ch;
    c.camera.updateProjectionMatrix();
    (c as Cell & { rect: number[] }).rect = [x, H - y - ch, cw, ch];
    const el = document.createElement("div");
    el.className = "lbl";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `${c.label}<small>${c.sub}</small>`;
    labels.appendChild(el);
  });
}

function render(cells: Cell[]): void {
  renderer.setScissorTest(false);
  renderer.setClearColor(0xefe4cf);
  renderer.clear();
  renderer.setScissorTest(true);
  for (const c of cells) {
    const [x, y, w, h] = (c as Cell & { rect: number[] }).rect as [number, number, number, number];
    renderer.setViewport(x + 3, y + 3, w - 6, h - 6);
    renderer.setScissor(x + 3, y + 3, w - 6, h - 6);
    renderer.setClearColor(0xf6eedf);
    renderer.clear();
    renderer.render(c.scene, c.camera);
  }
}

async function main(): Promise<void> {
  const w = window as unknown as Record<string, unknown>;
  if (mode === "chars") {
    const clips: ClipName[] = ["idle", "run", "jump", "carry", "caught", "disguise", "catch"];
    const rigs: [string, () => CharacterRig][] = [
      ["mouse (player red)", () => makeMouse(0xe6194b)],
      ["mouse bot (player blue)", () => makeMouse(0x4363d8, true)],
      ["cat seeker", () => makeSeeker(0xf58231, false, makeNet())],
      ["ghost", () => makeGhost(0x3cb44b)],
    ];
    const cells: Cell[] = [];
    for (const [name, mk] of rigs) {
      for (const clip of clips) {
        const rig = mk();
        if (!rig.clipNames.includes(clip)) continue;
        const scene = new THREE.Scene();
        lights(scene);
        scene.add(ground(name.startsWith("cat") ? 0.9 : 0.35));
        // Characters face -z: turn them to face the camera (front three-quarter view).
        rig.root.rotation.y = Math.PI - 0.75;
        scene.add(rig.root);
        const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
        const tall = name.startsWith("cat") ? 1.25 : 0.45;
        frame(camera, new THREE.Box3(new THREE.Vector3(-tall * 0.45, 0, -tall * 0.45), new THREE.Vector3(tall * 0.45, tall, tall * 0.45)), -0.35, 0.25, 1.0);
        cells.push({ scene, camera, pivot: rig.root, label: `${name}: ${clip}`, sub: `${rig.triangles()} triangles`, rig, clip });
      }
    }
    layout(cells, Number(q.get("cols") ?? 6));
    title.textContent = "Characters by clip (no crouch)";
    w.__time = (t: number) => {
      for (const c of cells) {
        const rig = c.rig!;
        if (["caught", "disguise", "catch"].includes(c.clip!)) {
          const d = rig.duration(c.clip!);
          rig.play(c.clip!);
          rig.update(0.0001, { speed: 0, airborne: false });
          (rig as unknown as { mixer: THREE.AnimationMixer }).mixer.setTime(Math.min(t % (d + 0.6), d));
        } else {
          rig.update(0.0001, { speed: c.clip === "run" ? 3 : 0, airborne: c.clip === "jump", carrying: c.clip === "carry" });
          for (let k = 0; k < 3; k++) rig.update(0.2, { speed: c.clip === "run" ? 3 : 0, airborne: c.clip === "jump", carrying: c.clip === "carry" });
          (rig as unknown as { mixer: THREE.AnimationMixer }).mixer.setTime(t);
        }
      }
      render(cells);
    };
    (w.__time as (t: number) => void)(0.3);
    w.__ready = true;
    return;
  }
  const pack = await loadArt(undefined, "/assets/");
  if (mode === "room") {
    await room(pack);
    w.__ready = true;
    return;
  }
  if (mode === "net") {
    await netShots(pack);
    w.__ready = true;
    return;
  }
  if (mode === "turntable") {
    const artId = q.get("item")!;
    const variant = q.get("variant") ?? "a";
    const cell = cellFor(placeVariant(pack, artId, variant), `${artId} : ${variant}`, `${triangles(pack, artId, variant)} triangles`, q.get("mouse") !== "0");
    layout([cell], 1, 0);
    title.textContent = "";
    w.__frame = (k: number, n: number) => {
      cell.pivot.rotation.y = (k / n) * Math.PI * 2;
      render([cell]);
    };
    (w.__frame as (k: number, n: number) => void)(0, 1);
    w.__ready = true;
    return;
  }
  const group = q.get("group") ?? "living/";
  const groups = group.split(",");
  const cells: Cell[] = [];
  for (const [artId, item] of Object.entries(pack.manifest.items).sort()) {
    if (!groups.some((g) => artId.startsWith(g))) continue;
    for (const variant of Object.keys(item.variants)) {
      const obj = placeVariant(pack, artId, variant);
      const box = new THREE.Box3().setFromObject(obj);
      const s = box.getSize(new THREE.Vector3());
      cells.push(cellFor(obj, `${artId} : ${variant}`, `${triangles(pack, artId, variant)} tris, ${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)} m, ${item.variants[variant]!.parts.join(" + ")}`, q.get("mouse") !== "0"));
    }
  }
  const cols = Number(q.get("cols") ?? Math.ceil(Math.sqrt(cells.length * (W / H))));
  layout(cells, cols);
  title.textContent = `Contact sheet: ${groups.join(", ")} (${cells.length} variants; red mouse 0.36 m for scale)`;
  render(cells);
  w.__ready = true;
}

/** Views of the assembled rooms: eye position and look-at target (world, metres). */
const VIEWS: Record<string, { eye: [number, number, number]; at: [number, number, number]; fov: number }> = {
  "living-seeker": { eye: [0.4, 0.9, -1.4], at: [5.5, 0.5, -6.0], fov: 62 },
  "living-mouse": { eye: [6.6, 0.22, -3.7], at: [2.6, 0.45, -7.4], fov: 70 },
  "living-overview": { eye: [-0.6, 4.6, 1.8], at: [4.8, 0.2, -5.0], fov: 55 },
  "hall-seeker": { eye: [-4.6, 0.9, 3.0], at: [-5.4, 0.5, -0.4], fov: 62 },
  "hall-mouse": { eye: [-3.9, 0.22, 4.2], at: [-5.8, 0.4, 1.2], fov: 72 },
};

async function buildRoom(pack: ArtPack, characters = true): Promise<THREE.Scene> {
  const layout = (await (await fetch("/openspec/changes/redesign-house-level/layout/level-layout.json")).json()) as {
    zones: ZoneDef[];
    instances: InstanceDef[];
    props: { id: string; zone: string; kind: PropKind; n: number; pos: [number, number, number]; artId: string; variants: string[] }[];
  };
  const zones = ["living", "hall"];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2420);
  scene.fog = new THREE.Fog(0xe9dcc4, 14, 34);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x9a7b5c, 1.5));
  const sun = new THREE.DirectionalLight(0xffd59a, 2.4);
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const bounds = (p: string): PartBounds => pack.manifest.parts[p]!.bounds;
  for (const z of layout.zones.filter((zz) => zones.includes(zz.id))) {
    const [x0, z0, x1, z1] = z.rect;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshLambertMaterial({ color: z.id === "hall" ? 0xb98a5a : 0xc99a66 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    scene.add(floor);
    // Back walls (north and west) with a skirting board; open towards the camera.
    for (const [cx, cz, w, d] of [
      [(x0 + x1) / 2, z0 - 0.05, x1 - x0, 0.1],
      [x0 - 0.05, (z0 + z1) / 2, 0.1, z1 - z0],
    ] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, d), new THREE.MeshLambertMaterial({ color: z.id === "hall" ? 0xe9d9b6 : 0xf1e2c2 }));
      wall.position.set(cx, 1.4, cz);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.12, d + 0.02), new THREE.MeshLambertMaterial({ color: 0x7a5232 }));
      skirt.position.set(cx, 0.06, cz);
      scene.add(wall, skirt);
    }
  }
  const put = (inst: InstanceDef) => {
    const item = pack.manifest.items[inst.artId];
    const z = layout.zones.find((zz) => zz.id === inst.zone)!;
    if (!item) return;
    const box = { min: [inst.rect[0], inst.y[0], inst.rect[1]] as [number, number, number], max: [inst.rect[2], inst.y[1], inst.rect[3]] as [number, number, number] };
    for (const pp of placeItem(item, inst.variant, box, backSide(inst.rect, z.rect), bounds)) {
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      holder.matrix.fromArray(pp.matrix);
      holder.add(clonePartOf(pack, pp.part, false));
      scene.add(holder);
    }
  };
  for (const inst of layout.instances.filter((i) => zones.includes(i.zone))) put(inst);
  for (const d of LIVING_HALL_DECOR) put(d);
  // Disguise prop clusters: n props around the cluster point, 0.5 m apart, cycling variants.
  for (const pc of layout.props.filter((p) => zones.includes(p.zone))) {
    for (let k = 0; k < pc.n; k++) {
      const [sx, sy, sz] = PROP_SIZE[pc.kind];
      const v = pc.variants[k % pc.variants.length]!;
      const off = (k - (pc.n - 1) / 2) * 0.3;
      const pos: [number, number, number] = pc.kind === "book" && pc.n > 2 ? [pc.pos[0], pc.pos[1] + k * 0.4, pc.pos[2]] : [pc.pos[0] + off, pc.pos[1], pc.pos[2]];
      for (const pp of placeItem(pack.manifest.items[pc.artId]!, v, { min: [pos[0] - sx / 2, pos[1], pos[2] - sz / 2], max: [pos[0] + sx / 2, pos[1] + sy, pos[2] + sz / 2] }, null, bounds)) {
        const holder = new THREE.Group();
        holder.matrixAutoUpdate = false;
        holder.matrix.fromArray(pp.matrix);
        holder.add(clonePartOf(pack, pp.part, false));
        scene.add(holder);
      }
    }
  }
  // Characters for scale and mood: a mouse by the hearth, a cat in the doorway.
  const m = makeMouse(0xe6194b);
  m.root.position.set(2.4, 0.1, -6.9);
  m.root.rotation.y = Math.PI;
  m.update(0.4, { speed: 0, airborne: false });
  const cat = makeSeeker(0xf58231, false, makeNet());
  cat.root.position.set(-0.4, 0, -1.6);
  cat.root.rotation.y = 0.9;
  cat.update(0.4, { speed: 0, airborne: false });
  const m2 = makeMouse(0x4363d8, true);
  m2.root.position.set(-5.2, 0, 2.2);
  m2.root.rotation.y = -0.5;
  m2.update(0.4, { speed: 0, airborne: false });
  if (characters) scene.add(m.root, cat.root, m2.root);
  return scene;
}

async function room(pack: ArtPack): Promise<void> {
  const scene = await buildRoom(pack);
  const view = VIEWS[q.get("view") ?? "living-overview"]!;
  const camera = new THREE.PerspectiveCamera(view.fov, W / H, 0.03, 60);
  camera.position.set(...view.eye);
  camera.lookAt(...view.at);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.render(scene, camera);
  title.textContent = `Mock-up: ${q.get("view") ?? "living-overview"} (layout of redesign-house-level, art of living-hall-art)`;
}

/**
 * Net review shots (?mode=net&which=after|before&shot=closeup|cat|fp|far&quality=low|medium):
 * window.__time(ms) poses the swing at ms since its start (negative = at rest).
 */
async function netShots(pack: ArtPack): Promise<void> {
  const which = q.get("which") ?? "after";
  const shot = q.get("shot") ?? "closeup";
  const quality = q.get("quality") ?? "medium";
  // "before" renders need a local, uncommitted copy of the previous net and cat at
  // src/client/dev/legacy-net.ts (exports netModel, netSwingPose, makeSeeker).
  const legacyPath = "./legacy-net.ts";
  const legacy = which === "before" ? ((await import(/* @vite-ignore */ legacyPath)) as { netModel(): THREE.Group; netSwingPose(n: THREE.Object3D, ms: number): void; makeSeeker(c: number, b: boolean, n: THREE.Group): unknown }) : null;
  const mkNet = () => (legacy ? (legacy.netModel() as THREE.Group) : makeNet());
  const pose = (n: THREE.Object3D, ms: number, now: number) => (legacy ? legacy.netSwingPose(n, ms) : netSwingPose(n, ms, now));
  const mkCat = (net: THREE.Group) => (legacy ? legacy.makeSeeker(0xf58231, false, net) : makeSeeker(0xf58231, false, net));
  const scale = quality === "low" ? 0.75 : 1;
  renderer.setPixelRatio(scale);
  renderer.setSize(W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let net: THREE.Group;
  let cat: { root: THREE.Object3D; update: (...a: never[]) => void } | null = null;
  if (shot === "closeup") {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6eedf);
    lights(scene);
    scene.add(ground(0.9));
    net = mkNet();
    net.position.set(0.55, 0.75, 0.3);
    net.rotation.set(0.15, 0.4, 0);
    scene.add(net);
    camera = new THREE.PerspectiveCamera(35, W / H, 0.01, 50);
    camera.position.set(0.9, 1.25, 1.05);
    camera.lookAt(-0.05, 0.55, -0.35);
  } else if (shot === "cat") {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6eedf);
    lights(scene);
    scene.add(ground(1.6));
    net = mkNet();
    const c = mkCat(net) as unknown as CharacterRig;
    c.root.rotation.y = Math.PI + 0.6;
    scene.add(c.root);
    cat = c as never;
    camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 50);
    camera.position.set(-1.9, 1.4, 2.2);
    camera.lookAt(0.45, 0.55, 0.45);
  } else {
    scene = await buildRoom(pack, false);
    net = mkNet();
    camera = new THREE.PerspectiveCamera(shot === "fp" ? 70 : 50, W / H, 0.03, 60);
    if (shot === "fp") {
      // First person on a phone, as in game.ts: the net hangs off the camera at the lower right.
      camera.position.set(1.2, 0.9, -2.2);
      camera.lookAt(3.2, 0.25, -6.4);
      net.position.set(0.28, -0.32, -0.1);
      net.scale.setScalar(0.8);
      camera.add(net);
      scene.add(camera);
    } else {
      // Third person from 8 m: the cat with the net in the living room.
      const c = mkCat(net) as unknown as CharacterRig;
      c.root.position.set(2.2, 0, -5.6);
      // Side-on to the camera, 8 m away, so the net's silhouette shows.
      c.root.rotation.y = -0.33;
      scene.add(c.root);
      cat = c as never;
      camera.position.set(9.7, 0.9, -3.7);
      camera.lookAt(2.2, 0.5, -5.6);
      camera.fov = 40;
      camera.updateProjectionMatrix();
    }
  }
  const settle = (ms: number) => {
    // Run the swing clock from -200 ms so the sway spring has a history.
    for (let t = ms - 200; t <= ms; t += 16) {
      pose(net, t < 0 ? -1 : t, 10000 + t);
      if (cat) (cat as unknown as { update(dt: number, s: unknown, p?: unknown): void }).update(0.016, legacy ? (0 as never) : { speed: 0, airborne: false }, 0 as never);
    }
  };
  if (cat && !legacy) (cat as unknown as CharacterRig).update(0.3, { speed: 0, airborne: false });
  if (cat && legacy) (cat as unknown as { update(dt: number, s: number, p: number): void }).update(0.3, 0, 0);
  title.textContent = `${which === "before" ? "Before (main)" : "After"}: net ${shot}${shot === "fp" || shot === "far" ? `, phone ${quality}` : ""}`;
  (window as unknown as Record<string, unknown>).__time = (ms: number) => {
    settle(ms);
    renderer.render(scene, camera);
  };
  ((window as unknown as Record<string, unknown>).__time as (ms: number) => void)(-1);
}

void main().catch((e) => {
  title.textContent = String(e);
  (window as unknown as Record<string, unknown>).__ready = true;
});
