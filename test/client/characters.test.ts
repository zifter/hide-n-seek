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

  it("picks clips by speed and air, and fits the catch clip to the net", () => {
    expect(locomotion(0, false, "mouse")).toBe("idle");
    expect(locomotion(1, false, "mouse")).toBe("walk");
    expect(locomotion(3, false, "mouse")).toBe("run");
    expect(locomotion(3, true, "cat")).toBe("jump");
    // The clip's keys (4.5 and 12 frames at 30 fps) land on the server's wind-up and sweep end.
    expect(CATCH_WINDUP_END_MS).toBe(NET.windUpMs);
    expect(CATCH_SWEEP_END_MS).toBe(NET.windUpMs + NET.swingMs);
  });
});
