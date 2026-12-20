import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { NET } from "../../src/shared/constants";
import { CATCH_SWEEP_END_MS, CATCH_WINDUP_END_MS, instantiateCharacter, loadCharacter, locomotion } from "../../src/client/scene/characters";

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

  it("the cat's catch keys land on the server's wind-up and sweep end", async () => {
    const scene = new Scene(new NullEngine());
    const c = (await loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb"))))!;
    const g = c.animationGroups.find((x) => /catch$/.test(x.name))!;
    const grip = g.targetedAnimations.find((t) => (t.target as { name?: string }).name === "grip")!;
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
    const g = a.clips.get("catch")!;
    a.play("run");
    a.action("catch");
    g.goToFrame(g.from + 12);
    a.action("catch");
    expect(g.animatables[0]!.fromFrame).toBeLessThan(g.from + 1);
    a.action("catch", 300);
    expect(g.animatables[0]!.fromFrame).toBeCloseTo(g.from + 0.3 * g.targetedAnimations[0]!.animation.framePerSecond, 0);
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
