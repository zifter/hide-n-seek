import { readFileSync } from "node:fs";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { MOVE, NET } from "../../src/shared/constants";
import { createAvatar } from "../../src/client/scene/avatar";
import { CARRY_HEIGHT } from "../../src/client/scene/cheese";
import { CATCH_SWEEP_END_MS, CATCH_WINDUP_END_MS, CHARACTER_LOD_DISTANCE, instantiateCharacter, loadCharacter, locomotion, setCharacterQuality } from "../../src/client/scene/characters";

describe("GLB characters", () => {
  for (const kind of ["mouse", "cat"] as const)
    it(`${kind}: two instances with their own tint, clips and LODs`, async () => {
      const scene = new Scene(new NullEngine());
      const container = await loadCharacter(scene, kind, new Uint8Array(readFileSync(`public/assets/character/${kind}.glb`)));
      expect(container).not.toBeNull();
      const a = instantiateCharacter(container!, "a", new Color3(1, 0, 0));
      const b = instantiateCharacter(container!, "b", new Color3(0, 0, 1));
      const tint = (i: typeof a) => i.meshes.map((m) => m.material as PBRMaterial | null).find((m) => m && /player$/.test(m.name))!.albedoColor;
      expect(tint(a).r).toBe(1);
      expect(tint(b).b).toBe(1);
      for (const c of ["idle", "walk", "run", "jump", kind === "cat" ? "catch" : "caught"]) expect(a.clips.has(c), c).toBe(true);
      a.play("walk");
      expect(a.clips.get("walk")!.isPlaying).toBe(true);
      expect(b.clips.get("walk")!.isPlaying).toBeFalsy();
      expect(a.meshes.filter((m) => /_LOD0_primitive\d$/.test(m.name) && (m as unknown as { getLODLevels(): unknown[] }).getLODLevels().length === 1)).toHaveLength(2);
      a.dispose();
      b.dispose();
    });

  for (const [name, speed] of [["standing", 0], ["walking", MOVE.carrierSpeed]] as const)
    it(`a mouse with cheese, ${name}: both paws stay under it`, async () => {
      const scene = new Scene(new NullEngine());
      scene.useConstantAnimationDeltaTime = true;
      new FreeCamera("c", Vector3.Zero(), scene);
      await loadCharacter(scene, "mouse", new Uint8Array(readFileSync("public/assets/character/mouse.glb")));
      const a = createAvatar(scene, "mouse", 0xffffff, null, "m");
      await Promise.resolve();
      a.setCarrying(true);
      const mesh = a.root.getChildMeshes(false).find((m) => /_LOD0_primitive0$/.test(m.name))!;
      const joints = mesh.getVerticesData("matricesIndices")!;
      const weights = mesh.getVerticesData("matricesWeights")!;
      // Until the clip has faded in, then a whole round of either.
      for (let i = 0; i < 150; i++) {
        a.setPose([0, 0, 0], 0, speed, false);
        scene.render();
        if (i < 30 || i % 6) continue;
        mesh.skeleton!.prepare(true);
        const at = mesh.getPositionData(true)!;
        const m = mesh.computeWorldMatrix(true);
        for (const s of [-1, 1]) {
          const paw = mesh.skeleton!.bones.filter((b) => b.name === `hand${s}` || b.name === `fingers${s}`).map((b) => b.getIndex());
          let top = 0;
          for (let v = 0; v < at.length / 3; v++)
            if (paw.includes(joints[v * 4]!) && weights[v * 4]! > 0.6) top = Math.max(top, Vector3.TransformCoordinates(Vector3.FromArray(at, v * 3), m).y);
          expect(Math.abs(top - CARRY_HEIGHT), `paw ${s}, frame ${i}`).toBeLessThan(0.008);
        }
      }
      scene.dispose();
    });

  it("the cat's catch keys land on the server's wind-up and sweep end", async () => {
    const scene = new Scene(new NullEngine());
    const c = (await loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb"))))!;
    const g = c.animationGroups.find((x) => /catch$/.test(x.name))!;
    const grip = g.targetedAnimations.find((t) => (t.target as { name?: string }).name === "hand1")!; // the paw that holds the net
    const fps = grip.animation.framePerSecond;
    const ms = grip.animation.getKeys().map((k) => Math.round(((k.frame - g.from) / fps) * 1000));
    for (const want of [NET.windUpMs, NET.windUpMs + NET.swingMs]) expect(ms.some((m) => Math.abs(m - want) <= 5), `${want} in ${ms}`).toBe(true);
    // Templates do not play.
    expect(c.animationGroups.some((x) => x.isPlaying)).toBe(false);
  });

  it("a second swing restarts the catch; a late start begins mid-clip; untouched bones go back to rest", async () => {
    const scene = new Scene(new NullEngine());
    const c = (await loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb"))))!;
    const a = instantiateCharacter(c, "a", new Color3(1, 1, 1));
    a.play("run");
    const g = () => scene.animationGroups.find((x) => x.name.endsWith("-upper"))!;
    a.action("catch");
    g().goToFrame(g().from + 12);
    a.action("catch");
    expect(g().animatables[0]!.masterFrame).toBeLessThan(g().from + 1);
    a.action("catch", 300);
    const late = () => expect(g().animatables[0]!.masterFrame).toBeCloseTo(g().from + 0.3 * g().targetedAnimations[0]!.animation.framePerSecond, 0);
    late();
    // Not twice as far in on the frame that shows it.
    new FreeCamera("c", Vector3.Zero(), scene);
    scene.render();
    late();
    // Rest pose: run moves the legs; a clip that does not key a node puts it back.
    const run = a.clips.get("run")!;
    const leg = [...run.targetedAnimations].map((t) => t.target as { name: string; rotationQuaternion: { toString(): string } | null }).find((t) => t.name === "leg-1")!;
    const before = leg.rotationQuaternion?.toString();
    run.goToFrame(run.from + 10);
    a.play("idle");
    const idleKeysLeg = a.clips.get("idle")!.targetedAnimations.some((t) => t.target === leg);
    if (!idleKeysLeg) expect(leg.rotationQuaternion?.toString()).toBe(before);
    a.dispose();
  });

  it("picks clips by speed and air, and fits the catch clip to the net", () => {
    expect(locomotion(0, false, "mouse")).toBe("idle");
    expect(locomotion(1, false, "mouse")).toBe("walk");
    expect(locomotion(3, false, "mouse")).toBe("run");
    expect(locomotion(3, true, "cat")).toBe("jump");
    expect(CATCH_WINDUP_END_MS).toBe(NET.windUpMs);
    expect(CATCH_SWEEP_END_MS).toBe(NET.windUpMs + NET.swingMs);
  });
});

describe("GLB characters, re-review of PR #40", () => {
  async function cat() {
    const scene = new Scene(new NullEngine());
    const c = (await loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb"))))!;
    return { scene, a: instantiateCharacter(c, "a", new Color3(1, 1, 1)) };
  }
  const paused = (scene: Scene) => scene.animatables.filter((x) => !x.animationStarted || (x as unknown as { _paused?: boolean })._paused).length;

  it("after a swing ends, only the gait plays again, whole", async () => {
    const { scene, a } = await cat();
    a.play("run");
    a.action("catch");
    a.play("idle");
    a.clips.get("catch")!; // the upper copy ends:
    const upper = scene.animationGroups.find((g) => g.name.endsWith("-upper"))!;
    upper.goToFrame(upper.to);
    upper.onAnimationGroupEndObservable.notifyObservers(upper);
    a.play("run");
    expect(a.playingNames.every((n) => /run$/.test(n))).toBe(true);
    // Every animatable left belongs to the whole run clip: nothing paused or stale.
    const runTargets = new Set(a.clips.get("run")!.targetedAnimations.map((t) => t.target));
    expect(scene.animatables.every((x) => runTargets.has(x.target))).toBe(true);
    expect(scene.animatables.length).toBe(a.clips.get("run")!.targetedAnimations.length);
    void paused;
  });

  it("a second swing keeps the legs' gait and its own upper body, through a gait change to its end", async () => {
    const { scene, a } = await cat();
    const upper = () => scene.animationGroups.find((g) => g.name.endsWith("-upper"))!;
    const full = a.clips.get("run")!;
    // Counted at the source: the whole run clip must not start again under the second swing.
    let restarts = 0;
    a.play("run");
    full.onAnimationGroupPlayObservable.add(() => restarts++);
    a.action("catch");
    const swinging = [...a.playingNames].sort();
    const count = scene.animatables.length;
    a.action("catch");
    expect(restarts).toBe(0);
    expect(full.isPlaying).toBe(false);
    expect([...a.playingNames].sort()).toEqual(swinging);
    expect(scene.animatables.length).toBe(count);
    a.play("walk");
    expect(a.playingNames.some((n) => n.endsWith("-upper"))).toBe(true);
    expect(a.clips.get("walk")!.isPlaying).toBeFalsy();
    upper().onAnimationGroupEndObservable.notifyObservers(upper());
    expect(a.playingNames.every((n) => /walk$/.test(n))).toBe(true);
    expect(upper().isPlaying).toBe(false);
  });

  it("jump, catch and run cycles never pile up animatables", async () => {
    const { scene, a } = await cat();
    const counts: number[] = [];
    for (let i = 0; i < 4; i++) {
      a.play("jump");
      a.action("catch");
      const upper = scene.animationGroups.find((g) => g.name.endsWith("-upper"))!;
      upper.onAnimationGroupEndObservable.notifyObservers(upper);
      a.play("run");
      counts.push(scene.animatables.length);
    }
    expect(new Set(counts).size).toBe(1);
  });

  it("a property the playing clips do not key goes back to rest when the clips change", async () => {
    const { a } = await cat();
    const idle = a.clips.get("idle")!;
    const run = a.clips.get("run")!;
    const runKeys = new Set(run.targetedAnimations.map((t) => `${(t.target as { uniqueId: number }).uniqueId}:${t.animation.targetProperty}`));
    const only = idle.targetedAnimations.find((t) => !runKeys.has(`${(t.target as { uniqueId: number }).uniqueId}:${t.animation.targetProperty}`));
    if (!only) return;
    const target = only.target as Record<string, { clone(): unknown; equals?(o: unknown): boolean } | number>;
    const prop = only.animation.targetProperty;
    const rest = (target[prop] as { clone(): unknown }).clone?.() ?? target[prop];
    a.play("idle");
    idle.goToFrame(idle.from + (idle.to - idle.from) / 2);
    a.play("run");
    const now = target[prop] as { equals?(o: unknown): boolean };
    expect(now.equals ? now.equals(rest) : now === rest).toBe(true);
  });

  it("a ghost and a mouse that is turning are see-through, and solid again after it", async () => {
    const scene = new Scene(new NullEngine());
    await loadCharacter(scene, "mouse", new Uint8Array(readFileSync("public/assets/character/mouse.glb")));
    const a = createAvatar(scene, "mouse", 0xff0000, null, "m");
    await Promise.resolve();
    const near = () => a.root.getChildMeshes(false).filter((m) => /_LOD0_primitive\d$/.test(m.name));
    const clear = () => near().map((m) => m.material!.needAlphaBlendingForMesh(m) && m.visibility < 1);
    expect(near()).toHaveLength(2);
    expect(clear()).toEqual([false, false]);
    a.setGhost(true);
    expect(clear()).toEqual([true, true]);
    a.setGhost(false);
    expect(clear()).toEqual([false, false]);
    a.setShape(0.7, 0.8);
    expect(clear()).toEqual([true, true]);
    a.setShape(1, 1);
    expect(clear()).toEqual([false, false]);
    // What cuts out the cords of the net and the whiskers stays on all the while.
    expect(near().some((m) => m.material!.needAlphaTestingForMesh(m))).toBe(true);
  });

  it("the lighter model takes over sooner on a lower graphics level, also for who is there already", async () => {
    const scene = new Scene(new NullEngine());
    const c = (await loadCharacter(scene, "mouse", new Uint8Array(readFileSync("public/assets/character/mouse.glb"))))!;
    const at = (i: ReturnType<typeof instantiateCharacter>) => i.meshes.flatMap((m) => (m as unknown as { getLODLevels(): { distanceOrScreenCoverage: number }[] }).getLODLevels?.() ?? []).map((l) => l.distanceOrScreenCoverage);
    const a = instantiateCharacter(c, "a", new Color3(1, 1, 1));
    setCharacterQuality(scene, "low");
    const b = instantiateCharacter(c, "b", new Color3(1, 1, 1));
    for (const i of [a, b]) expect(at(i)).toEqual([CHARACTER_LOD_DISTANCE.low, CHARACTER_LOD_DISTANCE.low]);
    expect(CHARACTER_LOD_DISTANCE.low).toBeLessThan(CHARACTER_LOD_DISTANCE.high);
  });
});
