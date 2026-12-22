// Disguised mice on screen (spec hider-disguise): a copy of the real object's GLB with the same
// facing, light and level of detail, slightly wrong on purpose: a little tint, a short wobble and a
// tail tip. `DisguiseView` plays the change between the mouse and the object for one player.
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { DISGUISE } from "../../shared/constants";
import { propSources, tailEdge, wobbleAt, type PropState } from "../../shared/disguise";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { fetchAsset, wireLods, type Manifest } from "./assets";
import { LoadAssetContainerAsync } from "./gltf";
import type { Avatar } from "./avatar";
import { mergedBoxes } from "./boxes";
import { attachToSlot } from "./map-view";
import { matte } from "./materials";
import { SharedMaterials } from "./shared-materials";

/** The tint of a disguise over the real object's colours (linear): a touch warmer and darker. */
const TINT = new Color3(1, 0.9, 0.86);
/** The mouse's own tail colour (linear). */
const TAIL = new Color3(0.93, 0.62, 0.62).toLinearSpace();

export interface PropModel {
  /** Puts the object with its bottom at `pos` and wobbles it at server time `now`. */
  setPose(pos: Vec3, now: number): void;
  /** Size while it appears or goes, 1 at rest. */
  setSize(k: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

export interface PropModels {
  /** Downloads the objects a mouse can become on a map (by default the one on screen), once; failed ones again. */
  preload(map?: MapDef): Promise<void>;
  /** The objects of another map from now on; the models already here stay. */
  setMap(map: MapDef): void;
  create(prop: PropState): PropModel;
  dispose(): void;
}

export function createPropModels(scene: Scene, map: MapDef, manifest: Manifest, shared = new SharedMaterials(scene, manifest.materials)): PropModels {
  let sources = propSources(map);
  const ready = new Map<string, AssetContainer>();
  /** Objects drawn as plain boxes until this model is here. */
  const waiting = new Map<() => void, string>();
  const loading = new Map<string, Promise<void>>();
  let disposed = false;
  let tailMat: PBRMaterial | null = null;

  const load = async (asset: string): Promise<void> => {
    const entry = manifest.assets[asset];
    const bytes = entry ? await fetchAsset(entry.file) : null;
    if (!bytes || disposed) return;
    try {
      await shared.prepare(bytes);
      if (disposed) return;
      const c = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: ".glb" });
      if (disposed) return c.dispose();
      shared.apply(c.meshes);
      ready.set(asset, c);
      for (const [draw, wants] of [...waiting]) if (wants === asset) draw();
    } catch (e) {
      console.warn(`disguise ${asset} failed to load`, e);
    }
  };

  const tail = (parent: TransformNode, prop: PropState): TransformNode => {
    const edge = tailEdge(sources.get(prop.slot)?.box, prop.tail);
    // From under the object to the tip, with a little curl.
    const from = edge * 0.35;
    const len = edge + DISGUISE.tailLength - from;
    const path = Array.from({ length: 9 }, (_, i) => {
      const k = i / 8;
      return new Vector3(Math.sin(k * 3.4) * 0.018 * k, 0.014 + 0.022 * k ** 3, from + len * k);
    });
    const mesh = CreateTube("disguise-tail", { path, radiusFunction: (i) => 0.012 * (1 - (i / 8) * 0.72), tessellation: 8, cap: 3 }, scene);
    mesh.material = tailMat ??= matte(scene, "disguise-tail", TAIL, 0.7);
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.rotation.y = prop.tail;
    mesh.parent = parent;
    return mesh;
  };

  return {
    preload(of) {
      const assets = new Set([...(of ? propSources(of) : sources).values()].map((s) => s.placement.asset));
      for (const a of assets) if (!loading.has(a)) loading.set(a, load(a).then(() => void (ready.has(a) || loading.delete(a))));
      return Promise.all([...assets].map((a) => loading.get(a))).then(() => undefined);
    },
    setMap(next) {
      sources = propSources(next);
    },
    create(prop) {
      const root = new TransformNode("disguise", scene);
      const tilt = new TransformNode("disguise-tilt", scene);
      tilt.parent = root;
      const source = sources.get(prop.slot);
      const own: PBRMaterial[] = [];
      const clear = () => {
        // The copies of the textures go too; the pictures themselves belong to the loaded file.
        for (const m of own.splice(0)) m.dispose(false, true);
        for (const c of tilt.getChildren()) c.dispose();
      };
      // The object as it can be drawn now; again when its model arrives after it (a reload in a round).
      const draw = () => {
        const container = source && ready.get(source.placement.asset);
        waiting.delete(draw);
        if (source && !container) waiting.set(draw, source.placement.asset);
        clear();
        if (container && source) {
          const copy = container.instantiateModelsToScene((n) => n, true);
          const meshes = copy.rootNodes.flatMap((r) => [r as AbstractMesh, ...r.getChildMeshes(false)]).filter((m) => "getTotalVertices" in m);
          for (const m of meshes) {
            // No shadow of its own: small objects of the map cast none, so one would give it away.
            m.receiveShadows = true;
            m.isPickable = false;
            if (m.material instanceof PBRMaterial && !own.includes(m.material)) own.push(m.material);
          }
          for (const m of own) {
            // A copy of a shared material in the room is frozen like it.
            m.unfreeze();
            m.albedoColor = m.albedoColor.multiply(TINT);
          }
          wireLods(meshes, manifest.assets[source.placement.asset]?.lodDistance ?? 6);
          attachToSlot(scene, { slot: "disguise", pos: [0, 0, 0], yaw: source.placement.yaw }, copy.rootNodes[0] as AbstractMesh).parent = tilt;
        } else if (source) {
          // Without its GLB the real object is a plain box too.
          const box = mergedBoxes(scene, "disguise-box", [source.box]);
          if (box) {
            const mat = matte(scene, "disguise-box", Color3.FromHexString(`#${source.placement.color.toString(16).padStart(6, "0")}`).toLinearSpace().multiply(TINT));
            own.push(mat);
            box.material = mat;
            box.receiveShadows = true;
            box.isPickable = false;
            box.parent = tilt;
          }
        }
      };
      draw();
      const tip = tail(root, prop);
      return {
        setPose(pos, now) {
          root.position.set(pos[0], pos[1], pos[2]);
          const w = wobbleAt(prop.seed, now);
          const swing = w ? Math.sin(w.k * Math.PI * 2) : 0;
          const angle = (swing * DISGUISE.wobbleTiltDeg * Math.PI) / 180;
          // Each wobble leans another way.
          const lean = w ? w.id * 2.4 : 0;
          tilt.rotation.set(angle * Math.cos(lean), 0, angle * Math.sin(lean));
          tip.rotation.y = prop.tail + swing * 0.35;
        },
        setSize(k) {
          root.scaling.setAll(Math.max(0.001, k));
        },
        setVisible(on) {
          root.setEnabled(on);
        },
        dispose() {
          waiting.delete(draw);
          clear();
          root.dispose();
        },
      };
    },
    dispose() {
      disposed = true;
      for (const c of ready.values()) c.dispose();
      ready.clear();
      tailMat?.dispose();
    },
  };
}

/** Out past the end and back: a small object popping up. */
const popIn = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));

export interface DisguiseFrame {
  prop: PropState | null;
  pos: Vec3;
  /** Server time, for the wobble. */
  now: number;
  /** The player is drawn at all. */
  visible: boolean;
  /** How much of the mouse shows around the object: 0 for the cat, a faint outline for friends. */
  outline: number;
}

/** What of a player was on screen at one moment: the object (also one just going) and how far the change was. */
export interface DisguiseLook {
  prop: PropState | null;
  /** The change goes, or went, to the object. */
  on: boolean;
  /** 1 at rest. */
  k: number;
}

/** One player's change between the mouse and the object. */
export class DisguiseView {
  private prop: PropState | null = null;
  private model: PropModel | null = null;
  /** The change being played: when it began (local ms), or null at rest. */
  private since: number | null = null;
  private byClip = false;
  private known = false;
  private wasVisible = false;
  /** As drawn last; `prop` is the object whose model is there. */
  private drawn: DisguiseLook = { prop: null, on: false, k: 1 };

  constructor(
    private readonly models: PropModels,
    private readonly avatar: Avatar,
    /** A change that this client saw happen. */
    private readonly onChange: (pos: Vec3, on: boolean) => void,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  get disguised(): boolean {
    return this.prop !== null;
  }

  get look(): DisguiseLook {
    return { ...this.drawn };
  }

  /** Draws a moment of the past again, without a clip or an effect. The next `update` starts afresh. */
  show(look: DisguiseLook, f: Omit<DisguiseFrame, "prop">): void {
    this.known = this.wasVisible = this.byClip = false;
    this.prop = null;
    this.since = null;
    this.setModel(look.prop);
    this.draw(look.on, look.k, f);
  }

  private setModel(prop: PropState | null): void {
    const has = this.drawn.prop;
    if (this.model && prop && has?.slot === prop.slot && has.seed === prop.seed) return;
    this.model?.dispose();
    this.model = prop ? this.models.create(prop) : null;
    this.drawn.prop = prop;
  }

  /** After the avatar's own pose of this frame. */
  update(f: DisguiseFrame): void {
    const t = this.clock();
    if (f.prop?.slot !== this.prop?.slot || f.prop?.seed !== this.prop?.seed) {
      // Only a change in front of the player plays; one first seen as an object just is one.
      const live = this.known && this.wasVisible && f.visible;
      if (f.prop) this.setModel(f.prop);
      this.prop = f.prop;
      // A change cut short goes back from where it got to.
      const got = this.since === null ? 1 : clamp01((t - this.since) / DISGUISE.changeMs);
      this.since = live ? t - (1 - got) * DISGUISE.changeMs : null;
      this.byClip = live && this.avatar.change(!!f.prop);
      if (live) this.onChange(f.pos, !!f.prop);
    }
    this.known = true;
    this.wasVisible = f.visible;
    const k = this.since === null ? 1 : clamp01((t - this.since) / DISGUISE.changeMs);
    if (k >= 1) this.since = null;
    this.draw(this.prop !== null, k, f);
  }

  private draw(on: boolean, k: number, f: Omit<DisguiseFrame, "prop">): void {
    this.drawn = { ...this.drawn, on, k };
    if (k >= 1) this.avatar.setShape(1, on ? f.outline : 1);
    else {
      // The one that goes shrinks away in the first half, under the puff; the other pops up after it.
      const goes = 1 - clamp01(k / 0.5) ** 2;
      const comes = popIn(clamp01((k - 0.3) / 0.7));
      const mouse = on ? goes : k < 0.3 ? 0 : comes;
      // The artist's clip does the shrinking itself, up to the moment the object covers it.
      if (this.byClip) this.avatar.setShape(1, on && k > 0.9 ? 0 : 1);
      else this.avatar.setShape(mouse, 1, (on ? k : k - 1) * Math.PI);
      this.model?.setSize(on ? (k < 0.3 ? 0 : comes) : goes);
    }
    if (!this.model) return;
    if (!on && k >= 1) return this.setModel(null);
    if (k >= 1) this.model.setSize(1);
    this.model.setVisible(f.visible);
    this.model.setPose(f.pos, f.now);
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
  }
}
