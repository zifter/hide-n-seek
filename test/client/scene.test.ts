import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { box } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { firstHitFraction } from "../../src/shared/los";
import { wireLods } from "../../src/client/scene/assets";
import { MOUSE_CAM, thirdPersonEye, viewDir } from "../../src/client/scene/camera";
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
