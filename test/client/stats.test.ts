import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { gpuMemory } from "../../src/client/art/stats";

describe("GPU memory accounting (rich-house-art D9)", () => {
  it("counts textures as RGBA8 with mipmaps once, geometry buffers once, targets and the shadow map", () => {
    const tex = new THREE.Texture({ width: 256, height: 256 } as unknown as HTMLImageElement);
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));
    const r = gpuMemory(scene, { width: 1000, height: 500, samples: 1, extraTargets: 2, shadowMapSize: 1024 });
    expect(r.textures).toBe(Math.round(256 * 256 * 4 * (4 / 3)));
    const geoBytes = Object.values(geo.attributes).reduce((a, x) => a + (x as THREE.BufferAttribute).array.byteLength, 0) + geo.index!.array.byteLength;
    expect(r.geometry).toBe(geoBytes);
    expect(r.renderTargets).toBe(1000 * 500 * 4 * 2 + 1000 * 500 * 4 * 2);
    expect(r.shadow).toBe(1024 * 1024 * 4);
    expect(r.counts).toEqual({ textures: 1, geometries: 1 });
    expect(r.total).toBe(r.textures + r.geometry + r.renderTargets + r.shadow);
  });
});
