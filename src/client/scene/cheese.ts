// The cheese on screen (spec cheese-heist): the pieces lying about, the one above a carrier's head,
// and the crumbs a carrier leaves. The crumbs are drawn from the carriers this client sees, so whoever
// gets no carriers gets no crumbs either.
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import "@babylonjs/core/Meshes/instancedMesh";
import type { Scene } from "@babylonjs/core/scene";
import { CHEESE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import { fetchAsset, wireLods, type Manifest } from "./assets";
import { matte } from "./materials";

/** How high above a mouse's feet the piece it carries is held, m (the carry clips' paws). */
export const CARRY_HEIGHT = 0.39;
const ASSET = "flat/cheese";
const GOLD = new Color3(0.95, 0.62, 0.16).toLinearSpace();
/** Three carriers walking for as long as a crumb lies. */
const MAX_CRUMBS = 160;
/** A crumb shrinks away over its last part, ms. */
const CRUMB_FADE_MS = 1500;
/** A longer step than this is a jump in position, not walking, m. */
const CRUMB_GAP = 1.5;

/** One piece to draw this frame. */
export interface CheesePiece {
  id: string;
  /** Its bottom centre, or the feet of the mouse that carries it. */
  pos: Vec3;
  yaw: number;
  /** Who carries it, with whether its feet are on something. */
  carrier: { id: string; ground: boolean } | null;
}

export interface CheeseModels {
  /** Downloads the model, once. */
  preload(): Promise<void>;
  /** Draws these pieces and no others; `now` in ms drives the crumbs. No new ones fall in a replay. */
  update(pieces: readonly CheesePiece[], now: number, replay?: boolean): void;
  /** Crumbs lying now (tests). */
  readonly crumbs: number;
  /** Removes everything at once (a new round, leaving). */
  clear(): void;
  dispose(): void;
}

export function createCheeseModels(scene: Scene, manifest: Manifest): CheeseModels {
  let loading: Promise<void> | null = null;
  let container: AssetContainer | null = null;
  let disposed = false;
  let plain: PBRMaterial | null = null;
  const drawn = new Map<string, { root: TransformNode; model: boolean }>();
  const trails = new Map<string, Vec3>();
  const lying: { mesh: InstancedMesh; at: number }[] = [];
  const free: InstancedMesh[] = [];
  let crumb: Mesh | null = null;
  const gold = () => (plain ??= matte(scene, "cheese-plain", GOLD, 0.7));

  const make = (id: string): { root: TransformNode; model: boolean } => {
    const root = new TransformNode(`cheese-${id}`, scene);
    const entry = manifest.assets[ASSET];
    if (container) {
      const copy = container.instantiateModelsToScene((n) => n, false);
      const meshes = copy.rootNodes.flatMap((r) => [r as AbstractMesh, ...r.getChildMeshes(false)]).filter((m) => "getTotalVertices" in m);
      for (const m of meshes) {
        m.receiveShadows = true;
        m.isPickable = false;
      }
      wireLods(meshes, entry?.lodDistance ?? 4);
      for (const r of copy.rootNodes) r.parent = root;
      return { root, model: true };
    }
    const box = CreateBox(`cheese-box-${id}`, { width: 0.24, height: 0.14, depth: 0.17 }, scene);
    box.position.y = 0.07;
    box.material = gold();
    box.receiveShadows = true;
    box.isPickable = false;
    box.parent = root;
    return { root, model: false };
  };

  const newCrumb = (): InstancedMesh | null => {
    if (free.length) return free.pop()!;
    if (lying.length >= MAX_CRUMBS) return lying.shift()!.mesh;
    if (!crumb) {
      // Three bits in one: a crumb has to read from the cat's eye height.
      const bits = [[0, 0, 0.03], [0.035, 0.022, 0.022], [-0.028, 0.03, 0.018]].map(([x, z, s], i) => {
        const b = CreateBox(`crumb-${i}`, { size: s! }, scene);
        b.position.set(x!, s! / 2, z!);
        b.rotation.y = i * 1.1;
        return b;
      });
      crumb = Mesh.MergeMeshes(bits, true, true)!;
      crumb.name = "crumb";
      crumb.material = gold();
      crumb.isPickable = false;
      crumb.receiveShadows = true;
      crumb.setEnabled(false);
    }
    const i = crumb.createInstance(`crumb-${lying.length}`);
    i.isPickable = false;
    return i;
  };

  const drop = (at: Vec3, now: number) => {
    const m = newCrumb();
    if (!m) return;
    // A little to either side, turned anyhow: a trail, not a dotted line.
    const n = trailNoise(at);
    m.position.set(at[0] + (n - 0.5) * 0.09, at[1] + 0.002, at[2] + (((n * 7) % 1) - 0.5) * 0.09);
    m.rotation.y = n * 6.28;
    m.scaling.setAll(1);
    m.setEnabled(true);
    lying.push({ mesh: m, at: now });
  };

  const age = (now: number) => {
    while (lying.length && now - lying[0]!.at >= CHEESE.crumbMs) {
      const { mesh } = lying.shift()!;
      mesh.setEnabled(false);
      free.push(mesh);
    }
    for (const c of lying) {
      const left = CHEESE.crumbMs - (now - c.at);
      if (left >= CRUMB_FADE_MS) break;
      c.mesh.scaling.setAll(Math.max(0.01, left / CRUMB_FADE_MS));
    }
  };

  const api: CheeseModels = {
    preload() {
      return (loading ??= (async () => {
        const entry = manifest.assets[ASSET];
        const bytes = entry ? await fetchAsset(entry.file) : null;
        if (!bytes || disposed) return;
        try {
          const { LoadAssetContainerAsync } = await import("./gltf");
          const c = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: ".glb" });
          if (disposed) return c.dispose();
          container = c;
        } catch (e) {
          console.warn("the cheese failed to load", e);
        }
      })());
    },
    update(pieces, now, replay = false) {
      age(now);
      const live = new Set(pieces.map((p) => p.id));
      for (const [id, d] of drawn) {
        if (live.has(id) && (d.model || !container)) continue;
        d.root.dispose();
        drawn.delete(id);
      }
      const walking = new Set<string>();
      for (const p of pieces) {
        let d = drawn.get(p.id);
        if (!d) drawn.set(p.id, (d = make(p.id)));
        d.root.position.set(p.pos[0], p.pos[1] + (p.carrier ? CARRY_HEIGHT : 0), p.pos[2]);
        d.root.rotation.y = p.yaw;
        if (!p.carrier || replay) continue;
        walking.add(p.carrier.id);
        const last = trails.get(p.carrier.id);
        const far = last ? Math.hypot(p.pos[0] - last[0], p.pos[2] - last[2]) : Infinity;
        if (far < CHEESE.crumbStep) continue;
        // In the air nothing falls to the floor yet; a jump in position starts a new trail.
        if (far <= CRUMB_GAP && !p.carrier.ground) continue;
        trails.set(p.carrier.id, [...p.pos] as Vec3);
        if (p.carrier.ground) drop(p.pos, now);
      }
      if (!replay) for (const id of trails.keys()) if (!walking.has(id)) trails.delete(id);
    },
    get crumbs() {
      return lying.length;
    },
    clear() {
      for (const d of drawn.values()) d.root.dispose();
      drawn.clear();
      trails.clear();
      for (const c of lying.splice(0)) {
        c.mesh.setEnabled(false);
        free.push(c.mesh);
      }
    },
    dispose() {
      disposed = true;
      api.clear();
      crumb?.dispose();
      plain?.dispose();
      container?.dispose();
    },
  };
  return api;
}

/** A number in 0..1 from a place: the same crumb always lies the same way. */
function trailNoise(p: Vec3): number {
  const x = Math.sin(p[0] * 127.1 + p[2] * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
