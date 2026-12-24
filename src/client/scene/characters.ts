// The accepted GLB characters (rebuild-on-babylon 4.3, PR #33): the mouse and the cat with the net,
// skinned, with their clips and two LODs. One container per kind is loaded once; each avatar is an
// instance with its own skeleton, animations and a clone of the `player` material tinted with the
// player's colour. See assets/README.md, "Runtime integration".
import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { AssetContainer, InstantiatedEntries } from "@babylonjs/core/assetContainer";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { fetchAsset, wireLods } from "./assets";
import { LoadAssetContainerAsync } from "./gltf";

export type CharacterKind = "mouse" | "cat";
export type Clip = "idle" | "walk" | "run" | "jump" | "caught" | "catch" | "transform" | "revert" | "carry" | "carryIdle";
/** One-shot clips. The cat's catch runs on the upper body, the others take the whole body. */
export type Action = "catch" | "caught" | "transform" | "revert";

/** Distance at which a character switches to LOD1, m. */
export const CHARACTER_LOD_DISTANCE = 8;

/**
 * The clip for a moving character: idle, walk or run by speed (m/s), jump in the air. With cheese
 * overhead a mouse only stands or walks with it, also while it drops off an edge.
 */
export function locomotion(speed: number, airborne: boolean, kind: CharacterKind, carrying = false): Clip {
  if (carrying) return speed < 0.15 && !airborne ? "carryIdle" : "carry";
  if (airborne) return "jump";
  if (speed < 0.15) return "idle";
  return speed < (kind === "cat" ? 2.2 : 2.0) ? "walk" : "run";
}

/**
 * The cat's catch clip lasts 830 ms; its wind-up ends at 150 ms and its sweep at 400 ms, the same as
 * the server's net (NET.windUpMs, NET.windUpMs + NET.swingMs), so it plays at normal speed.
 */
export const CATCH_CLIP_MS = 830;
export const CATCH_WINDUP_END_MS = 150;
export const CATCH_SWEEP_END_MS = 400;
void NET;

/** Bone and node names of the legs: they keep walking while the cat swings (upper-body action). */
const LOWER_BODY = /^(pose|leg-?1|shin-?1|foot-?1|tail|tip)$/;

const containers = new WeakMap<Scene, Map<CharacterKind, Promise<AssetContainer | null>>>();

/**
 * Loads (once per scene and kind) the character container, with no animation started on the
 * template; null if it failed. The cache is keyed by the scene, so a disposed scene is released.
 */
export function loadCharacter(scene: Scene, kind: CharacterKind, bytes?: Uint8Array): Promise<AssetContainer | null> {
  let byKind = containers.get(scene);
  if (!byKind) containers.set(scene, (byKind = new Map()));
  let p = byKind.get(kind);
  if (!p) {
    p = Promise.resolve(bytes ?? fetchAsset(`character/${kind}.glb`))
      .then((file) => {
        if (!file) throw new Error("not downloaded");
        return LoadAssetContainerAsync(file, scene, { pluginExtension: ".glb", pluginOptions: { gltf: { animationStartMode: 0 } } });
      })
      .then((c) => {
        for (const g of c.animationGroups) g.stop();
        return c;
      })
      .catch((e: unknown) => {
        console.warn(`character ${kind} failed to load`, e);
        return null;
      });
    byKind.set(kind, p);
  }
  return p;
}

export interface CharacterInstance {
  entries: InstantiatedEntries;
  meshes: AbstractMesh[];
  clips: Map<string, AnimationGroup>;
  /** Loops a locomotion clip (idle, walk, run, jump); the same clip only changes its speed. */
  play(clip: Clip, speedRatio?: number): void;
  /**
   * Plays a one-shot action from its start, or `offsetMs` into it. The cat's catch runs on the
   * upper body while the legs keep the locomotion; the mouse's caught takes the whole body.
   * Returns false when the model does not have the clip.
   */
  action(clip: Action, offsetMs?: number): boolean;
  /** Length of a clip, ms. */
  durationMs(clip: Clip): number;
  /** Names of the animation groups playing now. */
  readonly playingNames: string[];
  dispose(): void;
}

/** One animated property of one node, with its rest value from the model. */
interface Channel {
  target: Record<string, unknown>;
  prop: string;
  rest: unknown;
}

const copyValue = (v: unknown): unknown => (v && typeof v === "object" && "clone" in v ? (v as { clone(): unknown }).clone() : v);

function setValue(target: Record<string, unknown>, prop: string, value: unknown): void {
  const cur = target[prop];
  if (cur && typeof cur === "object" && "copyFrom" in cur && value) (cur as { copyFrom(v: unknown): void }).copyFrom(value);
  else target[prop] = copyValue(value);
}

/** What has the player's own colour: the scarf. */
export const isPlayerPart = (m: AbstractMesh): boolean => /(^|\.)player$/.test(m.material?.name ?? "");

/**
 * A new instance of a loaded character, tinted with `color` (linear). Clips are played as whole
 * groups, except during the cat's catch: then the gait runs as a lower-body copy and the catch as an
 * upper-body copy, so nothing is masked or left paused. Whenever the set of playing groups changes,
 * every animated property that none of them keys goes back to its rest value.
 */
export function instantiateCharacter(container: AssetContainer, name: string, color: Color3): CharacterInstance {
  const entries = container.instantiateModelsToScene((n) => n, true);
  const meshes = entries.rootNodes.flatMap((r) => [r as AbstractMesh, ...r.getChildMeshes(false)]).filter((m) => "getTotalVertices" in m);
  for (const m of meshes) {
    if (isPlayerPart(m)) (m.material as PBRMaterial).albedoColor = color;
  }
  wireLods(meshes, CHARACTER_LOD_DISTANCE);
  for (const r of entries.rootNodes) r.name = `${name}-${r.name}`;
  for (const g of entries.animationGroups) g.stop();
  const scene = (entries.rootNodes[0] as TransformNode).getScene();
  const clips = new Map(entries.animationGroups.map((g) => [g.name.replace(/^Clone of /, "").replace(/^.*[_.]/, ""), g]));
  // Rest values of every animated property, and which properties each group keys.
  const channels = new Map<string, Channel>();
  const keyOf = (t: object, prop: string) => `${(t as { uniqueId?: number }).uniqueId ?? 0}:${prop}`;
  const keys = new Map<AnimationGroup, Set<string>>();
  const record = (g: AnimationGroup) => {
    const set = new Set<string>();
    for (const ta of g.targetedAnimations) {
      const t = ta.target as Record<string, unknown>;
      const prop = ta.animation.targetProperty;
      const k = keyOf(t, prop);
      set.add(k);
      if (!channels.has(k)) channels.set(k, { target: t, prop, rest: copyValue(t[prop]) });
    }
    keys.set(g, set);
  };
  const filtered = (g: AnimationGroup, keep: (nodeName: string) => boolean, suffix: string) => {
    const f = new AnimationGroup(`${g.name}-${suffix}`, scene);
    for (const ta of g.targetedAnimations) if (keep((ta.target as { name?: string }).name ?? "")) f.addTargetedAnimation(ta.animation, ta.target);
    f.normalize(g.from, g.to);
    return f;
  };
  for (const g of entries.animationGroups) record(g);
  const lower = new Map<string, AnimationGroup>();
  for (const c of ["idle", "walk", "run", "jump"]) {
    const g = clips.get(c);
    if (g) lower.set(c, filtered(g, (n) => LOWER_BODY.test(n), "lower"));
  }
  const catchUpper = clips.get("catch") ? filtered(clips.get("catch")!, (n) => !LOWER_BODY.test(n), "upper") : null;
  for (const g of [...lower.values(), ...(catchUpper ? [catchUpper] : [])]) record(g);
  const own = [...lower.values(), ...(catchUpper ? [catchUpper] : [])];

  const fps = (g: AnimationGroup) => g.targetedAnimations[0]?.animation.framePerSecond ?? 30;
  let gait: Clip = "idle";
  let speed = 1;
  let action: Action | null = null;
  let playing = new Set<AnimationGroup>();

  /** The groups that should play now: the gait, or the gait's legs and the catch's upper body, or caught. */
  const wanted = (): { gait: AnimationGroup | null; act: AnimationGroup | null } => {
    if (action === "catch") return { gait: lower.get(gait) ?? null, act: catchUpper };
    if (action) return { gait: null, act: clips.get(action) ?? null };
    return { gait: clips.get(gait) ?? null, act: null };
  };
  const apply = (restartAct: boolean, offsetMs = 0) => {
    const w = wanted();
    const next = new Set([w.gait, w.act].filter((g): g is AnimationGroup => !!g));
    for (const g of playing) if (!next.has(g)) g.stop();
    if (w.gait && !playing.has(w.gait)) w.gait.start(gait !== "jump", speed, w.gait.from, w.gait.to, false);
    if (w.act && (restartAct || !playing.has(w.act))) {
      // The old swing's end must not be heard: it would put the full gait back over the new swing.
      w.act.onAnimationGroupEndObservable.clear();
      w.act.stop();
      const from = Math.min(w.act.to, w.act.from + (offsetMs / 1000) * fps(w.act));
      w.act.start(false, 1, from, w.act.to, false);
      const act = w.act;
      w.act.onAnimationGroupEndObservable.addOnce(() => {
        if (wanted().act !== act) return;
        action = null;
        apply(false);
      });
    }
    playing = next;
    // Properties no playing group keys go back to rest (not left where the last clip put them).
    const live = new Set<string>();
    for (const g of next) for (const k of keys.get(g) ?? []) live.add(k);
    for (const [k, c] of channels) if (!live.has(k)) setValue(c.target, c.prop, c.rest);
  };

  return {
    entries,
    meshes,
    clips,
    play(clip, speedRatio = 1) {
      speed = speedRatio;
      if (clip === gait && playing.size) {
        for (const g of playing) if (g !== wanted().act) g.speedRatio = speedRatio;
        return;
      }
      gait = clip;
      apply(false);
    },
    action(clip, offsetMs = 0) {
      if (!clips.get(clip)) return false;
      action = clip;
      apply(true, offsetMs);
      return true;
    },
    durationMs(clip) {
      const g = clips.get(clip);
      return g ? ((g.to - g.from) / fps(g)) * 1000 : 0;
    },
    /** Groups playing now (tests). */
    get playingNames() {
      return [...playing].map((g) => g.name);
    },
    dispose() {
      for (const g of [...entries.animationGroups, ...own]) g.dispose();
      for (const sk of entries.skeletons) sk.dispose();
      for (const r of entries.rootNodes) r.dispose(false, true);
    },
  } as CharacterInstance;
}
