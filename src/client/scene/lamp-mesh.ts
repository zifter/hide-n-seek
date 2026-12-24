// The glass and frames of the lamps of an evening round and the cat's lantern (OpenSpec lights-out), made in code. All lamps of
// a house are one mesh, so they cost one draw call.
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import type { MapRoom } from "../../shared/maps/types";
import { glowsAsLamp } from "./ambient-shade";
import { LAMPS, placeLamp } from "../../shared/lamps";
import type { Rgb } from "./lamps";
import { matte } from "./materials";

/** Vertex paint: what is this bright and warm is glass and glows (ambient-shade.ts). */
const GLASS: Rgb = [1, 0.78, 0.46];
const FRAME: Rgb = [0.2, 0.1, 0.045];

function turned(scene: Scene, points: readonly (readonly [y: number, r: number])[], paint: Rgb, at: Vec3): Mesh {
  const m = CreateLathe("lamp", { shape: points.map(([y, r]) => new Vector3(r, y, 0)), tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene);
  m.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: m.getTotalVertices() }, () => [...paint, 1]).flat());
  m.position.set(...at);
  return m;
}

const ball = (r: number): [number, number][] => Array.from({ length: 11 }, (_, i) => [-Math.cos((i / 10) * Math.PI) * r, Math.max(0.0005, Math.sin((i / 10) * Math.PI) * r)]);

/** All lamps of a map in one mesh. */
export function lampMesh(scene: Scene, rooms: readonly MapRoom[]): Mesh {
  const parts = rooms.flatMap((r) => LAMPS[r.id].flatMap((l) => {
    const at = placeLamp(r, l);
    switch (l.kind) {
      case "glass":
        return [turned(scene, [[0, 0.224], [-0.012, 0.2], [-0.018, 0.12], [-0.02, 0.0005]], GLASS, at)];
      case "flush":
        return [turned(scene, [[0, 0.25], [-0.03, 0.25], [-0.045, 0.235], [-0.045, 0.2]], FRAME, at), turned(scene, [[-0.04, 0.215], [-0.075, 0.18], [-0.095, 0.1], [-0.1, 0.0005]], GLASS, at)];
      case "bulb":
        return [turned(scene, ball(0.045), GLASS, at)];
      case "flame":
        return [turned(scene, ball(0.045), GLASS, at)];
      case "ball":
        return [turned(scene, [[(l.cord ?? 0), 0.008], [0.15, 0.008]], FRAME, at), turned(scene, [[0.17, 0.0005], [0.17, 0.045], [0.12, 0.075]], FRAME, at), turned(scene, ball(0.15), GLASS, at)];
    }
  }));
  const mesh = Mesh.MergeMeshes(parts, true, true)!;
  mesh.name = "lamps";
  mesh.isPickable = false;
  mesh.material = matte(scene, "lamps", Color3.White(), 0.5);
  glowsAsLamp(mesh.material);
  mesh.freezeWorldMatrix();
  return mesh;
}

const lanterns = new WeakMap<Scene, Mesh>();

/** The same lantern for the cats one sees: all of them together are one draw. */
export function lanternCopy(scene: Scene): InstancedMesh {
  let first = lanterns.get(scene);
  if (!first || first.isDisposed()) {
    first = lanternMesh(scene);
    // The models are mirrored on import, and only what is mirrored alike goes into one draw.
    first.scaling.z = -1;
    first.computeWorldMatrix(true);
    first.setEnabled(false);
    lanterns.set(scene, first);
  }
  const lantern = first.createInstance("lantern");
  lantern.isPickable = false;
  return lantern;
}

/** The small lantern on the cat's net, hanging down from y = 0. */
export function lanternMesh(scene: Scene): Mesh {
  const at: Vec3 = [0, 0, 0];
  const parts = [
    turned(scene, [[0, 0.004], [-0.035, 0.004]], FRAME, at),
    turned(scene, [[-0.03, 0.0005], [-0.035, 0.014], [-0.05, 0.034], [-0.054, 0.034]], FRAME, at),
    turned(scene, [[-0.052, 0.02], [-0.068, 0.028], [-0.09, 0.028], [-0.106, 0.02]], GLASS, at),
    turned(scene, [[-0.104, 0.034], [-0.116, 0.036], [-0.12, 0.03], [-0.12, 0.0005]], FRAME, at),
  ];
  const mesh = Mesh.MergeMeshes(parts, true, true)!;
  mesh.name = "lantern";
  mesh.isPickable = false;
  mesh.material = matte(scene, "lantern", Color3.White(), 0.5);
  glowsAsLamp(mesh.material, "lantern");
  return mesh;
}
