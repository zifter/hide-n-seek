// Meshes made of map boxes: placeholders, the collision overlay and the sun's wall shadow.
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Box } from "../../shared/geom";

function boxMesh(scene: Scene, name: string, b: Box): Mesh {
  const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] as const;
  const m = CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
  m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  return m;
}

/** One merged mesh of boxes, or null for none. */
export function mergedBoxes(scene: Scene, name: string, boxes: readonly Box[]): Mesh | null {
  if (!boxes.length) return null;
  const parts = boxes.map((b, i) => boxMesh(scene, `${name}-${i}`, b));
  const merged = parts.length === 1 ? parts[0]! : Mesh.MergeMeshes(parts, true, true);
  if (!merged) return null;
  merged.name = name;
  return merged;
}
