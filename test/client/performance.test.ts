import * as T from "three";
import { describe, it, expect } from "vitest";
import { makeMouse, makeGhost, makeSeeker, makeNet } from "../../src/client/art/characters";
import { attack, MISS_HOLD_MS, netTriangles, SWEEP_END } from "../../src/client/game/net";
import { ViewPaws } from "../../src/client/game/view-paws";
const point = (o: T.Object3D, name: string) => o.getObjectByName(name)!.getWorldPosition(new T.Vector3());
const rest = { speed: 0, airborne: false };
describe("Prime Time performance", () => {
  it("binds normalized skins with shared joint weights at every LOD, including antenna and active net", () => {
    for (const bot of [true, false])
      for (const rig of [makeMouse(0xff0011, bot), makeSeeker(0x33ffee, bot, makeNet()), makeGhost(0x55ff11, bot)]) {
        const body = rig.root.getObjectByName("body") as T.SkinnedMesh;
        expect(body.skeleton.bones.length).toBeLessThanOrEqual(48);
        for (const [distance, budget] of [
          [0, 2999],
          [9, 1800],
          [16, 1050],
          [8, 1800],
          [7, 2999],
        ] as const) {
          rig.update(1 / 30, { ...rest, distance });
          const total = rig.triangles() + (rig.net ? netTriangles(rig.net) + 24 : 0);
          expect(total).toBeLessThanOrEqual(budget);
          const weights = body.geometry.getAttribute("skinWeight"),
            indices = body.geometry.getAttribute("skinIndex");
          let bad = 0,
            blended = 0;
          for (let i = 0; i < weights.count; i++) {
            if (Math.abs(weights.getX(i) + weights.getY(i) - 1) > 0.0001 || Math.max(indices.getX(i), indices.getY(i)) >= body.skeleton.bones.length) bad++;
            if (weights.getY(i) > 0) blended++;
          }
          expect(bad).toBe(0);
          expect(blended).toBeGreaterThan(0);
        }
        rig.dispose();
      }
  });
  it("holds the planted foot in world space through turns at 30 and 60 Hz", () => {
    for (const fps of [30, 60])
      for (const rig of [makeMouse(1), makeSeeker(1, false, makeNet())]) {
        let last: T.Vector3 | undefined,
          locked = 0;
        for (let i = 0; i < fps * 3; i++) {
          rig.root.position.z = (-i * 1.25) / fps;
          rig.root.rotation.y = 0.27 * Math.sin(i / fps);
          rig.update(1 / fps, { speed: 1.25, world: true, airborne: false, distance: (i / fps) * 8 });
          const foot = point(rig.root, "footR");
          if (last && foot.y <= (rig.kind === "mouse" ? 0.018 : 0.05) + 1e-6 && Math.abs(foot.y - last.y) < 1e-6) {
            expect(foot.distanceTo(last)).toBeLessThan(0.0001);
            locked++;
          }
          last = foot;
        }
        expect(locked).toBeGreaterThan(fps * 0.45);
      }
  });
  it("ties the hand to the shaft on late shots and releases the hold for another input", () => {
    const r = makeSeeker(1, false, makeNet());
    const hands = new ViewPaws();
    r.play("catch");
    for (const ms of [120, 250, 375, 410, 565]) {
      r.update(0.016, { ...rest, swingMs: ms });
      const pivot = r.net!.getObjectByName("netPivot")!;
      const grip = pivot.localToWorld(new T.Vector3(0, 0, -0.105));
      expect(point(r.root, "pawR").distanceTo(grip)).toBeLessThan(0.005);
      expect(pivot.rotation.y).toBeCloseTo(attack(ms).angles[1]);
      hands.update(ms, ms, false, false, 1.8);
      expect(
        hands.net
          .getObjectByName("netPivot")!
          .localToWorld(new T.Vector3(0, 0, -0.105))
          .distanceTo(hands.right.position),
      ).toBeLessThan(0.005);
    }
    expect(attack(SWEEP_END + MISS_HOLD_MS - 1).reach).toBe(1);
    hands.update(570, 570, false, true, 1.8);
    hands.update(635, 635, false, false, 1.8);
    expect(hands.right.position.x).toBeGreaterThan(-0.08);
    hands.update(650, 0, false, true, 1.8);
    expect(hands.right.position.x).toBeGreaterThan(0.25);
    r.play("catch");
    r.update(0.001, rest);
    expect(r.current).toBe("catch");
    hands.dispose();
    r.dispose();
  });
});

describe("action contacts", () => {
  it("keeps the falling mouse, its tail, and the sweeping net above the floor", () => {
    const p = new T.Vector3();
    for (const rig of [makeMouse(1, true), makeSeeker(1, true, makeNet())]) {
      rig.play(rig.net ? "catch" : "caught");
      const mesh = (rig.net ?? rig.root).getObjectByName(rig.net ? "netMesh" : "body") as T.SkinnedMesh;
      let low = Infinity;
      for (let i = 0; i < 32; i++) {
        rig.update(1 / 30, rest);
        rig.root.updateMatrixWorld(true);
        for (let j = 0; j < mesh.geometry.getAttribute("position").count; j++) {
          low = Math.min(low, mesh.getVertexPosition(j, p).applyMatrix4(mesh.matrixWorld).y);
        }
      }
      expect(low).toBeGreaterThan(-0.005);
      rig.dispose();
    }
  });
  it("keeps the interrupted disguise pose and resumes from it", () => {
    const r = makeMouse(1);
    const bone = r.root.getObjectByName("pose")!;
    r.play("disguise");
    r.update(0.15, rest);
    const before = bone.quaternion.clone(),
      scale = bone.scale.x;
    r.play("reveal");
    r.update(0, rest);
    expect(bone.quaternion.angleTo(before)).toBeCloseTo(0);
    expect(bone.scale.x).toBeCloseTo(scale);
    r.update(0.3, rest);
    expect(bone.scale.x).toBe(1);
    r.dispose();
  });
  it("keeps the paws on the load through takeoff and landing, and visits air only once", () => {
    const r = makeMouse(1);
    const clips: string[] = [];
    for (let i = 0; i < 60; i++) {
      r.update(1 / 60, { speed: 2.25, carrying: true, airborne: i >= 15 && i < 45, vertical: 3 - i / 10 });
      if (clips.at(-1) !== r.current) clips.push(r.current);
      if (i < 14) continue;
      const load = point(r.root, "load");
      for (const side of ["L", "R"]) {
        const paw = point(r.root, "paw" + side);
        expect(Math.abs(paw.x - load.x)).toBeCloseTo(0.184 * 0.36, 5);
        expect(paw.y - load.y).toBeCloseTo(-0.038 * 0.36, 5);
      }
    }
    expect(clips).toEqual(["carry", "jump", "air", "land", "carry"]);
    r.dispose();
  });
  it("keeps the idle hoop inside the frustum and away from the reticle", () => {
    const hands = new ViewPaws();
    for (const aspect of [4 / 3, 16 / 9, 19.5 / 9]) {
      const camera = new T.PerspectiveCamera(70, aspect, 0.03, 120);
      camera.add(hands.root);
      hands.update(0, -1, false, false, aspect);
      camera.updateMatrixWorld(true);
      const hoop = hands.net.getObjectByName("netPivot")!;
      for (let i = 0; i < 32; i++) {
        const p = hoop.localToWorld(new T.Vector3(0.26 * Math.cos(i), 0, -1.1 + 0.26 * Math.sin(i))).project(camera);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(1);
        expect(Math.hypot(p.x, p.y)).toBeGreaterThan(0.1);
      }
    }
    hands.dispose();
  });
});
