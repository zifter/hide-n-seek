import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { box } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { wholeHouse } from "../../src/shared/maps/house";
import { firstHitFraction } from "../../src/shared/los";
import { wireLods } from "../../src/client/scene/assets";
import { CameraRig, CAT_EYE, LIFT, MOUSE_CAM, thirdPersonEye, viewDir } from "../../src/client/scene/camera";
import { swingPose } from "../../src/client/scene/fp-net";
import { emptyInput } from "../../src/client/input/input";
import { LocalPlayer } from "../../src/client/game/local-player";
import { rng } from "../../src/worker/bots/brain";
import { NET } from "../../src/shared/constants";
import { fitToBounds, shadowMapSize, sunBlockers } from "../../src/client/scene/lights";
import { pixelRatioCap } from "../../src/client/scene/stage";

describe("third-person camera", () => {
  it("stands the full distance behind in open space", () => {
    const eye = thirdPersonEye([0, 0.4, 0], 0, 0, []);
    expect(eye[2]).toBeCloseTo(-MOUSE_CAM.distance, 6);
  });

  it("is pulled in front of a wall behind the mouse", () => {
    const wall = [box(-5, 0, -0.6, 5, 3, -0.5)];
    const eye = thirdPersonEye([0, 0.4, 0], 0, 0, wall);
    expect(eye[2]).toBeGreaterThan(-0.5);
    expect(eye[2]).toBeCloseTo(-0.5 + MOUSE_CAM.margin, 6);
  });

  const inside = (p: number[]) => FLAT.boxes.some((b) => p.every((v, i) => v > b.min[i]! + 1e-9 && v < b.max[i]! - 1e-9));

  for (const spot of ["under-coffee-table", "under-kitchen-table", "under-bench"])
    it(`never puts the pivot or the eye inside a box at ${spot}`, () => {
      const s = FLAT.hidingSpots.find((h) => h.id === spot)!;
      const pivot: [number, number, number] = [s.pos[0], s.pos[1] + MOUSE_CAM.pivot, s.pos[2]];
      expect(inside(pivot)).toBe(false);
      for (let yaw = 0; yaw < 6.28; yaw += 0.5)
        for (const pitch of [-0.8, 0, 0.3, 0.8, 1.2]) expect(inside(thirdPersonEye(pivot, yaw, pitch, FLAT.boxes)), `yaw ${yaw} pitch ${pitch}`).toBe(false);
    });

  it("stays in front of a wall the mouse backs into", () => {
    // The south wall's inner face is z = 0; the mouse stands flush against it, looking north.
    const eye = thirdPersonEye([3, MOUSE_CAM.pivot, 0.16], 0, 0, FLAT.boxes);
    expect(eye[2]).toBeGreaterThan(0);
    expect(eye[2]).toBeLessThanOrEqual(0.16);
  });

  it("looks along +z at yaw 0 and down for positive pitch", () => {
    expect(viewDir(0, 0)).toEqual([0, -0, 1]);
    expect(viewDir(0, 0.5)[1]).toBeLessThan(0);
  });
});

describe("the camera over time (OpenSpec movement-feel)", () => {
  const camera = () => {
    const at = { pos: [0, 0, 0] as [number, number, number] };
    const cam = { position: { set: (x: number, y: number, z: number) => void (at.pos = [x, y, z]) }, rotation: { set: () => undefined } } as never;
    return { at, cam };
  };
  const dt = 1 / 60;

  it("never enters a wall or a piece of furniture on a long run through the flat", () => {
    const random = rng(7);
    const { at, cam } = camera();
    for (const spawn of FLAT.mouseSpawns.slice(0, 4)) {
      const p = new LocalPlayer("mouse", spawn.pos, random() * 6);
      const rig = new CameraRig();
      let turn = 0;
      for (let i = 0; i < 1800; i++) {
        if (i % 40 === 0) turn = (random() - 0.5) * 0.12;
        p.update(dt, { ...emptyInput(), moveZ: 1, lookYaw: turn, lookPitch: (random() - 0.5) * 0.1, jump: i % 50 === 0 }, FLAT);
        rig.update(cam, "mouse", { feet: p.drawPos(), yaw: p.yaw, pitch: p.pitch, stepped: p.stepped, landed: p.landed }, FLAT.boxes, dt);
        expect(FLAT.boxes.some((b) => at.pos.every((v, k) => v > b.min[k]! + 1e-6 && v < b.max[k]! - 1e-6)), `at ${at.pos}`).toBe(false);
      }
    }
  });

  it("comes in at once in front of a wall and goes back out slowly", () => {
    const { at, cam } = camera();
    const rig = new CameraRig();
    const wall = [box(-5, 0, -0.6, 5, 3, -0.5)];
    const f = { feet: [0, 0, 0] as [number, number, number], yaw: 0, pitch: 0 };
    rig.update(cam, "mouse", f, [], dt);
    expect(at.pos[2]).toBeCloseTo(-MOUSE_CAM.distance, 6);
    rig.update(cam, "mouse", f, wall, dt);
    expect(at.pos[2]).toBeGreaterThanOrEqual(-0.5 + MOUSE_CAM.margin - 1e-9);
    const near = rig.distance!;
    rig.update(cam, "mouse", f, [], dt);
    expect(rig.distance! - near).toBeLessThan(0.1);
    for (let i = 0; i < 90; i++) rig.update(cam, "mouse", f, [], dt);
    expect(rig.distance).toBeCloseTo(MOUSE_CAM.distance, 1);
  });

  it("does not draw the mouse when it would fill the view, without flicker at the limit", () => {
    const { cam } = camera();
    const rig = new CameraRig();
    // Under a low table: no room to rise over the mouse.
    const wallAt = (d: number) => [box(-5, 0, -d - MOUSE_CAM.margin - 0.1, 5, 3, -d - MOUSE_CAM.margin), box(-5, 0.42, -5, 5, 0.46, 5)];
    const at = (d: number) => {
      for (let i = 0; i < 120; i++) rig.update(cam, "mouse", { feet: [0, 0, 0], yaw: 0, pitch: 0 }, wallAt(d), dt);
      return rig.showsBody;
    };
    expect([at(0.55), at(0.45), at(0.55), at(0.65)]).toEqual([true, false, false, true]);
    // A disguise is smaller and stays in view longer.
    const object = (d: number) => (at(d), rig.showsObject);
    expect([object(0.45), object(0.2), object(0.27), object(0.35)]).toEqual([true, false, false, true]);
  });

  it("rises over the mouse as it backs against a wall, and comes back down (OpenSpec camera-over-the-mouse)", () => {
    const { at, cam } = camera();
    const rig = new CameraRig();
    const wall = [box(-5, 0, -0.3, 5, 3, -0.17)];
    let z = 2;
    // Walks to `to`, then stands there for a second.
    const walk = (to: number) => {
      for (let i = 0; i < 120; i++) {
        const was = rig.distance === null ? null : [...at.pos];
        z += Math.max(-3.4 * dt, Math.min(3.4 * dt, to - z));
        rig.update(cam, "mouse", { feet: [0, 0, z], yaw: 0, pitch: 0.2 }, wall, dt);
        if (was) expect(Math.hypot(...at.pos.map((v, k) => v - was[k]!)), `z ${z}`).toBeLessThan(0.12);
        expect(at.pos[2]).toBeGreaterThan(-0.17);
      }
      return at.pos[1]!;
    };
    const open = walk(2);
    expect(walk(0)).toBeGreaterThan(MOUSE_CAM.pivot + LIFT.height - 0.02);
    expect(rig.showsBody).toBe(true);
    expect(walk(2)).toBeCloseTo(open, 2);
  });

  it("stays low and does not jump when a mouse backs under a table", () => {
    for (const map of [FLAT, wholeHouse()]) {
      const { at, cam } = camera();
      const rig = new CameraRig();
      const p = new LocalPlayer("mouse", [3.2, 0, 2.4], 0);
      let was: number[] | null = null;
      for (let i = 0; i < 90; i++) {
        p.update(dt, { ...emptyInput(), moveZ: -1 }, map);
        rig.update(cam, "mouse", { feet: p.drawPos(), yaw: p.yaw, pitch: p.pitch, stepped: p.stepped, landed: p.landed }, map.boxes, dt);
        if (was) expect(Math.hypot(...at.pos.map((v, k) => v - was![k]!)), `frame ${i}`).toBeLessThan(0.15);
        was = [...at.pos];
      }
      expect(p.body.pos[2]).toBeLessThan(2.1);
    }
  });

  it("looks over a mug right behind the mouse, and does not rise when looking up from the floor", () => {
    const { at, cam } = camera();
    const rig = new CameraRig();
    const mug = box(-0.12, 0, -0.45, 0.12, 0.26, -0.2);
    const f = { feet: [0, 0, 0] as [number, number, number], yaw: 0, pitch: 0.25 };
    rig.update(cam, "mouse", f, [mug, box(-5, 0, -0.75, 5, 3, -0.65)], dt);
    expect(at.pos[1]).toBeGreaterThan(0.26 + 0.25);
    // Its own mouse stays in the picture, above the lower edge of the 1.1 rad high view.
    expect(Math.atan2(at.pos[1]! - 0.34, -at.pos[2]!) - f.pitch).toBeLessThan(1.1 / 2);
    rig.reset();
    rig.update(cam, "mouse", { ...f, pitch: -0.6 }, [box(-5, -0.2, -5, 5, 0, 5)], dt);
    expect(at.pos[1]).toBeLessThan(MOUSE_CAM.pivot);
  });

  it("hardly moves up for a chair leg passing by", () => {
    const { at, cam } = camera();
    const rig = new CameraRig();
    let top = 0;
    // 3.4 m/s to the side past a 5 cm leg 0.4 m behind.
    for (let i = 0; i < 60; i++) {
      const x = -1.7 + i * dt * 3.4;
      rig.update(cam, "mouse", { feet: [x, 0, 0], yaw: 0, pitch: 0 }, [box(-0.025, 0, -0.45, 0.025, 0.45, -0.4)], dt);
      top = Math.max(top, at.pos[1]!);
    }
    expect(top - MOUSE_CAM.pivot).toBeLessThan(0.25);
  });

  it("keeps clear of an edge beside the line of sight", () => {
    const { cam } = camera();
    const rig = new CameraRig();
    rig.update(cam, "mouse", { feet: [0, 0, 0], yaw: 0, pitch: 0 }, [box(0.05, 0, -1.2, 0.4, 2, -0.9)], dt);
    expect(rig.distance).toBeLessThan(0.95);
  });

  for (const fps of [30, 60, 90, 144])
    it(`goes up onto a book without a kick at ${fps} fps`, () => {
      const { at, cam } = camera();
      const rig = new CameraRig();
      const p = new LocalPlayer("mouse", [3.11, 0.45, 1.9], Math.PI / 2);
      p.pitch = 0;
      const ys: number[] = [];
      for (let i = 0; i < fps * 0.5; i++) {
        p.update(1 / fps, { ...emptyInput(), moveZ: i ? 1 : 0 }, FLAT);
        // Nothing behind the camera: only the step may move it up.
        rig.update(cam, "mouse", { feet: p.drawPos(), yaw: p.yaw, pitch: p.pitch, stepped: p.stepped, landed: p.landed }, [], 1 / fps);
        if (i && p.body.pos[1] < 0.449) break;
        ys.push(at.pos[1]);
      }
      const from = ys[0]!;
      const top = from + 0.096;
      expect(Math.min(...ys)).toBeGreaterThan(from - 1e-6);
      expect(Math.max(...ys)).toBeGreaterThan(from + 0.07);
      expect(Math.max(...ys)).toBeLessThan(top + 0.002);
      for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!, `frame ${i}`).toBeLessThan(0.096 * (1 - Math.exp(-1 / fps / 0.06)) + 0.004);
    });

  it("eases a step up, and dips on a landing unless motion is reduced", () => {
    const { at, cam } = camera();
    const rig = new CameraRig();
    rig.update(cam, "cat", { feet: [0, 0, 0], yaw: 0, pitch: 0 }, [], dt);
    rig.update(cam, "cat", { feet: [0, 0.1, 0], yaw: 0, pitch: 0, stepped: 0.1 }, [], dt);
    expect(at.pos[1]).toBeLessThan(CAT_EYE + 0.04);
    for (let i = 0; i < 40; i++) rig.update(cam, "cat", { feet: [0, 0.1, 0], yaw: 0, pitch: 0 }, [], dt);
    expect(at.pos[1]).toBeCloseTo(CAT_EYE + 0.1, 3);
    for (const still of [false, true]) {
      let low = Infinity;
      for (let i = 0; i < 60; i++) {
        rig.update(cam, "cat", { feet: [0, 0.1, 0], yaw: 0, pitch: 0, landed: i ? null : 4.6 }, [], dt, still);
        low = Math.min(low, at.pos[1] - CAT_EYE - 0.1);
      }
      if (still) expect(low).toBeGreaterThan(-1e-3);
      else expect(low).toBeLessThan(-0.01);
      expect(low).toBeGreaterThan(-0.06);
      expect(at.pos[1]).toBeCloseTo(CAT_EYE + 0.1, 3);
    }
  });
});

describe("the first-person net", () => {
  it("is down when the server judges the catch and back up when the swing is over", () => {
    expect(swingPose(0)).toBe(0);
    expect(swingPose(NET.windUpMs / 1000)).toBe(1);
    expect(Math.min(...Array.from({ length: 15 }, (_, i) => swingPose(i / 100)))).toBeLessThan(-0.2);
    expect(swingPose((NET.windUpMs + NET.swingMs) / 1000)).toBeCloseTo(0, 6);
  });
});

describe("GLB LODs", () => {
  it("pairs _LOD0 with _LOD1 by name", () => {
    const calls: [string, number, string][] = [];
    const mk = (name: string) => ({ name, addLODLevel: (d: number, m: { name: string }) => calls.push([name, d, m.name]) });
    const meshes = [mk("sofa_LOD0"), mk("sofa_LOD1"), mk("cushion_LOD0"), mk("frame")];
    expect(wireLods(meshes as never, 6)).toBe(1);
    expect(calls).toEqual([["sofa_LOD0", 6, "sofa_LOD1"]]);
  });

  it("pairs multi-primitive nodes primitive by primitive", () => {
    const calls: [string, string][] = [];
    const mk = (name: string) => ({ name, addLODLevel: (_d: number, m: { name: string }) => calls.push([name, m.name]) });
    const meshes = ["part_LOD0_primitive0", "part_LOD0_primitive1", "part_LOD1_primitive0", "part_LOD1_primitive1"].map(mk);
    expect(wireLods(meshes as never, 6)).toBe(2);
    expect(calls).toEqual([
      ["part_LOD0_primitive0", "part_LOD1_primitive0"],
      ["part_LOD0_primitive1", "part_LOD1_primitive1"],
    ]);
  });
});

describe("quality", () => {
  it("lowers the resolution and the sun's shadow map level by level", () => {
    expect(shadowMapSize("high")).toBe(2048);
    expect(shadowMapSize("low")).toBe(1024);
    expect(pixelRatioCap("high")).toBe(2);
    expect(pixelRatioCap("medium")).toBe(1.5);
    expect(pixelRatioCap("low")).toBe(1.25);
  });
});

describe("window sun", () => {
  const blockers = sunBlockers(FLAT);
  /** Whether the straight line from outside at `a` to `b` is free of what stops the sun. */
  const lit = (a: [number, number, number], b: [number, number, number]) => firstHitFraction(a, b, blockers) >= 1;

  it("passes through every pane and is stopped by the glazing bars, the wall and the roof", () => {
    expect(FLAT.windows).toHaveLength(12);
    for (const w of FLAT.windows) {
      const x = (w.min[0] + w.max[0]) / 2;
      const y = (w.min[1] + w.max[1]) / 2;
      expect(lit([x, y, -1], [x, y, 0.5]), `${x} ${y}`).toBe(true);
    }
    expect(lit([3.15 + 0.444, 1.3, -1], [3.15 + 0.444, 1.3, 0.5])).toBe(false);
    expect(lit([6, 1.3, -1], [6, 1.3, 0.5])).toBe(false);
    expect(lit([3, 5, 3], [3, 1, 3])).toBe(false);
  });

  it("only changes the outer wall that has the windows", () => {
    const walls = FLAT.boxes.filter((b) => b.kind === "wall");
    for (const w of walls.slice(1)) expect(blockers).toContain(w);
  });
});

describe("shadow frustum", () => {
  it("covers the whole map and does not move with the casters", () => {
    const scene = new Scene(new NullEngine());
    const light = new DirectionalLight("l", new Vector3(-0.35, -1, 0.45).normalize(), scene);
    light.position = new Vector3(11, 12, -1);
    fitToBounds(light, FLAT.bounds);
    const mesh = CreateBox("m", { size: 1 }, scene);
    const view = light.getViewMatrix()!;
    const proj = () => light.getProjectionMatrix(view, [mesh])!.asArray().slice();
    const before = proj();
    mesh.position.set(5, 0, 5);
    mesh.computeWorldMatrix(true);
    expect(proj()).toEqual(before);
    const m = view.multiply(light.getProjectionMatrix(view, [mesh])!);
    for (const x of [0, 14])
      for (const y of [0, 2.6])
        for (const z of [0, 10]) {
          const p = Vector3.TransformCoordinates(new Vector3(x, y, z), m);
          for (const v of [p.x, p.y, p.z]) expect(Math.abs(v)).toBeLessThanOrEqual(1);
        }
  });
});
