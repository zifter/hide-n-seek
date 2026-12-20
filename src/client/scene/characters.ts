// The accepted GLB characters (rebuild-on-babylon 4.3, PR #33): the mouse and the cat with the net,
// skinned, with their clips and two LODs. One container per kind is loaded once; each avatar is an
// instance with its own skeleton, animations and a clone of the `player` material tinted with the
// player's colour. See assets/README.md, "Runtime integration".
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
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

const containers = new Map<string, Promise<AssetContainer | null>>();

/** Loads (once per scene and kind) the character container; null if it failed. */
export function loadCharacter(scene: Scene, kind: CharacterKind, source: string | Uint8Array = `/assets/character/${kind}.glb`): Promise<AssetContainer | null> {
  const key = `${scene.uid}:${kind}`;
  let p = containers.get(key);
  if (!p) {
    p = import("./gltf")
      .then(({ LoadAssetContainerAsync }) => LoadAssetContainerAsync(source, scene, { pluginExtension: ".glb" }))
      .catch((e: unknown) => {
        console.warn(`character ${kind} failed to load`, e);
        return null;
      });
    containers.set(key, p);
  }
  return p;
}

export interface CharacterInstance {
  entries: InstantiatedEntries;
  meshes: AbstractMesh[];
  clips: Map<string, AnimationGroup>;
  play(clip: Clip, speedRatio?: number): void;
  dispose(): void;
}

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
  const clips = new Map(entries.animationGroups.map((g) => [g.name.replace(/^Clone of /, "").replace(/^.*[_.]/, ""), g]));
  let current: AnimationGroup | null = null;
  let currentName = "";
  return {
    entries,
    meshes,
    clips,
    play(clip, speedRatio = 1) {
      const g = clips.get(clip);
      if (!g) return;
      if (currentName === clip) {
        g.speedRatio = speedRatio;
        return;
      }
      current?.stop();
      const loop = clip === "idle" || clip === "walk" || clip === "run";
      g.start(loop, speedRatio, g.from, g.to, false);
      current = g;
      currentName = clip;
    },
    dispose() {
      for (const g of entries.animationGroups) g.dispose();
      for (const s of entries.skeletons) s.dispose();
      for (const r of entries.rootNodes) r.dispose(false, true);
    },
  };
}
