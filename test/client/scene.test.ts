import { describe, expect, it } from "vitest";
import { box } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { wireLods } from "../../src/client/scene/assets";
import { MOUSE_CAM, thirdPersonEye, viewDir } from "../../src/client/scene/camera";
import { shadowMapSize } from "../../src/client/scene/lights";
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

  it("stays under the kitchen table when the mouse hides there", () => {
    const pivot: [number, number, number] = [10.8, MOUSE_CAM.pivot, 2.5];
    const eye = thirdPersonEye(pivot, 0, 0.6, FLAT.boxes);
    expect(eye[1]).toBeLessThan(0.72);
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
});

describe("quality", () => {
  it("uses a 2048 shadow map and DPR 2 on High, 1024 and DPR 1.5 on Low", () => {
    expect(shadowMapSize("high")).toBe(2048);
    expect(shadowMapSize("low")).toBe(1024);
    expect(pixelRatioCap("high")).toBe(2);
    expect(pixelRatioCap("low")).toBe(1.5);
  });
});
