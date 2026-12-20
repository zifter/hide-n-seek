// Dressing a compiled level with the art pack (rich-house-art D4, D5): architecture panels with
// baked AO, the level's instances placed from the catalog and merged per material (static batch),
// interactive props, doors and lamps kept separate for pranks, the mouse hole, warm late-afternoon
// light through the window with a static shadow map, a lamp pool, fog.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { archPanels, stairDrawBoxes } from "../../shared/art/arch";
import { decorFor } from "../../shared/art/decor";
import { backSide, instanceBack, doorArt, fitMatrix, placeItem, type Mat4, type PartBounds } from "../../shared/art/placement";
import { PROP_SIZE, type PropKind } from "../../shared/constants";
import { instanceBoxes } from "../../shared/level/compile";
import type { LevelDef } from "../../shared/level/types";
import type { GameMap, Vec3 } from "../../shared/map";
import type { SceneParts } from "../game/scene";
import type { ArtPack } from "./assets";
import { makeNet } from "../game/net";
import type { CharacterRig } from "./characters";
import * as prime from "./characters";
import * as legacy from "./legacy-characters";
import type { QualityParams } from "./quality";
import { beltOffset, lampFor, lightingFor, nearestLights, pointLightCandidates, surfacesFor } from "./moods";
import { beltTexture, ceilingTextureFor, floorTextureFor, wallTextureFor } from "./halt-textures";

export interface AvatarKit {
  mouse(color: number, bot: boolean): CharacterRig;
  /** The cat seeker; with `net` null it gets the art net (makeNet). */
  seeker(color: number, bot: boolean, net: THREE.Group | null): CharacterRig;
  ghost(color: number, bot: boolean): CharacterRig;
  /** The same model, variant, scale and material as a real prop of that kind (D7). */
  prop(kind: PropKind, variant: string): THREE.Object3D;
  cheese(): THREE.Object3D;
}

export interface DressedParts extends SceneParts {
  kit: AvatarKit;
  sun: THREE.DirectionalLight;
  /** Decor-only objects culled beyond the quality's clutter distance. */
  decor: THREE.Object3D[];
  /** Triangles in the static batch (for the stats overlay). */
  staticTriangles: number;
  /** Collision boxes drawn as placeholders for furniture the art does not cover yet. */
  placeholders: number;
}

const matCache = new Map<string, THREE.Material>();
const whiteCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** The art's material for a source material: Lambert on Low/Medium, Standard on High; vertex colors carry the AO. */
function convert(src: THREE.Material, high: boolean): THREE.Material {
  const key = `${src.uuid}|${high}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const s = src as THREE.MeshStandardMaterial;
  let m: THREE.Material;
  if (s.emissive && s.emissive.getHex() !== 0) m = new THREE.MeshBasicMaterial({ color: 0xfff1c4 });
  else if (high) m = new THREE.MeshStandardMaterial({ map: s.map ?? null, color: s.color?.clone() ?? new THREE.Color(1, 1, 1), roughness: 0.85, metalness: 0, vertexColors: true });
  else m = new THREE.MeshLambertMaterial({ map: s.map ?? null, color: s.color?.clone() ?? new THREE.Color(1, 1, 1), vertexColors: true });
  m.name = src.name;
  matCache.set(key, m);
  return m;
}

/** Float copies of every attribute (quantized glTF attributes cannot be merged or transformed). */
function floatGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const a = attr as THREE.BufferAttribute;
    const arr = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  if (g.index) out.setIndex(Array.from(g.index.array as ArrayLike<number>));
  return out;
}

/** Applies baked AO (0-255) to a geometry's vertex colors (multiplying existing colors). */
function applyAo(g: THREE.BufferGeometry, ao: Uint8Array | null): void {
  const n = g.getAttribute("position").count;
  const old = g.getAttribute("color") as THREE.BufferAttribute | undefined;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = ao ? ao[i]! / 255 : 1;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = (old ? old.getComponent(i, k) : 1) * a;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

function meshesInOrder(o: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => {
    if (x instanceof THREE.Mesh) out.push(x);
  });
  return out;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Honey wood planks, 2 m tile. */
function woodTexture(): THREE.Texture {
  return canvasTexture(256, 256, (ctx) => {
    const tones = ["#b98352", "#c48d5a", "#ae7a4b", "#bf8a57"];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = tones[i % 4]!;
      ctx.fillRect(0, i * 32, 256, 32);
      ctx.fillStyle = "rgba(60,35,15,0.55)";
      ctx.fillRect(0, i * 32, 256, 2);
      ctx.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32);
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = "rgba(90,55,25,0.12)";
        ctx.fillRect((k * 53 + i * 31) % 256, i * 32 + 8 + (k % 3) * 6, 40, 1);
      }
    }
  });
}

/** Wall: sage wainscot to 0.9 m, a rail, cream wallpaper with small sprigs above. 1 m x 2.8 m tile. */
function wallTexture(): THREE.Texture {
  return canvasTexture(128, 358, (ctx) => {
    const H = 358;
    const y = (m: number) => H - (m / 2.8) * H;
    ctx.fillStyle = "#f1e4c8";
    ctx.fillRect(0, 0, 128, H);
    ctx.fillStyle = "rgba(140,160,120,0.35)";
    for (let r = 0; r < 12; r++) for (let c = 0; c < 4; c++) ctx.fillRect(c * 32 + (r % 2) * 16 + 6, r * 22 + 4, 4, 7);
    ctx.fillStyle = "#9db08c";
    ctx.fillRect(0, y(0.9), 128, H - y(0.9));
    ctx.fillStyle = "rgba(60,80,50,0.25)";
    for (let c = 0; c < 4; c++) ctx.fillRect(c * 32, y(0.9), 2, H - y(0.9));
    ctx.fillStyle = "#e9dbbd";
    ctx.fillRect(0, y(0.95), 128, y(0.9) - y(0.95));
    ctx.fillStyle = "#7a5a3a";
    ctx.fillRect(0, y(0.1), 128, H - y(0.1));
  });
}

function radial(inner: string, outer: string): THREE.Texture {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Highest collider top under (x, z) below `y`. */
function surfaceBelow(map: GameMap, x: number, z: number, y: number): number {
  let best = map.bounds.min[1];
  for (const b of map.boxes) if (b.max[1] <= y && x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2] && b.max[1] > best) best = b.max[1];
  return best;
}

/** A clone of an art part with the art's materials (vertex colors carry the AO). */
export function clonePartOf(pack: Pick<ArtPack, "parts">, part: string, high: boolean): THREE.Object3D {
  const src = pack.parts.get(part);
  if (!src) throw new Error(`art: no part ${part}`);
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  c.scale.set(1, 1, 1);
  c.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.material = convert(o.material as THREE.Material, high);
    // Materials use vertex colors (the AO channel): give uncolored geometry white colors once.
    const g = o.geometry as THREE.BufferGeometry;
    if (!g.getAttribute("color")) {
      let w = whiteCache.get(g);
      if (!w) {
        w = floatGeometry(g);
        applyAo(w, null);
        whiteCache.set(g, w);
      }
      o.geometry = w;
    }
  });
  return c;
}

/**
 * A disguise prop model of a kind and variant at the gameplay prop size, bottom centre at the
 * origin. Real props and disguises both use this, so they share model, variant, scale and
 * material (rich-house-art D7); a disguise only adds the flaw.
 */
export function makePropModel(pack: Pick<ArtPack, "parts" | "manifest">, kind: PropKind, variant: string, high: boolean, castShadow = false): THREE.Object3D {
  const item = pack.manifest.items[`prop/${kind}`];
  const [sx, sy, sz] = PROP_SIZE[kind];
  const g = new THREE.Group();
  g.name = `prop:${kind}:${variant}`;
  if (!item) return g;
  const parts = placeItem(item, variant, { min: [-sx / 2, 0, -sz / 2], max: [sx / 2, sy, sz / 2] }, null, (part) => pack.manifest.parts[part]!.bounds);
  for (const pp of parts) {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.fromArray(pp.matrix);
    const obj = clonePartOf(pack, pp.part, high);
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = castShadow;
    });
    holder.add(obj);
    g.add(holder);
  }
  return g;
}

export function dressLevel(def: LevelDef, map: GameMap, pack: ArtPack, q: QualityParams, legacyCharacters = false): DressedParts {
  const high = q.standardMaterials;
  const scene = new THREE.Scene();
  // Lighting by the zones' moods: the house's late afternoon, or night for the halt (add-halt-art).
  const lit = lightingFor(def.zones.map((z) => z.mood));
  scene.background = new THREE.Color(lit.background);
  scene.fog = new THREE.Fog(lit.fog.color, lit.fog.near, lit.fog.far);
  const bounds = (part: string): PartBounds => {
    const b = pack.manifest.parts[part];
    if (!b) throw new Error(`art: no part ${part}`);
    return b.bounds;
  };
  const clonePart = (part: string): THREE.Object3D => clonePartOf(pack, part, high);
  const place = (obj: THREE.Object3D, m: Mat4) => {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.fromArray(m);
    holder.add(obj);
    return holder;
  };

  // ---- Lights ----------------------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(lit.hemi.sky, lit.hemi.ground, lit.hemi.intensity));
  const zone = def.zones[0]!;
  const win = def.openings.find((o) => o.kind === "window" && o.span && o.at !== undefined);
  const sun = new THREE.DirectionalLight(lit.key.color, lit.key.intensity);
  const wx = win ? (win.span![0] + win.span![1]) / 2 : (zone.rect[0] + zone.rect[2]) / 2;
  const wz = win?.at ?? zone.rect[1];
  sun.position.set(wx - 2.5, 4.2, wz - 3.2);
  sun.target.position.set(wx + 0.5, 0, wz + 3.6);
  scene.add(sun, sun.target);
  if (q.shadows !== "none") {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    const cam = sun.shadow.camera;
    cam.left = -7;
    cam.right = 7;
    cam.top = 7;
    cam.bottom = -7;
    cam.near = 0.5;
    cam.far = 16;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
  }
  if (lit.night) {
    // The moon lights the whole level from the north-west, high: its shadow camera covers every
    // zone (a level without windows has no sun patch to frame).
    const xs = def.zones.flatMap((z) => [z.rect[0], z.rect[2]]);
    const zs = def.zones.flatMap((z) => [z.rect[1], z.rect[3]]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + 2;
    sun.position.set(cx - 6, 14, cz - 9);
    sun.target.position.set(cx, 0, cz);
    const cam = sun.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 1;
    cam.far = 40;
  }
  const fill = new THREE.DirectionalLight(lit.fill.color, lit.fill.intensity);
  fill.position.set(zone.rect[2] + 3, 3, zone.rect[3] + 2);
  scene.add(fill);

  // ---- Architecture -------------------------------------------------------------------------------
  const wood = woodTexture();
  wood.repeat.set(0.5, 0.5);
  const wallTex = wallTexture();
  wallTex.repeat.set(1, 1 / 2.8);
  const mk = (map2: THREE.Texture | null, color: number) => (high ? new THREE.MeshStandardMaterial({ map: map2, color, roughness: 0.9, metalness: 0, vertexColors: true }) : new THREE.MeshLambertMaterial({ map: map2, color, vertexColors: true }));
  const floorMat = mk(wood, 0xffffff);
  const wallMat = mk(wallTex, 0xffffff);
  const ceilMat = mk(null, 0xfffaf0);
  // Zone surfaces by mood (the house keeps its wallpaper and planks; add-halt-art).
  const moodOf = new Map(def.zones.map((z) => [z.id, z.mood]));
  const surfMats = new Map<string, THREE.Material>();
  const surfMat = (key: string, tex: () => THREE.Texture) => surfMats.get(key) ?? surfMats.set(key, mk(tex(), 0xffffff)).get(key)!;
  const panelMat = (id: string, kind: string): THREE.Material => {
    const sf = surfacesFor(moodOf.get(id.split(":")[0]!), id);
    if (kind === "floor") return sf.floor === "wood" ? floorMat : surfMat(`f:${sf.floor}`, () => floorTextureFor(sf.floor as "flags" | "quarry"));
    if (kind === "wall") return sf.wall === "house" ? wallMat : surfMat(`w:${sf.wall}`, () => wallTextureFor(sf.wall as Exclude<typeof sf.wall, "house">));
    return sf.ceiling === "plaster" ? ceilMat : surfMat(`c:${sf.ceiling}`, () => ceilingTextureFor("canopy"));
  };
  for (const panel of archPanels(def, map)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(panel.positions.flat(), 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(panel.positions.flatMap(() => panel.normal), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(panel.uvs.flatMap(([u, v]) => [u, panel.kind === "wall" ? v : v]), 2));
    g.setIndex(panel.indices);
    const e = pack.manifest.ao.panels[panel.id];
    applyAo(g, e && e.count === panel.positions.length ? pack.ao.subarray(e.offset, e.offset + e.count) : null);
    const m = new THREE.Mesh(g, panelMat(panel.id, panel.kind));
    m.receiveShadow = true;
    m.castShadow = panel.kind !== "floor";
    m.matrixAutoUpdate = false;
    m.userData.levelPart = true;
    scene.add(m);
  }
  // Window: frame, glass and the evening garden behind it.
  if (win && win.span && win.at !== undefined) {
    const [a, b] = win.span;
    const sill = win.sill ?? 0.95;
    const top = win.top ?? 2.2;
    const frameMat = mk(null, 0xf6f1e6);
    const g = new THREE.Group();
    const bar = (x0: number, y0: number, x1: number, y1: number, d = 0.22) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), frameMat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, win.at!);
      m.castShadow = true;
      applyAo(m.geometry, null);
      g.add(m);
    };
    bar(a - 0.06, sill - 0.06, b + 0.06, sill); // sill
    bar(a - 0.06, top, b + 0.06, top + 0.06);
    bar(a - 0.06, sill, a, top);
    bar(b, sill, b + 0.06, top);
    bar((a + b) / 2 - 0.025, sill, (a + b) / 2 + 0.025, top, 0.06);
    bar(a, (sill + top) / 2 - 0.025, b, (sill + top) / 2 + 0.025, 0.06);
    const sky = canvasTexture(64, 128, (ctx) => {
      const gr = ctx.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, "#f7c98a");
      gr.addColorStop(0.55, "#f9e2b3");
      gr.addColorStop(0.56, "#7f9a5c");
      gr.addColorStop(1, "#56703f");
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 64, 128);
    });
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(b - a + 1.5, top - sill + 1.2), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
    outside.position.set((a + b) / 2, (sill + top) / 2, win.at - 0.8);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(b - a, top - sill), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.12, depthWrite: false }));
    glass.position.set((a + b) / 2, (sill + top) / 2, win.at);
    g.add(outside, glass);
    g.traverse((o) => (o.userData.levelPart = true));
    scene.add(g);
  }

  // ---- Instances (static batch) ---------------------------------------------------------------------
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const decorObjs: THREE.Object3D[] = [];
  let staticTriangles = 0;
  const addStatic = (obj: THREE.Object3D, aoKey: string | null) => {
    obj.updateMatrixWorld(true);
    const meshes = meshesInOrder(obj);
    const e = aoKey ? pack.manifest.ao.items[aoKey] : undefined;
    const total = meshes.reduce((n, m) => n + (m.geometry as THREE.BufferGeometry).getAttribute("position").count, 0);
    let off = e && e.count === total ? e.offset : -1;
    for (const m of meshes) {
      const g = floatGeometry(m.geometry as THREE.BufferGeometry);
      const n = g.getAttribute("position").count;
      applyAo(g, off >= 0 ? pack.ao.subarray(off, off + n) : null);
      if (off >= 0) off += n;
      g.applyMatrix4(m.matrixWorld);
      if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) g.deleteAttribute(k);
      const mat = m.material as THREE.Material;
      (batches.get(mat) ?? batches.set(mat, []).get(mat)!).push(g.index ? g.toNonIndexed() : g);
      staticTriangles += n / 3;
    }
  };
  const zoneOf = new Map(def.zones.map((z) => [z.id, z]));
  // Furniture the art does not cover yet is drawn as its own collision boxes in a painted-wood
  // placeholder color (default-grandma-house D2): never an invisible collider.
  const placeholderMat = mk(null, 0xb08d6c);
  const stairMat = mk(wood, 0xc9a27a);
  let placeholders = 0;
  // Stairs: the compiled step boxes (and boxed stairwells), drawn in floor wood.
  for (const b of stairDrawBoxes(map)) {
    const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    if (size.some((d) => d <= 1e-4)) continue;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), stairMat);
    mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    addStatic(mesh, null);
  }
  for (const inst of def.instances) {
    const z = zoneOf.get(inst.zone);
    if (!z || pack.manifest.items[inst.artId]) continue;
    const fy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    for (const b of instanceBoxes(inst, fy, z.rect)) {
      const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
      if (size.some((d) => d <= 1e-4)) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), placeholderMat);
      mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      addStatic(mesh, null);
      placeholders++;
    }
  }
  for (const inst of def.instances) {
    const item = pack.manifest.items[inst.artId];
    const z = zoneOf.get(inst.zone);
    if (!item || !z) continue;
    const fy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    const box = { min: [inst.rect[0], fy + inst.y[0], inst.rect[1]] as Vec3, max: [inst.rect[2], fy + inst.y[1], inst.rect[3]] as Vec3 };
    placeItem(item, inst.variant, box, instanceBack(inst, z.rect), bounds).forEach((pp, k) => addStatic(place(clonePart(pp.part), pp.matrix), `${inst.id}#${k}`));
  }
  // Moving belts (add-halt-art): a slatted surface with chevrons on the belt's top, scrolling at
  // its surface velocity. Its own mesh (one draw call per belt), not part of the static batch.
  for (const inst of def.instances) {
    if (!inst.surface || inst.shape !== "block") continue;
    const z = zoneOf.get(inst.zone);
    if (!z) continue;
    const fy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    const [vx] = inst.surface;
    const tile = 0.5;
    const w = inst.rect[2] - inst.rect[0] - 0.08;
    const d = inst.rect[3] - inst.rect[1] - 0.1;
    const tex = beltTexture(vx < 0 ? -1 : 1).clone();
    tex.repeat.set(w / tile, 1);
    tex.needsUpdate = true;
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: tex }));
    belt.rotation.x = -Math.PI / 2;
    belt.position.set((inst.rect[0] + inst.rect[2]) / 2, fy + inst.y[1] + 0.004, (inst.rect[1] + inst.rect[3]) / 2);
    belt.name = `belt:${inst.id}`;
    belt.userData.levelPart = true;
    belt.onBeforeRender = () => {
      tex.offset.x = beltOffset(vx, performance.now() / 1000, tile);
    };
    scene.add(belt);
  }
  // Soft decor of every zone present in the level (zones not compiled are skipped below).
  for (const inst of decorFor(def.id)) {
    const item = pack.manifest.items[inst.artId];
    const z = zoneOf.get(inst.zone);
    if (!item || !z) continue;
    const dfy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    const box = { min: [inst.rect[0], dfy + inst.y[0], inst.rect[1]] as Vec3, max: [inst.rect[2], dfy + inst.y[1], inst.rect[3]] as Vec3 };
    for (const pp of placeItem(item, inst.variant, box, backSide(inst.rect, z.rect), bounds)) {
      const obj = place(clonePart(pp.part), pp.matrix);
      obj.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const g = floatGeometry(o.geometry as THREE.BufferGeometry);
          applyAo(g, null);
          o.geometry = g;
          o.receiveShadow = true;
        }
      });
      obj.userData.levelPart = true;
      obj.userData.decor = true;
      scene.add(obj);
      decorObjs.push(obj);
    }
  }
  for (const [mat, geos] of batches) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.userData.levelPart = true;
    scene.add(m);
  }

  // ---- Interactive: props, doors, lamps, holes ---------------------------------------------------------
  const propModel = (kind: PropKind, variant: string): THREE.Object3D => makePropModel(pack, kind, variant, high, q.shadows === "dynamic");
  const props = new Map<string, THREE.Object3D>();
  for (const p of map.props) {
    const pivot = new THREE.Group();
    pivot.position.set(p.pos[0], p.pos[1], p.pos[2]);
    pivot.rotation.y = p.yaw;
    const wobble = new THREE.Group();
    wobble.add(propModel(p.kind, p.variant ?? "a"));
    pivot.add(wobble);
    pivot.userData.levelPart = true;
    scene.add(pivot);
    props.set(p.id, pivot);
  }
  const doors = new Map<string, THREE.Object3D>();
  const doorItem = pack.manifest.items["door"];
  for (const d of map.doors) {
    const hinge = new THREE.Group();
    const pose = doorArt(d);
    hinge.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    hinge.rotation.y = pose.yaw;
    if (doorItem) for (const pp of placeItem(doorItem, "a", { min: [0, 0, -0.05], max: [d.width, d.height, 0.05] }, null, bounds)) hinge.add(place(clonePart(pp.part), pp.matrix));
    hinge.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const fg = floatGeometry(o.geometry as THREE.BufferGeometry);
        applyAo(fg, null);
        o.geometry = fg;
        o.castShadow = true;
      }
    });
    hinge.userData.levelPart = true;
    scene.add(hinge);
    doors.set(d.id, hinge);
  }
  const lamps = new Map<string, { mesh: THREE.Mesh; light: THREE.Object3D | null; level?: number }>();
  const lampDefs = new Map(def.lamps.map((l) => [l.id, l]));
  const pools = new Map<string, THREE.Texture>();
  // Hangers from each fixture's top to its zone's ceiling (one merged mesh), and the candidates for
  // real point lights: at most one per zone (its first lamp).
  const hangers: THREE.BufferGeometry[] = [];
  const allPoints: { id: string; zone: string; pos: [number, number, number]; color: number }[] = [];
  for (const l of map.lamps) {
    // The lamp's own art when the catalog has a ceiling lamp for its art id, else the pendant.
    const ld = lampDefs.get(l.id);
    const own = ld ? pack.manifest.items[ld.artId] : undefined;
    const lampItem = own?.mount === "ceiling" ? own : pack.manifest.items["lamp/kitchen"];
    const style = lampFor(ld ? moodOf.get(ld.zone) : undefined);
    const rgb = style.rgb.join(",");
    const poolTex = pools.get(rgb) ?? pools.set(rgb, radial(`rgba(${rgb},${style.alpha})`, `rgba(${rgb},0)`)).get(rgb)!;
    const ceiling = l.pos[1] + 0.2;
    const lz = ld ? zoneOf.get(ld.zone) : undefined;
    const lf = lz ? def.floors.find((f) => f.id === lz.floor) : undefined;
    const roomCeiling = lf ? lf.y + lf.ceiling : ceiling;
    if (own?.mount === "ceiling" && roomCeiling - ceiling > 0.01) {
      hangers.push(new THREE.CylinderGeometry(0.009, 0.009, roomCeiling - ceiling, 6, 1, true).translate(l.pos[0], (ceiling + roomCeiling) / 2, l.pos[2]));
    }
    const g = new THREE.Group();
    let bulb: THREE.Mesh | null = null;
    if (lampItem) {
      const b = bounds(lampItem.variants.a!.parts[0]!);
      const h = b.max[1] - b.min[1];
      const w = b.max[0] - b.min[0];
      for (const pp of placeItem(lampItem, "a", { min: [l.pos[0] - w / 2, ceiling - h, l.pos[2] - w / 2], max: [l.pos[0] + w / 2, ceiling, l.pos[2] + w / 2] }, null, bounds)) g.add(place(clonePart(pp.part), pp.matrix));
      g.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial) {
          o.material = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
          bulb = o;
        }
      });
    }
    const surf = surfaceBelow(map, l.pos[0], l.pos[2], l.pos[1]);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 1 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(l.pos[0], surf + 0.004, l.pos[2]);
    pool.renderOrder = 2;
    g.add(pool);
    const light: THREE.Object3D = pool;
    allPoints.push({ id: l.id, zone: ld?.zone ?? l.id, pos: [l.pos[0], ceiling - 0.6, l.pos[2]], color: style.point });
    g.userData.levelPart = true;
    scene.add(g);
    lamps.set(l.id, { mesh: bulb ?? new THREE.Mesh(), light, level: 1 });
  }
  if (hangers.length) {
    const merged = mergeGeometries(hangers, false);
    for (const h of hangers) h.dispose();
    if (merged) {
      const rods = new THREE.Mesh(merged, mk(null, 0x2e3236));
      rods.userData.levelPart = true;
      scene.add(rods);
    }
  }
  // Real point lights (High): a fixed set of at most q.pointLights, moved each frame to the lamps
  // nearest the camera (one per zone; a constant light count keeps shaders from recompiling), and
  // dimmed with their lamp's prank level.
  const pointCandidates = pointLightCandidates(allPoints);
  const points: THREE.PointLight[] = [];
  for (let i = 0; i < Math.min(q.pointLights, pointCandidates.length); i++) {
    const pl = new THREE.PointLight(0xffd8a0, 2.2, 5, 1.6);
    pl.userData.levelPart = true;
    scene.add(pl);
    points.push(pl);
  }
  if (points.length) {
    scene.onBeforeRender = (_r, _s, camera) => {
      const cam = camera.getWorldPosition(new THREE.Vector3());
      const nearest = nearestLights(pointCandidates, [cam.x, cam.y, cam.z], points.length);
      points.forEach((pl, i) => {
        const c = nearest[i]!;
        pl.position.set(...c.pos);
        pl.color.setHex(c.color);
        pl.intensity = 2.2 * (lamps.get(c.id)?.level ?? 1);
      });
    };
  }
  const holes: THREE.Object3D[] = [];
  const holeItem = pack.manifest.items["hole"];
  for (const h of map.mouseHoles) {
    const z = def.zones.find((zz) => zz.id === h.area) ?? zone;
    const d = { n: h.pos[2] - z.rect[1], s: z.rect[3] - h.pos[2], w: h.pos[0] - z.rect[0], e: z.rect[2] - h.pos[0] };
    const side = (Object.entries(d) as ["n" | "s" | "w" | "e", number][]).sort((a, b) => a[1] - b[1])[0]![0];
    const face: Vec3 = side === "n" ? [h.pos[0], h.pos[1], z.rect[1] + 0.1] : side === "s" ? [h.pos[0], h.pos[1], z.rect[3] - 0.1] : side === "w" ? [z.rect[0] + 0.1, h.pos[1], h.pos[2]] : [z.rect[2] - 0.1, h.pos[1], h.pos[2]];
    const yaw = side === "n" ? 0 : side === "s" ? Math.PI : side === "w" ? Math.PI / 2 : -Math.PI / 2;
    const g = new THREE.Group();
    g.position.set(face[0], face[1], face[2]);
    g.rotation.y = yaw;
    if (holeItem) {
      const b = bounds(holeItem.variants.a!.parts[0]!);
      g.add(place(clonePart(holeItem.variants.a!.parts[0]!), fitMatrix(b, 0, [b.min[0], 0, 0], [b.max[0], b.max[1] - b.min[1], b.max[2] - b.min[2]])));
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.3, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(h.pos[0], h.pos[1] + 0.01, h.pos[2]);
    ring.userData.levelPart = true;
    g.userData.levelPart = true;
    scene.add(g, ring);
    holes.push(g, ring);
  }

  const cheeseItem = pack.manifest.items["cheese"];
  const { makeMouse, makeGhost, makeSeeker } = legacyCharacters ? legacy : prime;
  const kit: AvatarKit = {
    mouse: (color, bot) => makeMouse(color, bot),
    seeker: (color, bot, net) => makeSeeker(color, bot, net ?? makeNet()),
    ghost: (color, bot) => makeGhost(color, bot),
    prop: (kind, variant) => propModel(kind, variant),
    cheese: () => {
      const g = new THREE.Group();
      if (!cheeseItem) return g;
      const part = cheeseItem.variants.a!.parts[0]!;
      const b = bounds(part);
      const s = 0.22 / Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
      const h = (b.max[1] - b.min[1]) * s;
      g.add(place(clonePart(part), fitMatrix(b, 0, [-(b.max[0] - b.min[0]) * s / 2, 0, -(b.max[2] - b.min[2]) * s / 2], [((b.max[0] - b.min[0]) * s) / 2, h, ((b.max[2] - b.min[2]) * s) / 2])));
      return g;
    },
  };

  return {
    scene,
    props,
    doors,
    lamps,
    holes,
    kit,
    sun,
    decor: decorObjs,
    staticTriangles: Math.round(staticTriangles),
    placeholders,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.levelPart) o.geometry.dispose();
      });
    },
  };
}
