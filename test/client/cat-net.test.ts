// The net of the cat as it is drawn (OpenSpec refine-characters), in its own view and seen by others, against the rule it
// catches by (net-check.ts).
import { readFileSync } from "node:fs";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOVE, NET } from "../../src/shared/constants";
import { swingCatches } from "../../src/shared/net-check";
import { createAvatar, type Avatar } from "../../src/client/scene/avatar";
import { CATCH_SWEEP_END_MS, loadCharacter } from "../../src/client/scene/characters";
import { createFirstPersonNet } from "../../src/client/scene/fp-net";

let scene: Scene;
let camera: FreeCamera;
beforeEach(async () => {
  scene = new Scene(new NullEngine());
  // 16 ms a frame, whatever the clock says.
  scene.useConstantAnimationDeltaTime = true;
  camera = new FreeCamera("c", new Vector3(0, NET.eye, 0), scene);
  await loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb")));
});
afterEach(() => scene.dispose());

const FRAME = 16;
/** From the bone at the end of the stick to the middle of the hoop, in the frame of the model (characters.py). */
const TO_MIDDLE = new Vector3(0, 0, -0.208);
const node = (a: Avatar, name: string) => a.root.getChildTransformNodes(false).find((n) => n.name === name)!;
const hoopAt = (hoop: TransformNode) => {
  const m = hoop.computeWorldMatrix(true);
  const rim = Array.from({ length: 24 }, (_, i) => (i / 24) * 2 * Math.PI).map((w) => Vector3.TransformCoordinates(TO_MIDDLE.add(new Vector3(Math.sin(w) * NET.hoop, 0, Math.cos(w) * NET.hoop)), m));
  return { middle: Vector3.TransformCoordinates(TO_MIDDLE, m), lowest: Math.min(...rim.map((p) => p.y)) };
};

describe("the net of another cat", () => {
  const GAITS = [["standing", 0, false], ["walking", 1.6, false], ["running", MOVE.catSpeed, false], ["in the air", 1.6, true]] as const;
  for (const [name, speed, air] of GAITS)
    it(`${name}: comes down where a cat catches, and not into the floor`, async () => {
      // Whatever step it swings in.
      for (const before of [30, 34, 38, 42]) {
        const a = createAvatar(scene, "cat", 0xffffff, null, `c${before}`);
        await Promise.resolve();
        const pose = () => a.setPose([0, 0, 0], 0, speed, air);
        pose();
        for (let i = 0; i < before; i++) {
          pose();
          scene.render();
        }
        a.swing();
        const hoop = node(a, "hoop");
        let far = 0;
        let near = Infinity;
        for (let ms = 0; ms <= 700; ms += FRAME) {
          pose();
          scene.render();
          const { middle, lowest } = hoopAt(hoop);
          expect(lowest, `rim at ${ms} ms`).toBeGreaterThan(0);
          if (ms < CATCH_SWEEP_END_MS || ms > 580) continue;
          // Flat on the floor and straight ahead.
          expect(middle.y, `${ms} ms`).toBeLessThan(0.14);
          expect(Math.abs(middle.x), `${ms} ms`).toBeLessThan(0.06);
          far = Math.max(far, middle.z);
          near = Math.min(near, middle.z);
        }
        expect(far).toBeGreaterThan(1.25);
        // A mouse in the middle of it is one the rule gives to a cat that looks at it, over all its way.
        for (const z of [near, far]) expect(swingCatches([0, 0, 0], { yaw: 0 }, [0, 0, z], [])).toBe(true);
        a.dispose();
      }
    });

  /** How far its hoop is from that of a cat that does not swing, and how far it went since the last frame, m, on each frame of the wind-up. */
  const windUp = async (speed: number, before: number, first: number, frame: number) => {
    scene.useConstantAnimationDeltaTime = false;
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    try {
      // Of one name: they breathe and step together.
      const [a, idle] = [0, 1].map(() => createAvatar(scene, "cat", 0xffffff, null, "c")) as [Avatar, Avatar];
      await Promise.resolve();
      const draw = (ms: number, swing = false) => {
        vi.advanceTimersByTime(ms);
        if (swing) a.swing(ms);
        for (const x of [a, idle]) x.setPose([0, 0, 0], 0, speed, false);
        scene.render();
      };
      const at = (x: Avatar) => hoopAt(node(x, "hoop")).middle;
      for (let t = 0; t < before; t += frame) draw(frame);
      const seen: { off: number; step: number }[] = [];
      let last = at(a);
      for (let t = first; t < NET.windUpMs; t += frame) {
        draw(t === first ? first : frame, t === first);
        seen.push({ off: Vector3.Distance(at(a), at(idle)), step: Vector3.Distance(at(a), last) });
        last = at(a);
      }
      a.dispose();
      idle.dispose();
      return seen;
    } finally {
      vi.useRealTimers();
    }
  };

  it("has visibly moved on the first frame after the message at 20 frames a second", async () => {
    for (const [first, least] of [[10, 0.05], [40, 0.15]] as const)
      for (const before of [1000, 1300]) expect((await windUp(0, before, first, 50))[0]!.off, `${first} ms after the message`).toBeGreaterThan(least);
  });

  it("begins its swing without a jerk at 60 frames a second, also when the cat runs", async () => {
    for (const speed of [0, 1.6, MOVE.catSpeed])
      for (const before of [1000, 1130, 1260, 1390]) {
        const [one, two, three] = await windUp(speed, before, 16, 16);
        // It gathers speed.
        expect(one!.step, `speed ${speed}, ${before}`).toBeLessThan(two!.step);
        expect(two!.step, `speed ${speed}, ${before}`).toBeLessThan(three!.step);
      }
  });

  it("its lantern hangs straight down in every clip and never sinks into the floor", async () => {
    const a = createAvatar(scene, "cat", 0xffffff, null, "c");
    a.setLantern(true);
    await Promise.resolve();
    const lantern = node(a, "hoop").getChildMeshes(true)[0]!;
    let frames = 0;
    for (const [speed, air, swing] of [[0, false, false], [1.6, false, false], [MOVE.catSpeed, false, false], [0, true, false], [MOVE.catSpeed, false, true], [0, false, true]] as const) {
      if (swing) a.swing();
      for (let i = 0; i < 55; i++, frames++) {
        scene.render();
        a.setPose([0, 0, 0], 0.7, speed, air);
        const up = Vector3.TransformNormal(Vector3.UpReadOnly, lantern.computeWorldMatrix(true)).normalize();
        expect((Math.acos(Math.min(1, up.y)) * 180) / Math.PI, `speed ${speed}, air ${air}, swing ${swing}, frame ${i}`).toBeLessThan(1);
        // It follows the net one frame later.
        const foot = lantern.getBoundingInfo().minimum.y;
        expect(Vector3.TransformCoordinates(new Vector3(0, foot, 0), lantern.computeWorldMatrix(true)).y, `speed ${speed}, swing ${swing}, frame ${i}`).toBeGreaterThan(-0.03);
      }
    }
    expect(frames).toBe(330);
  });
});

describe("what is over leaves nothing in the scene", () => {
  const LISTS = ["meshes", "transformNodes", "geometries", "materials", "textures", "skeletons", "animationGroups", "morphTargetManagers", "lights"] as const;
  const kept = () => Object.fromEntries(LISTS.map((k) => [k, scene[k].length]));
  /** The same as after the first time, however often it comes and goes. */
  const cycles = async (once: () => Promise<void>) => {
    await once();
    const after = kept();
    for (let i = 0; i < 8; i++) await once();
    expect(kept()).toEqual(after);
  };

  it("the cat's own net", async () => {
    await cycles(async () => {
      const net = createFirstPersonNet(scene, camera);
      net.setLantern(true);
      await Promise.resolve();
      expect(scene.meshes.some((m) => m.name === "fp-net-paw")).toBe(true);
      net.dispose();
    });
    expect(scene.morphTargetManagers).toHaveLength(0);
  });

  for (const kind of ["cat", "mouse"] as const)
    it(`a ${kind}`, async () => {
      if (kind === "mouse") await loadCharacter(scene, "mouse", new Uint8Array(readFileSync("public/assets/character/mouse.glb")));
      await cycles(async () => {
        const a = createAvatar(scene, kind, 0xffffff, null, "x");
        a.setLantern(true);
        await Promise.resolve();
        a.setPose([0, 0, 0], 0, 1.6, false);
        a.swing();
        a.caught();
        scene.render();
        a.setGhost(true);
        a.dispose();
      });
    });
});

describe("the net in the cat's own view", () => {
  /** The points of the rim, as they are drawn: the part of the net that is farthest out. */
  const drawn = (mesh: Mesh): Vector3[] => {
    const base = mesh.getVerticesData("position")!;
    const target = mesh.morphTargetManager!.getTarget(0);
    const long = target.getPositions()!;
    const m = mesh.computeWorldMatrix(true);
    return Array.from({ length: base.length / 3 }, (_, v) => Vector3.TransformCoordinates(new Vector3(...([0, 1, 2].map((k) => base[v * 3 + k]! + target.influence * (long[v * 3 + k]! - base[v * 3 + k]!)) as [number, number, number])), m));
  };

  for (const far of [0.7, 1.1, NET.reach])
    it(`is down in the middle of the view, ${far} m away and as wide as it catches`, async () => {
      const net = createFirstPersonNet(scene, camera);
      await Promise.resolve();
      const mesh = scene.meshes.find((m) => m.name === "fp-net-paw") as Mesh;
      expect(mesh).toBeDefined();
      camera.computeWorldMatrix();
      net.swing();
      net.aim(far);
      net.update(NET.windUpMs / 1000);
      const target = new Vector3(0, NET.eye, far);
      const points = drawn(mesh);
      // Across the look, the rim is widest at the two sides of its middle.
      const beside = points.filter((p) => Math.abs(p.z - far) < 0.03 && Math.abs(p.y - target.y) < 0.03 && p.x !== 0);
      const [left, right] = [Math.min(...beside.map((p) => p.x)), Math.max(...beside.map((p) => p.x))];
      expect((left + right) / 2).toBeCloseTo(0, 1);
      expect((right - left) / 2).toBeGreaterThan(NET.hoop - 0.02);
      expect((right - left) / 2).toBeLessThan(NET.hoop + 0.02);
      net.dispose();
    });
});
