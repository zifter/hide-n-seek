// Scene code against Babylon's NullEngine (no GPU).
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { attachToSlot } from "../../src/client/scene/map-view";

/** What the glTF importer builds: a `__root__` that turns glTF's right-handed frame into Babylon's. */
function importedAsset(scene: Scene, partZ: number): { root: Mesh; part: Mesh } {
  const root = new Mesh("__root__", scene);
  root.rotationQuaternion = new Quaternion(0, 1, 0, 0);
  root.scaling = new Vector3(1, 1, -1);
  const part = new Mesh("back", scene);
  part.parent = root;
  part.position = new Vector3(0, 0, partZ);
  return { root, part };
}

describe("GLB placement", () => {
  const scene = new Scene(new NullEngine());

  it("keeps the Z reflection and drops the half turn, as the kit expects: a part at glTF +z lands at -z", () => {
    const { root, part } = importedAsset(scene, 0.3);
    const slot = attachToSlot(scene, { slot: "a", pos: [5, 0, 5], yaw: 0 }, root);
    slot.computeWorldMatrix(true);
    root.computeWorldMatrix(true);
    const p = part.computeWorldMatrix(true).getTranslation();
    expect(p.z).toBeCloseTo(4.7, 6);
    expect(p.x).toBeCloseTo(5, 6);
  });

  it("turns it with the slot's quarter turn", () => {
    const { root, part } = importedAsset(scene, 0.3);
    const slot = attachToSlot(scene, { slot: "b", pos: [5, 0, 5], yaw: Math.PI / 2 }, root);
    slot.computeWorldMatrix(true);
    root.computeWorldMatrix(true);
    const p = part.computeWorldMatrix(true).getTranslation();
    expect(p.x).toBeCloseTo(4.7, 6);
    expect(p.z).toBeCloseTo(5, 6);
  });
});
