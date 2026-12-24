// The accepted GLB characters (rebuild-on-babylon 4.3, PR #33): the mouse and the cat with the net,
// skinned, with their clips and two LODs. One container per kind is loaded once; each avatar is an
// instance with its own skeleton, animations and a clone of the `player` material tinted with the
// player's colour. See assets/README.md, "Runtime integration".
import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { AssetContainer, InstantiatedEntries } from "@babylonjs/core/assetContainer";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { fetchAsset, wireLods } from "./assets";
import { LoadAssetContainerAsync } from "./gltf";
import type { Quality } from "./quality";

export type CharacterKind = "mouse" | "cat";
export type Clip = "idle" | "walk" | "run" | "jump" | "caught" | "catch" | "transform" | "revert" | "carry" | "carryIdle";
/** One-shot clips. The cat's catch runs on the upper body, the others take the whole body. */
export type Action = "catch" | "caught" | "transform" | "revert";

/** Distance at which a character switches to its lighter model, m, by quality level. */
export const CHARACTER_LOD_DISTANCE: Record<Quality, number> = { high: 8, medium: 5, low: 2 };

/** The characters of a scene that switch, and where. */
const lods = new WeakMap<Scene, { distance: number; meshes: Set<Mesh> }>();
const lodsOf = (scene: Scene) => {
  let l = lods.get(scene);
  if (!l) lods.set(scene, (l = { distance: CHARACTER_LOD_DISTANCE.high, meshes: new Set() }));
  return l;
};

/** Sets where the characters of this scene get lighter, also of those that are there. */
export function setCharacterQuality(scene: Scene, quality: Quality): void {
  const l = lodsOf(scene);
  l.distance = CHARACTER_LOD_DISTANCE[quality];
  for (const m of l.meshes)
    for (const { mesh } of m.getLODLevels().slice()) {
      m.removeLODLevel(mesh!);
      m.addLODLevel(l.distance, mesh);
    }
}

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
const LOWER_BODY = /^(pose|leg-?1|shin-?1|foot-?1|toes-?1|tail[23]?|tip)$/;

/**
 * The catch is made for a cat that stands upright, and its hoop comes down flat on the floor. Legs that run lean the body
 * and let it sink, which would drive the net into the floor. This takes the lean out of the upper body by `k` (0..1) and
 * shares what is left of the way down between the waist, the elbow and the wrist, so that no joint opens. Call it after the
 * animations of a frame: they set all of this again in the next.
 */
export function levelSwing(node: (name: string) => TransformNode, waist: Vector3, k: number): void {
  const [pose, torso] = [node("pose"), node("torso")];
  const lean = pose.rotationQuaternion!;
  torso.position.copyFrom(waist);
  Quaternion.SlerpToRef(torso.rotationQuaternion!, lean.conjugate().multiply(torso.rotationQuaternion!), k, torso.rotationQuaternion!);
  const share = waist.subtract(waist.applyRotationQuaternion(lean)).subtract(pose.position).scale(k / 3);
  for (const joint of [torso, node("forearm1"), node("hand1")]) {
    let turn = Quaternion.Identity();
    for (let n = joint.parent as TransformNode; ; n = n.parent as TransformNode) {
      turn = n.rotationQuaternion!.multiply(turn);
      if (n === pose) break;
    }
    joint.position.addInPlace(share.applyRotationQuaternion(turn.conjugate()));
  }
}
/** Level from the end of the wind-up until the net is off the floor again, s. */
const levelAt = (t: number): number => {
  const k = Math.max(0, Math.min(1, t / 0.15, (CATCH_CLIP_MS / 1000 - t) / 0.2));
  return k * k * (3 - 2 * k);
};

/** One clip goes over into the next in about seven frames. The changes into an object and back start and end at their own size, at once. */
const BLEND_PER_FRAME = 0.15;
const AT_ONCE = /(^|[_.])(transform|revert)$/;
/**
 * The catch goes over in this time instead, ms: its wind-up is all the warning a mouse gets, however few frames there are. At
 * once would be a jerk in a cat that runs at 60 frames a second.
 */
const CATCH_BLEND_MS = 50;
/** Clips with steps, and how many times each foot steps in one round. The right foot stands a quarter into each. */
const STEPS: Partial<Record<Clip, number>> = { walk: 1, run: 1, carry: 2 };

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
        for (const g of c.animationGroups) {
          g.stop();
          const soft = !AT_ONCE.test(g.name);
          for (const { animation } of g.targetedAnimations) {
            animation.enableBlending = soft;
            animation.blendingSpeed = BLEND_PER_FRAME;
          }
        }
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
  const scene = (entries.rootNodes[0] as TransformNode).getScene();
  const near = lodsOf(scene);
  wireLods(meshes, near.distance);
  const switching = meshes.filter((m) => (m as Mesh).hasLODLevels) as Mesh[];
  for (const m of switching) near.meshes.add(m);
  for (const r of entries.rootNodes) r.name = `${name}-${r.name}`;
  for (const g of entries.animationGroups) g.stop();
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
  /** How far the feet are in their round, 0..1. */
  let step = 0;
  /** Not all of a crowd breathe and look round together. */
  const ownStart = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 997;
  /** Where in its round a gait starts: the feet go on from where they are. */
  const startOf = (clip: Clip) => (clip === "idle" ? ownStart : STEPS[clip] ? step / STEPS[clip] : 0);
  let running: { clip: Clip; group: AnimationGroup } | null = null;
  const apply = (restartAct: boolean, offsetMs = 0) => {
    const w = wanted();
    const next = new Set([w.gait, w.act].filter((g): g is AnimationGroup => !!g));
    const steps = running && STEPS[running.clip];
    const at = running?.group.animatables[0]?.masterFrame;
    if (running && steps && at !== undefined) step = (((at - running.group.from) / (running.group.to - running.group.from)) * steps) % 1;
    for (const g of playing) if (!next.has(g)) g.stop();
    if (w.gait && !playing.has(w.gait)) {
      w.gait.start(gait !== "jump", speed, w.gait.from, w.gait.to, false);
      const from = startOf(gait);
      if (from) w.gait.goToFrame(w.gait.from + from * (w.gait.to - w.gait.from));
    }
    running = w.gait && { clip: gait, group: w.gait };
    if (w.act && (restartAct || !playing.has(w.act))) {
      // The old swing's end must not be heard: it would put the full gait back over the new swing.
      w.act.onAnimationGroupEndObservable.clear();
      w.act.stop();
      const from = Math.min(w.act.to, w.act.from + (offsetMs / 1000) * fps(w.act));
      if (action === "catch") {
        for (const { animation } of w.act.targetedAnimations) animation.blendingSpeed = Math.min(1, (scene.deltaTime || 16) / CATCH_BLEND_MS);
        w.act.start(false, 1, w.act.from, w.act.to, false);
        // The first step of blending changes nothing. It is done here, so that the swing shows on this frame, not on the next.
        w.act.goToFrame(from);
      } else w.act.start(false, 1, from, w.act.to, false);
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

  const nodes = new Map(entries.rootNodes.flatMap((r) => (r as TransformNode).getChildTransformNodes(false)).map((n) => [n.name, n]));
  const waist = nodes.get("torso")?.position.clone();
  let levelled = false;
  const level = catchUpper && waist && scene.onAfterAnimationsObservable.add(() => {
    const at = action === "catch" ? catchUpper.animatables[0]?.masterFrame : undefined;
    if (at !== undefined) levelSwing((n) => nodes.get(n)!, waist, levelAt((at - catchUpper.from) / fps(catchUpper)));
    // No clip moves the waist itself.
    else if (levelled) nodes.get("torso")!.position.copyFrom(waist);
    levelled = at !== undefined;
  });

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
      if (level) scene.onAfterAnimationsObservable.remove(level);
      for (const m of switching) near.meshes.delete(m);
      for (const g of [...entries.animationGroups, ...own]) g.dispose();
      for (const sk of entries.skeletons) sk.dispose();
      for (const r of entries.rootNodes) r.dispose(false, true);
    },
  } as CharacterInstance;
}
