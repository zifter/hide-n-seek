import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import "@babylonjs/loaders/glTF/index.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";

for (const kind of ["mouse", "cat"])
  test(kind + " planted feet and pose handoff", async () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const data = readFileSync(
        new URL("../public/assets/character/" + kind + ".glb", import.meta.url),
      );
      const rig = await ImportMeshAsync(new Uint8Array(data), scene, {
        pluginExtension: ".glb",
      });
      function play(name) {
        for (const a of rig.animationGroups) a.stop();
        const g = rig.animationGroups.find((x) => x.name === name);
        g.start(false);
        g.pause();
        return g;
      }
      const run = play("run"),
        fps = run.targetedAnimations[0].animation.framePerSecond;
      const lods = rig.meshes.filter((m) => m.name.endsWith("primitive0"));
      expect(lods).toHaveLength(2);
      for (const mesh of lods) {
        for (const s of [-1, 1]) {
          const foot = mesh.skeleton.bones
            .find((b) => b.name === "foot" + s)
            .getTransformNode();
          const mid = ((s === 1 ? 0.25 : 0.75) * run.to) / fps;
          const samples = [];
          // avatar.ts plays run at speed / 3. In authored time the root thus
          // advances 3 m/s toward -Z, including for the faster cat.
          const half = kind === "cat" ? 0.05 : 0.018;
          for (let i = -20; i <= 20; i++) {
            const t = mid + (half * i) / 20;
            run.goToFrame(t * fps);
            const point = foot.computeWorldMatrix(true).getTranslation();
            point.z -= 3 * t;
            samples.push(point);
          }
          const drift = Math.max(
            ...samples.flatMap((a) =>
              samples.map((b) => Vector3.Distance(a, b)),
            ),
          );
          expect(drift, mesh.name + " foot" + s).toBeLessThan(0.01);
        }
      }
      if (kind === "mouse") {
        const head = rig.transformNodes.find((n) => n.name === "head");
        const caught = play("caught");
        caught.goToFrame(caught.to);
        const last = head.computeWorldMatrix(true).getTranslation();
        play("idle").goToFrame(0);
        expect(
          Vector3.Distance(
            last,
            head.computeWorldMatrix(true).getTranslation(),
          ),
        ).toBeLessThan(0.001);
      }
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
