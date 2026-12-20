// The accepted GLB characters (rebuild-on-babylon 4.3, PR #33): the mouse and the cat with the net,
// skinned, with their clips and two LODs. One container per kind is loaded once; each avatar is an
// instance with its own skeleton, animations and a clone of the `player` material tinted with the
// player's colour. See assets/README.md, "Runtime integration".
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { AnimationGroupMask, AnimationGroupMaskMode } from "@babylonjs/core/Animations/animationGroupMask";
import type { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { AssetContainer, InstantiatedEntries } from "@babylonjs/core/assetContainer";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { wireLods } from "./assets";

export type CharacterKind = "mouse" | "cat";
export type Clip = "idle" | "walk" | "run" | "jump" | "caught" | "catch";

/** Distance at which a character switches to LOD1, m. */
export const CHARACTER_LOD_DISTANCE = 8;

/** The clip for a moving character: idle, walk or run by speed (m/s), jump in the air. */
export function locomotion(speed: number, airborne: boolean, kind: CharacterKind): Clip {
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
export function loadCharacter(scene: Scene, kind: CharacterKind, source: string | Uint8Array = `/assets/character/${kind}.glb`): Promise<AssetContainer | null> {
  let byKind = containers.get(scene);
  if (!byKind) containers.set(scene, (byKind = new Map()));
  let p = byKind.get(kind);
  if (!p) {
    p = import("./gltf")
      .then(({ LoadAssetContainerAsync }) => LoadAssetContainerAsync(source, scene, { pluginExtension: ".glb", pluginOptions: { gltf: { animationStartMode: 0 } } }))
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
   */
  action(clip: "catch" | "caught", offsetMs?: number): void;
  /** Length of a clip, ms. */
  durationMs(clip: Clip): number;
  dispose(): void;
}

type Rest = { node: TransformNode; position: Vector3; rotation: Quaternion | null; scaling: Vector3 };

/** A new instance of a loaded character, tinted with `color` (linear). */
export function instantiateCharacter(container: AssetContainer, name: string, color: Color3): CharacterInstance {
  const entries = container.instantiateModelsToScene((n) => n, true);
  const meshes = entries.rootNodes.flatMap((r) => [r as AbstractMesh, ...r.getChildMeshes(false)]).filter((m) => "getTotalVertices" in m);
  for (const m of meshes) {
    const mat = m.material as PBRMaterial | null;
    if (mat && /(^|\.)player$/.test(mat.name)) mat.albedoColor = color;
  }
  wireLods(meshes, CHARACTER_LOD_DISTANCE);
  for (const r of entries.rootNodes) r.name = `${name}-${r.name}`;
  for (const g of entries.animationGroups) g.stop();
  const clips = new Map(entries.animationGroups.map((g) => [g.name.replace(/^Clone of /, "").replace(/^.*[_.]/, ""), g]));
  // Rest transforms of every animated node, to put back what the next clip does not key.
  const rest = new Map<TransformNode, Rest>();
  const targetsOf = new Map<AnimationGroup, Set<TransformNode>>();
  for (const g of entries.animationGroups) {
    const set = new Set<TransformNode>();
    for (const ta of g.targetedAnimations) {
      const n = ta.target as TransformNode;
      if (!n || !("position" in n)) continue;
      set.add(n);
      if (!rest.has(n)) rest.set(n, { node: n, position: n.position.clone(), rotation: n.rotationQuaternion?.clone() ?? null, scaling: n.scaling.clone() });
    }
    targetsOf.set(g, set);
  }
  const restore = (except: AnimationGroup | null, only?: Set<TransformNode>) => {
    const keep = except ? targetsOf.get(except)! : new Set<TransformNode>();
    for (const r of rest.values()) {
      if (keep.has(r.node) || (only && !only.has(r.node))) continue;
      r.node.position.copyFrom(r.position);
      if (r.rotation) (r.node.rotationQuaternion ??= r.rotation.clone()).copyFrom(r.rotation);
      r.node.scaling.copyFrom(r.scaling);
    }
  };
  const lowerNames = [...rest.keys()].map((n) => n.name).filter((n) => LOWER_BODY.test(n));
  const fps = (g: AnimationGroup) => g.targetedAnimations[0]?.animation.framePerSecond ?? 30;
  let base: AnimationGroup | null = null;
  let baseName = "";
  let act: AnimationGroup | null = null;
  const endAction = () => {
    if (!act) return;
    const done = act;
    act = null;
    done.stop();
    done.mask = null;
    if (base) {
      base.mask = null;
      base.start(true, base.speedRatio, base.from, base.to, false);
    }
    restore(base, targetsOf.get(done));
  };
  return {
    entries,
    meshes,
    clips,
    play(clip, speedRatio = 1) {
      const g = clips.get(clip);
      if (!g) return;
      if (baseName === clip) {
        g.speedRatio = speedRatio;
        return;
      }
      base?.stop();
      // Nodes the new clip does not key go back to rest (not left where the last clip put them).
      restore(g, act ? new Set([...rest.keys()].filter((n) => !targetsOf.get(act!)!.has(n))) : undefined);
      base = g;
      baseName = clip;
      if (act && act.mask) g.mask = new AnimationGroupMask(lowerNames, AnimationGroupMaskMode.Include);
      if (!act || act.mask) g.start(clip !== "jump", speedRatio, g.from, g.to, false);
    },
    action(clip, offsetMs = 0) {
      const g = clips.get(clip);
      if (!g) return;
      if (act) {
        act.onAnimationGroupEndObservable.clear();
        act.stop();
      }
      act = g;
      const upperOnly = clip === "catch";
      if (upperOnly) {
        g.mask = new AnimationGroupMask(lowerNames, AnimationGroupMaskMode.Exclude);
        if (base) {
          base.mask = new AnimationGroupMask(lowerNames, AnimationGroupMaskMode.Include);
          base.start(baseName !== "jump", base.speedRatio, base.from, base.to, false);
        }
      } else {
        g.mask = null;
        base?.stop();
      }
      const from = Math.min(g.to, g.from + (offsetMs / 1000) * fps(g));
      g.start(false, 1, from, g.to, false);
      g.onAnimationGroupEndObservable.addOnce(() => act === g && endAction());
    },
    durationMs(clip) {
      const g = clips.get(clip);
      return g ? ((g.to - g.from) / fps(g)) * 1000 : 0;
    },
    dispose() {
      for (const g of entries.animationGroups) g.dispose();
      for (const sk of entries.skeletons) sk.dispose();
      for (const r of entries.rootNodes) r.dispose(false, true);
    },
  };
}
