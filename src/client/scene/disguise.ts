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
import { fadesInDark } from "./ambient-shade";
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

export interface HopPose {
  stretch: number;
  lean: number;
  /** The way it leans to, a yaw in radians. */
  toward: number;
}

const AT_REST: HopPose = { stretch: 1, lean: 0, toward: 0 };

/** A landing squash lasts this long, s. */
const SQUASH_S = 0.22;
/** The most a hop leans an object, radians (10°), and stretches or squashes it. */
const HOP = { lean: 0.175, stretch: 0.12, squash: 0.2 } as const;

/**
 * The life in a disguised mouse's hop: it stretches as it goes up, leans back on the way up and
 * forward on the way down, and squashes for a moment when it lands. Only for the eye.
 */
export class Hop {
  private last: { pos: Vec3; t: number } | null = null;
  private vy = 0;
  private landedAt = -Infinity;
  private hit = 0;
  private air = false;
  private readonly pose: HopPose = { ...AT_REST };

  /** After each frame's position; `t` in seconds. */
  update(pos: Vec3, air: boolean, t: number): HopPose {
    const was = this.last;
    this.last = { pos: [pos[0], pos[1], pos[2]], t };
    const dt = was ? t - was.t : 0;
    if (!was || dt <= 0) return this.pose;
    const [dx, dy, dz] = [pos[0] - was.pos[0], pos[1] - was.pos[1], pos[2] - was.pos[2]];
    if (!air && this.air) {
      this.landedAt = t;
      this.hit = clamp01(-this.vy / 4);
    }
    this.air = air;
    const ease = 1 - Math.exp(-dt * 22);
    this.vy += ((air ? dy / dt : 0) - this.vy) * ease;
    if (air && Math.hypot(dx, dz) > dt * 0.3) this.pose.toward = Math.atan2(dx, dz);
    const k = (t - this.landedAt) / SQUASH_S;
    const squash = !air && k < 1 ? Math.sin(Math.PI * Math.sqrt(k)) * HOP.squash * this.hit : 0;
    const up = Math.max(-1, Math.min(1, this.vy / 4));
    this.pose.stretch = 1 + Math.abs(up) * HOP.stretch * (air ? 1 : 0) - squash;
    this.pose.lean = -up * HOP.lean;
    return this.pose;
  }
}

export interface PropModel {
  /** Puts the object with its bottom at `pos`, turned by `turn` (PropState), and wobbles it at server time `now`. */
  setPose(pos: Vec3, now: number, turn: number): void;
  /** How a hop bends it: height over its own, and a lean (radians) toward a direction. */
  setHop(h: HopPose): void;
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
    fadesInDark(tailMat);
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
      // The hop bends the object with its tail; the wobble moves the object on its own.
      const body = new TransformNode("disguise-hop", scene);
      body.parent = root;
      const turned = new TransformNode("disguise-turn", scene);
      turned.parent = body;
      tilt.parent = turned;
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
            fadesInDark(m);
          }
          wireLods(meshes, manifest.assets[source.placement.asset]?.lodDistance ?? 6);
          attachToSlot(scene, { slot: "disguise", pos: [0, 0, 0], yaw: source.placement.yaw }, copy.rootNodes[0] as AbstractMesh).parent = tilt;
        } else if (source) {
          // Without its GLB the real object is a plain box too.
          const box = mergedBoxes(scene, "disguise-box", [source.box]);
          if (box) {
            const mat = matte(scene, "disguise-box", Color3.FromHexString(`#${source.placement.color.toString(16).padStart(6, "0")}`).toLinearSpace().multiply(TINT));
            own.push(mat);
            fadesInDark(mat);
            box.material = mat;
            box.receiveShadows = true;
            box.isPickable = false;
            box.parent = tilt;
          }
        }
      };
      draw();
      const tip = tail(turned, prop);
      return {
        setPose(pos, now, turn) {
          root.position.set(pos[0], pos[1], pos[2]);
          turned.rotation.y = turn;
          const w = wobbleAt(prop.seed, now);
          const swing = w ? Math.sin(w.k * Math.PI * 2) : 0;
          const angle = (swing * DISGUISE.wobbleTiltDeg * Math.PI) / 180;
          // Each wobble leans another way.
          const lean = w ? w.id * 2.4 : 0;
          tilt.rotation.set(angle * Math.cos(lean), 0, angle * Math.sin(lean));
          tip.rotation.y = prop.tail + swing * 0.35;
        },
        setHop({ stretch, lean, toward }) {
          // As much wider as it is lower, so it keeps its bulk.
          const wide = 1 / Math.sqrt(stretch);
          body.scaling.set(wide, stretch, wide);
          body.rotation.set(lean * Math.cos(toward), 0, -lean * Math.sin(toward));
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
  /** In a jump or a fall. */
  air: boolean;
  /** Server time, for the wobble. */
  now: number;
  /** The player is drawn at all. */
  visible: boolean;
  /** The camera is so near that the object would fill the view: it is not drawn, a change still plays. */
  tooNear?: boolean;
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
  /** How a hop bends the object; at rest without it. */
  hop?: HopPose;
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
  private hop = new Hop();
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
  show(look: DisguiseLook, f: Omit<DisguiseFrame, "prop" | "air">): void {
    this.known = this.wasVisible = this.byClip = false;
    this.prop = null;
    this.since = null;
    this.setModel(look.prop);
    this.draw(look.on, look.k, look.hop ?? AT_REST, f);
  }

  private setModel(prop: PropState | null): void {
    const has = this.drawn.prop;
    if (this.model && prop && has?.slot === prop.slot && has.seed === prop.seed) return void (this.drawn.prop = prop);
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
      if (f.prop) {
        this.setModel(f.prop);
        this.hop = new Hop();
      }
      this.prop = f.prop;
      // A change cut short goes back from where it got to.
      const got = this.since === null ? 1 : clamp01((t - this.since) / DISGUISE.changeMs);
      this.since = live ? t - (1 - got) * DISGUISE.changeMs : null;
      this.byClip = live && this.avatar.change(!!f.prop);
      if (live) this.onChange(f.pos, !!f.prop);
    }
    // The object turns as its player turns it; one that goes keeps its last angle.
    if (f.prop) this.drawn.prop = f.prop;
    this.known = true;
    this.wasVisible = f.visible;
    const k = this.since === null ? 1 : clamp01((t - this.since) / DISGUISE.changeMs);
    if (k >= 1) this.since = null;
    this.draw(this.prop !== null, k, { ...this.hop.update(f.pos, f.air, t / 1000) }, f);
  }

  private draw(on: boolean, k: number, hop: HopPose, f: Omit<DisguiseFrame, "prop" | "air">): void {
    this.drawn = { ...this.drawn, on, k, hop };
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
    this.model.setVisible(f.visible && !f.tooNear);
    this.model.setPose(f.pos, f.now, this.drawn.prop?.turn ?? 0);
    this.model.setHop(hop);
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
  }
}
