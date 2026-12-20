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
import { compileLevel } from "../../shared/level/compile";
import type { InstanceDef, LevelDef, PropDef, ZoneDef } from "../../shared/level/types";
import { QUALITY, type QualityLevel } from "../art/quality";
import { gpuMemory } from "../art/stats";
import { Fxaa } from "../art/post";
import { PROP_SIZE, type PropKind } from "../../shared/constants";
import { loadArt, type ArtPack } from "../art/assets";
import { makeGhost, makeMouse, makeNet, makeSeeker, type CharacterRig, type ClipName } from "../art/characters";
import { ViewPaws } from "../game/view-paws";
import { netSwingPose } from "../game/net";
import { clonePartOf, dressLevel } from "../art/dress";

const q = new URLSearchParams(location.search);
const profile = q.get("profile") === "1";
const mode = profile ? "dressed" : (q.get("mode") ?? "sheet");
const W = Number(q.get("w") ?? (profile ? 844 : 1600));
const H = Number(q.get("h") ?? (profile ? 390 : 1000));

const renderer = new THREE.WebGLRenderer({ antialias: !profile, preserveDrawingBuffer: !profile });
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
    const clips: ClipName[] = [
      "idle",
      "fidget",
      "walk",
      "run",
      "jump",
      "air",
      "land",
      "carry",
      "caught",
      "disguise",
      "reveal",
      "catch",
      "success",
      "emote",
      "float",
      "drift",
      "arrival",
      "prank",
    ];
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
    let last = -1;
    w.__time = (t: number) => {
      for (const c of cells) {
        const rig = c.rig!,
          clip = c.clip!;
        const event = !["idle", "run", "carry", "jump", "walk", "float", "drift"].includes(clip);
        const period = rig.duration(clip) + 0.6;
        if (event && (last < 0 || t % period < last % period)) rig.play(clip);
        rig.update(Math.max(0, last < 0 ? t : t - last), {
          speed: clip === "run" || clip === "drift" ? 3 : clip === "carry" ? 2.25 : clip === "walk" ? 0.8 : 0,
          airborne: clip === "jump",
          carrying: clip === "carry",
        });
      }
      last = t;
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
  if (mode === "netvis") {
    await netOcclusion();
    w.__ready = true;
    return;
  }
  if (mode === "halt") {
    await haltView(pack);
    w.__ready = true;
    return;
  }
  if (mode === "dressed") {
    await dressedRoom(pack);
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
      cells.push(
        cellFor(
          obj,
          `${artId} : ${variant}`,
          `${triangles(pack, artId, variant)} tris, ${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)} m, ${item.variants[variant]!.parts.join(" + ")}`,
          q.get("mouse") !== "0",
        ),
      );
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
      for (const pp of placeItem(
        pack.manifest.items[pc.artId]!,
        v,
        { min: [pos[0] - sx / 2, pos[1], pos[2] - sz / 2], max: [pos[0] + sx / 2, pos[1] + sy, pos[2] + sz / 2] },
        null,
        bounds,
      )) {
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
  const legacy =
    which === "before"
      ? ((await import(/* @vite-ignore */ legacyPath)) as {
          netModel(): THREE.Group;
          netSwingPose(n: THREE.Object3D, ms: number): void;
          makeSeeker(c: number, b: boolean, n: THREE.Group): unknown;
        })
      : null;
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
  const hands = shot === "fp" && !legacy ? new ViewPaws() : null;
  if (hands) {
    net.removeFromParent();
    camera.add(hands.root);
    hands.root.visible = true;
  }
  const settle = (ms: number) => {
    if (cat && !legacy) (cat as unknown as CharacterRig).play("catch");
    // Run the swing clock from -200 ms so the sway spring has a history.
    for (let t = ms - 200; t <= ms; t += 16) {
      if (hands) hands.update(10000 + t, t, false, false, camera.aspect);
      else if (!cat || legacy) pose(net, t < 0 ? -1 : t, 10000 + t);
      if (cat)
        (cat as unknown as { update(dt: number, s: unknown, p?: unknown): void }).update(
          0.016,
          legacy ? (0 as never) : { speed: 0, airborne: false, swingMs: Math.max(t, 0) },
          0 as never,
        );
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

/**
 * How much the first-person net hides (?mode=netvis&which=after|before&quality=low|medium): a mouse
 * stands on the floor right behind the bag at rest; for every 20 ms of a swing, the share of the
 * mouse's pixels still visible with the net drawn, and the share of the screen centre (the middle
 * 10% x 10%, where the seeker aims) the net covers. window.__result has the series and extremes.
 */
async function netOcclusion(): Promise<void> {
  const which = q.get("which") ?? "after";
  const ql = (q.get("quality") ?? "medium") as QualityLevel;
  const qp = QUALITY[ql];
  const legacyPath = "./legacy-net.ts";
  const legacy = which === "before" ? ((await import(/* @vite-ignore */ legacyPath)) as { netModel(): THREE.Group; netSwingPose(n: THREE.Object3D, ms: number): void }) : null;
  const arms = legacy ? null : new ViewPaws();
  const net = legacy ? legacy.netModel() : arms!.root;
  const pose = (ms: number, now: number) => (legacy ? legacy.netSwingPose(net, ms) : arms!.update(now, ms, false, false, W / H));
  const dpr = Math.min(3, qp.maxDpr) * qp.renderScale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  lights(scene);
  const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 60);
  camera.position.set(0, 0.9, 0);
  camera.rotation.set(-0.12, 0, 0);
  if (legacy) {
    net.position.set(0.28, -0.32, -0.1);
    net.scale.setScalar(0.8);
  }
  net.visible = true;
  camera.add(net);
  scene.add(camera);
  pose(-1, 0);
  camera.updateMatrixWorld(true);
  // The bag's middle at rest, and the floor point straight behind it from the eye.
  // (The old net's bag points forward from its hoop; the new one hangs under the hoop.)
  const bagMid = (legacy ? new THREE.Vector3(0, 0, -1.2) : new THREE.Vector3(0, -0.22, -1.1)).applyMatrix4(
    arms ? arms.net.getObjectByName("netPivot")!.matrixWorld : net.matrixWorld,
  );
  const dir = bagMid.clone().sub(camera.position).normalize();
  const tFloor = -camera.position.y / dir.y;
  const mouse = makeMouse(0xff00ff);
  const body = mouse.root.getObjectByName("body") as THREE.SkinnedMesh;
  body.material = new THREE.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false });
  mouse.root.getObjectByName("blob")!.visible = false;
  mouse.root.position.copy(camera.position.clone().addScaledVector(dir, tFloor));
  mouse.root.position.y = 0;
  mouse.update(0.3, { speed: 0, airborne: false });
  scene.add(mouse.root);
  const gl = renderer.getContext();
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const buf = new Uint8Array(size.x * size.y * 4);
  const read = () => {
    gl.readPixels(0, 0, size.x, size.y, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  };
  const magenta = () => {
    read();
    let n = 0;
    // Magenta, or magenta seen through a translucent veil (the old bag): still a readable mouse.
    for (let i = 0; i < buf.length; i += 4) if (buf[i]! > 180 && buf[i + 2]! > 180 && buf[i + 1]! < Math.min(buf[i]!, buf[i + 2]!) * 0.62) n++;
    return n;
  };
  const centre = () => {
    read();
    const x0 = Math.floor(size.x * 0.45),
      x1 = Math.ceil(size.x * 0.55),
      y0 = Math.floor(size.y * 0.45),
      y1 = Math.ceil(size.y * 0.55);
    let n = 0;
    let tot = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * size.x + x) * 4;
        tot++;
        if (buf[i]! + buf[i + 1]! + buf[i + 2]! > 12) n++;
      }
    return n / tot;
  };
  const series: { ms: number; visible: number; centre: number }[] = [];
  let now = 1000;
  for (let ms = -100; ms <= 700; ms += 20) {
    pose(ms, (now += 20));
    net.visible = false;
    mouse.root.visible = true;
    renderer.render(scene, camera);
    const all = magenta();
    net.visible = true;
    renderer.render(scene, camera);
    const seen = magenta();
    mouse.root.visible = false;
    renderer.render(scene, camera);
    const c = centre();
    mouse.root.visible = true;
    series.push({ ms, visible: all ? +(seen / all).toFixed(3) : 1, centre: +c.toFixed(3) });
  }
  pose(-1, (now += 20));
  renderer.render(scene, camera);
  const result = {
    which,
    quality: ql,
    mousePixels: series[0] ? magenta() : 0,
    minVisible: Math.min(...series.map((x) => x.visible)),
    restVisible: series[0]!.visible,
    maxCentre: Math.max(...series.map((x) => x.centre)),
    series,
  };
  (window as unknown as Record<string, unknown>).__result = result;
  title.textContent = `Net occlusion (${which}, ${ql}): mouse behind the bag min ${Math.round(result.minVisible * 100)}% visible, centre covered at most ${Math.round(result.maxCentre * 100)}%`;
}

/** The living room and hall as a LevelDef (as in test/scripts/living-hall-art.test.ts), with props. */
async function livingHallDef(): Promise<LevelDef> {
  type Cluster = { id: string; zone: string; kind: PropKind; n: number; pos: [number, number, number]; artId: string; variants: string[] };
  const L = (await (await fetch("/openspec/changes/redesign-house-level/layout/level-layout.json")).json()) as Omit<LevelDef, "props"> & { props: Cluster[] };
  const Z = ["living", "hall"];
  const zones = L.zones.filter((z) => Z.includes(z.id)).map((z) => ({ ...z, neighbours: z.neighbours.filter((n) => Z.includes(n)) }));
  const onWall = (o: LevelDef["openings"][number]) =>
    zones.some((z) =>
      o.wall === "x"
        ? (o.at === z.rect[0] || o.at === z.rect[2]) && o.span![1] > z.rect[1] && o.span![0] < z.rect[3]
        : (o.at === z.rect[1] || o.at === z.rect[3]) && o.span![1] > z.rect[0] && o.span![0] < z.rect[2],
    );
  const nodes = L.nav.nodes.filter((n) => Z.includes(n.zone));
  const ids = new Set(nodes.map((n) => n.id));
  const props: PropDef[] = [];
  for (const pc of L.props.filter((p) => Z.includes(p.zone))) {
    for (let k = 0; k < pc.n; k++) {
      const stack = pc.kind === "book" && pc.n > 2;
      props.push({
        id: `${pc.id}-${k}`,
        zone: pc.zone,
        kind: pc.kind,
        artId: pc.artId,
        variant: pc.variants[k % pc.variants.length]!,
        pos: stack ? [pc.pos[0], pc.pos[1] + k * 0.4, pc.pos[2]] : [pc.pos[0] + (k - (pc.n - 1) / 2) * 0.3, pc.pos[1], pc.pos[2]],
        yaw: 0,
      });
    }
  }
  return {
    id: "living-hall-preview",
    version: 1,
    formatVersion: 1,
    floors: L.floors,
    tiers: L.tiers,
    zones,
    instances: L.instances.filter((i) => Z.includes(i.zone)),
    openings: L.openings.filter((o) => o.kind === "window" && o.floor === "ground" && o.span && onWall(o)),
    stairs: L.stairs.filter(
      (st) =>
        st.floor === "ground" &&
        zones.some(
          (z) =>
            (st.rect[0] + st.rect[2]) / 2 >= z.rect[0] &&
            (st.rect[0] + st.rect[2]) / 2 <= z.rect[2] &&
            (st.rect[1] + st.rect[3]) / 2 >= z.rect[1] &&
            (st.rect[1] + st.rect[3]) / 2 <= z.rect[3],
        ),
    ),
    props,
    lamps: [],
    spots: L.spots.filter((sp) => Z.includes(sp.zone)),
    nav: { nodes, moves: L.nav.moves.filter((m) => ids.has(m.from) && ids.has(m.to)) },
  };
}

/** Phone views of the dressed rooms (seeker first person). */
const PHONE_VIEWS: Record<string, { eye: [number, number, number]; at: [number, number, number] }> = {
  "living-seeker": { eye: [0.4, 0.9, -1.6], at: [5.5, 0.5, -6.0] },
  "living-seeker-east": { eye: [9.0, 0.9, -1.8], at: [2.0, 0.6, -6.5] },
  "hall-seeker": { eye: [-4.6, 0.9, 3.0], at: [-4.6, 0.6, -0.6] },
};

/**
 * The living room and hall dressed by the game's own dresser (dressLevel: static batches, props,
 * decor, lights, quality settings) with 10 players (9 mice and the seeker's first-person net), at
 * a phone's resolution (844 x 390 CSS px, device pixel ratio 3 capped by the quality), measured
 * with the renderer's counters and the stats overlay's GPU accounting. window.__result has them.
 */
async function dressedRoom(pack: ArtPack): Promise<void> {
  const ql = (q.get("quality") ?? "medium") as QualityLevel;
  const qp = QUALITY[ql];
  const def = await livingHallDef();
  const map = compileLevel(def, "S");
  const parts = dressLevel(def, map, pack, qp);
  const scene = parts.scene;
  const view = PHONE_VIEWS[q.get("view") ?? "living-seeker"]!;
  const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 60);
  camera.position.set(...view.eye);
  camera.lookAt(...view.at);
  const hands = new ViewPaws();
  hands.root.visible = true;
  camera.add(hands.root);
  hands.update(0, -1, false, false, camera.aspect);
  const runners: CharacterRig[] = [];
  scene.add(camera);
  // Nine visible mice spread over both rooms, including three bots.
  const spots: [number, number][] = [
    [2.4, -6.6],
    [4.6, -3.5],
    [6.9, -4.6],
    [1.3, -5.0],
    [8.0, -2.0],
    [5.0, -6.2],
    [-4.9, 1.6],
    [-3.6, 4.4],
    [-5.2, 4.6],
  ];
  spots.forEach(([x, z], i) => {
    const m = parts.kit.mouse([0xe6194b, 0x3cb44b, 0xffe119, 0x4363d8, 0xf58231, 0x911eb4, 0x46f0f0, 0xf032e6, 0xbcf60c][i]!, i % 3 === 0);
    runners.push(m);
    m.root.position.set(x, 0, z);
    m.root.rotation.y = i;
    m.update(0.3, { speed: i % 2 ? 2.5 : 0, airborne: false });
    scene.add(m.root);
  });
  const dpr = Math.min(3, qp.maxDpr) * qp.renderScale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.enabled = qp.shadows !== "none";
  renderer.shadowMap.autoUpdate = qp.shadows === "dynamic";
  renderer.shadowMap.needsUpdate = true;
  renderer.info.autoReset = false;
  const fxaa = qp.aa === "fxaa" ? new Fxaa(renderer, scene, camera) : null;
  const draw = () => (fxaa ? fxaa.draw() : renderer.render(scene, camera));
  draw(); // the static shadow map renders once here
  renderer.info.reset();
  draw();
  const times: number[] = [];
  let peakCalls = 0,
    peakTriangles = 0;
  if (profile) {
    const duration = Math.max(1, Number(q.get("seconds")) || 60) * 1000;
    const start = performance.now();
    let last = start;
    while (last - start < duration + 3000) {
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const dt = Math.max(0.001, (now - last) / 1000);
      if (now - start >= 3000) times.push(now - last);
      last = now;
      const t = Math.max(0, now - start) / 1000;
      const view = PHONE_VIEWS[["living-seeker", "living-seeker-east", "hall-seeker"][Math.floor(t / 5) % 3]!]!;
      camera.position.set(...view.eye);
      camera.lookAt(...view.at);
      hands.update(now, (now - start) % 2200, false, false, camera.aspect);
      runners.forEach((rig, i) => {
        const x = spots[i]![0] + Math.sin(t * 3 + i) * 0.6;
        const speed = Math.abs(rig.root.position.x - x) / dt;
        rig.root.position.x = x;
        rig.update(dt, { speed, world: true, airborne: false, distance: rig.root.position.distanceTo(camera.position) });
      });
      renderer.info.reset();
      draw();
      peakCalls = Math.max(peakCalls, renderer.info.render.calls);
      peakTriangles = Math.max(peakTriangles, renderer.info.render.triangles);
    }
    times.sort((a, b) => a - b);
  }
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const mem = gpuMemory(scene, {
    width: size.x,
    height: size.y,
    samples: qp.aa === "msaa" ? 4 : 1,
    extraTargets: fxaa ? 2 : 0,
    shadowMapSize: renderer.shadowMap.enabled ? qp.shadowMapSize : 0,
  });
  const mb = (b: number) => +(b / (1024 * 1024)).toFixed(2);
  const result = {
    view: profile ? "living / east / hall" : (q.get("view") ?? "living-seeker"),
    ...(profile
      ? {
          textureBytes: mem.textures,
          peakCalls,
          peakTriangles,
          frames: times.length,
          medianMs: times[Math.floor(times.length * 0.5)],
          p95Ms: times[Math.floor(times.length * 0.95)],
          meanMs: times.reduce((a, b) => a + b, 0) / times.length,
          userAgent: navigator.userAgent,
        }
      : {}),
    quality: ql,
    drawingBuffer: `${size.x}x${size.y}`,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    staticTriangles: parts.staticTriangles,
    gpuMB: { textures: mb(mem.textures), geometry: mb(mem.geometry), renderTargets: mb(mem.renderTargets), shadow: mb(mem.shadow), total: mb(mem.total) },
    counts: mem.counts,
  };
  (window as unknown as Record<string, unknown>).__result = result;
  if (profile) {
    title.textContent = JSON.stringify(result);
    title.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;max-width:95vw;background:white;font-size:14px";
    return;
  }
  title.textContent = `Dressed ${result.view}, phone ${ql}: ${result.drawCalls} calls, ${Math.round(result.triangles / 1000)}k tris, GPU ${result.gpuMB.total} MB`;
}

/** Views of the dressed halt, tier S (add-halt-art): seeker eye 0.9 m, mouse eye 0.22 m. */
const HALT_VIEWS: Record<string, { eye: [number, number, number]; at: [number, number, number]; fov?: number; cat?: [number, number, number] }> = {
  "platform-seeker": { eye: [23.2, 0.9, 2.7], at: [10, 0.6, 1.6] },
  "platform-mouse": { eye: [10.2, 0.22, 1.0], at: [14, 0.35, 1.5] },
  "ticket-seeker": { eye: [8.6, 0.9, 11.5], at: [4.2, 0.7, 6.5] },
  "hall-seeker": { eye: [16.6, 0.9, 11.2], at: [11.5, 0.6, 6] },
  "hall-mouse": { eye: [15.6, 0.22, 10.8], at: [13.5, 0.45, 8] },
  "cafe-seeker": { eye: [19.4, 0.9, 10.5], at: [22.5, 0.6, 5.5] },
  "corridor-seeker": { eye: [17.7, 0.9, 13.0], at: [9, 0.4, 13.3] },
  "kitchen-seeker": { eye: [19.0, 0.9, 11.6], at: [22.5, 0.6, 16.5] },
  "ticket-mouse": { eye: [8.4, 0.22, 11.4], at: [4.5, 0.4, 7.5] },
  "cafe-mouse": { eye: [19.0, 0.22, 10.4], at: [22, 0.4, 6] },
  "corridor-mouse": { eye: [17.5, 0.22, 13.2], at: [10, 0.3, 12.6] },
  "kitchen-mouse": { eye: [19.0, 0.22, 12.0], at: [22, 0.5, 16] },
  // Through the ticket hatch from the hall, and along the kitchen pass from the kitchen.
  "hatch-mouse": { eye: [10.0, 0.15, 6.5], at: [6, 0.2, 6.5] },
  "pass-mouse": { eye: [22.9, 0.15, 12.0], at: [22.9, 0.2, 8] },
  // The cat coming down the platform toward a mouse, against the dark track backdrop.
  "platform-cat-dark": { eye: [12.5, 0.22, 3.6], at: [12.8, 0.6, 0.2], cat: [12.9, 1.5, Math.PI] },
  overview: { eye: [13.5, 17, 27], at: [13.5, 0, 8], fov: 45 },
  "overview-north": { eye: [13.5, 15, -11], at: [13.5, 0, 6], fov: 45 },
};

/**
 * The halt dressed by the game's dresser (?mode=halt&view=hall-seeker&quality=medium) with a few
 * mice and the cat for scale, at a phone's resolution by default (844 x 390). The overview hides
 * the ceilings (a cutaway). window.__result has draw calls, triangles and GPU bytes.
 */
async function haltView(pack: ArtPack): Promise<void> {
  const ql = (q.get("quality") ?? "medium") as QualityLevel;
  const qp = QUALITY[ql];
  const { HALT } = await import("../../shared/level/halt");
  const { mapFor } = await import("../../shared/level/levels");
  const parts = dressLevel(HALT, mapFor("halt", "S"), pack, qp);
  const scene = parts.scene;
  const name = q.get("view") ?? "overview";
  const view = HALT_VIEWS[name]!;
  if (name.startsWith("overview")) {
    scene.fog = null; // the cutaway camera is far above the level
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.levelPart) return;
      const pos = (o.geometry as THREE.BufferGeometry).getAttribute("position");
      if (!pos || pos.count < 3) return;
      let all = true;
      for (let i = 0; i < pos.count && all; i++) all = Math.abs(pos.getY(i) - 3) < 1e-3;
      if (all) o.visible = false;
    });
  }
  const put = (rig: CharacterRig, x: number, z: number, yaw: number, y = 0) => {
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    rig.update(0.4, { speed: 0, airborne: false });
    scene.add(rig.root);
  };
  put(parts.kit.mouse(0xe6194b, false), 13.5, 9.6, 2.6, 0.29);
  put(parts.kit.mouse(0x4363d8, true), 14.2, 1.4, -2.2, 0.5);
  put(parts.kit.mouse(0x3cb44b, false), 12.5, 13.2, 1.6, 0.25);
  put(parts.kit.mouse(0xffe119, false), 21.4, 9.0, 0.4);
  put(parts.kit.mouse(0xf58231, false), 5.4, 10.6, 2.0);
  const cat = view.cat ?? [16.4, 6.8, -2.4];
  put(parts.kit.seeker(0xf58231, false, null), cat[0], cat[1], cat[2]);
  const camera = new THREE.PerspectiveCamera(view.fov ?? 70, W / H, 0.03, 80);
  camera.position.set(...view.eye);
  camera.lookAt(...view.at);
  const dpr = Math.min(3, qp.maxDpr) * qp.renderScale;
  renderer.setPixelRatio(q.get("phone") ? dpr : 1);
  renderer.setSize(W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.shadowMap.enabled = qp.shadows !== "none";
  renderer.shadowMap.autoUpdate = qp.shadows === "dynamic";
  renderer.shadowMap.needsUpdate = true;
  renderer.info.autoReset = false;
  const fxaa = qp.aa === "fxaa" ? new Fxaa(renderer, scene, camera) : null;
  const draw = () => (fxaa ? fxaa.draw() : renderer.render(scene, camera));
  draw();
  renderer.info.reset();
  draw();
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const mem = gpuMemory(scene, { width: size.x, height: size.y, samples: qp.aa === "msaa" ? 4 : 1, extraTargets: fxaa ? 2 : 0, shadowMapSize: renderer.shadowMap.enabled ? qp.shadowMapSize : 0 });
  const mb = (b: number) => +(b / (1024 * 1024)).toFixed(2);
  const result = { view: name, quality: ql, drawingBuffer: `${size.x}x${size.y}`, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, gpuMB: { textures: mb(mem.textures), geometry: mb(mem.geometry), renderTargets: mb(mem.renderTargets), shadow: mb(mem.shadow), total: mb(mem.total) } };
  (window as unknown as Record<string, unknown>).__result = result;
  title.textContent = `Halt ${name} (${ql}): ${result.drawCalls} calls, ${Math.round(result.triangles / 1000)}k tris`;
}

void main().catch((e) => {
  title.textContent = String(e);
  (window as unknown as Record<string, unknown>).__ready = true;
});
