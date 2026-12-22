// The shadows of what stands still (OpenSpec improve-rendering D13): the casters of one room in one mesh that
// only the shadow maps draw. Each piece by itself would cost a draw in both of them, more than the picture itself.
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Scene } from "@babylonjs/core/scene";
import { SHADOW_ONLY_LAYER } from "./lights";

/** Meshes with something to draw, without the simpler versions of others among them. */
function whole(meshes: readonly AbstractMesh[]): AbstractMesh[] {
  const simpler = new Set(meshes.flatMap((m) => (m instanceof Mesh ? m.getLODLevels().map((l) => l.mesh) : [])));
  return meshes.filter((m) => m.getTotalVertices() > 0 && !simpler.has(m as Mesh));
}

/** One mesh with the shapes of all of these where they stand, or null when there are none. `material` must draw both sides. */
export function mergeCasters(scene: Scene, name: string, meshes: readonly AbstractMesh[], material: Material): Mesh | null {
  const parts = whole(meshes).flatMap((m) => {
    const positions = m.getVerticesData(VertexBuffer.PositionKind);
    const normals = m.getVerticesData(VertexBuffer.NormalKind);
    const indices = m.getIndices();
    return positions && normals && indices ? [{ positions, normals, indices, world: m.computeWorldMatrix(true) }] : [];
  });
  if (!parts.length) return null;
  const vertices = parts.reduce((n, p) => n + p.positions.length, 0);
  const data = new VertexData();
  const positions = (data.positions = new Float32Array(vertices));
  const normals = (data.normals = new Float32Array(vertices));
  const indices = (data.indices = new Uint32Array(parts.reduce((n, p) => n + p.indices.length, 0)));
  let [v, i] = [0, 0];
  const a = new Vector3();
  for (const p of parts) {
    const first = v / 3;
    for (let k = 0; k < p.positions.length; k += 3, v += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(p.positions[k]!, p.positions[k + 1]!, p.positions[k + 2]!, p.world, a);
      a.toArray(positions, v);
      Vector3.TransformNormalFromFloatsToRef(p.normals[k]!, p.normals[k + 1]!, p.normals[k + 2]!, p.world, a);
      a.normalize().toArray(normals, v);
    }
    for (const index of p.indices) indices[i++] = first + index;
  }
  const out = new Mesh(name, scene);
  data.applyToMesh(out);
  out.material = material;
  out.layerMask = SHADOW_ONLY_LAYER;
  out.isPickable = false;
  out.freezeWorldMatrix();
  out.doNotSyncBoundingInfo = true;
  return out;
}
