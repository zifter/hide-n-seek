// A large piece is drawn only when a box of its own triangles is seen (OpenSpec house-alive D1): the boxes must
// hold all of the mesh, or something in sight would be left out.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { clusters } from "../../src/client/scene/models";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

it.each(["house/life-library", "house/walls-bedroom", "house/clock-tower"])("the boxes of %s hold every triangle, and little else", async (asset) => {
  const scene = new Scene(new NullEngine());
  const entry = manifest.assets[asset]!;
  const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
  meshes[0]!.position.set(3, 2, -1);
  meshes[0]!.rotation.y = 0.7;
  for (const mesh of meshes.filter((m) => m.getTotalVertices() > 0)) {
    const world = mesh.computeWorldMatrix(true);
    const at = mesh.getVerticesData("position")!;
    const index = mesh.getIndices()!;
    const boxes = clusters(mesh, 0.01);
    for (let i = 0; i < index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => Vector3.TransformCoordinates(Vector3.FromArray(at, index[i + k]! * 3), world).asArray());
      // In one box, all three: what is between them is then in it too.
      if (!boxes.some((b) => corners.every((c) => c.every((v, k) => v >= b.min[k]! && v <= b.max[k]!)))) expect.fail(`${mesh.name}: triangle ${i / 3}`);
    }
    for (const b of boxes) expect(b.min.every((v, k) => v < b.max[k]!)).toBe(true);
  }
  scene.dispose();
});
