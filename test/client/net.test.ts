import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { NET } from "../../src/shared/constants";
import { NET_SHAPE, makeNet, netSwingPose, netTriangles, swingAngles, weaveTexture } from "../../src/client/game/net";

const st = (net: THREE.Object3D) => net.userData.net as { pivot: THREE.Group; bagBone: THREE.Bone; trail: THREE.Mesh; sway: THREE.Vector2 };
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => x instanceof THREE.Mesh && out.push(x));
  return out;
};

describe("the butterfly net (living-hall-art D7)", () => {
  it("is one skinned, alpha-tested draw call at rest (plus the trail only during the sweep), under 550 triangles", () => {
    const net = makeNet();
    const ms = meshes(net);
    expect(ms.map((m) => m.name).sort()).toEqual(["netMesh", "netTrail"]);
    const mesh = ms.find((m) => m.name === "netMesh") as THREE.SkinnedMesh;
    expect(mesh.isSkinnedMesh).toBe(true);
    expect(mesh.skeleton.bones.map((b) => b.name)).toEqual(["netRoot", "netBag"]);
    const mat = mesh.material as THREE.MeshLambertMaterial;
    expect(mat.alphaTest).toBeGreaterThan(0);
    expect(mat.transparent).toBe(false);
    expect(mat.map).toBe(weaveTexture());
    expect(st(net).trail.visible).toBe(false);
    expect(netTriangles(net)).toBeLessThanOrEqual(550);
  });

  it("the bag is deep and hangs under a flat hoop; its tip follows the bag bone, the rim stays on the hoop", () => {
    const net = makeNet();
    const mesh = net.getObjectByName("netMesh") as THREE.SkinnedMesh;
    const pos = mesh.geometry.getAttribute("position");
    const w = mesh.geometry.getAttribute("skinWeight");
    let minY = 0;
    let tipW = 0;
    let rimW = 1;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      minY = Math.min(minY, y);
      if (y < -NET_SHAPE.bagDepth * 0.95) tipW = Math.max(tipW, w.getY(i));
    }
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i)) < 1e-3 && w.getY(i) > 0) rimW = Math.min(rimW, 1 - w.getY(i));
    expect(minY).toBeLessThan(-NET_SHAPE.bagDepth * 0.95);
    expect(tipW).toBeGreaterThan(0.9);
    expect(rimW).toBeGreaterThan(0.95);
  });

  it("from far away the weave stays above the alpha test (the bag does not vanish)", () => {
    const net = makeNet();
    const alphaTest = ((net.getObjectByName("netMesh") as THREE.Mesh).material as THREE.Material).alphaTest;
    const d = weaveTexture().image.data as Uint8Array;
    let a = 0;
    for (let i = 3; i < d.length; i += 4) a += d[i]!;
    // The smallest mip averages every texel: its alpha must still pass the test.
    expect(a / (d.length / 4) / 255).toBeGreaterThan(alphaTest);
  });

  it("up close at least 70% of the weave is open after filtering and the alpha test", () => {
    const net = makeNet();
    const mat = (net.getObjectByName("netMesh") as THREE.Mesh).material as THREE.MeshLambertMaterial;
    const tex = mat.map!;
    const { data, width: w, height: h } = tex.image as { data: Uint8Array; width: number; height: number };
    const alpha = (x: number, y: number) => data[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4 + 3]! / 255;
    // Emulate the GPU's magnification filter at 6 screen pixels per texel (first person).
    const sample = (u: number, v: number) => {
      const x = u * w - 0.5;
      const y = v * h - 0.5;
      if (tex.magFilter === THREE.NearestFilter) return alpha(Math.floor(u * w), Math.floor(v * h));
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      return alpha(x0, y0) * (1 - fx) * (1 - fy) + alpha(x0 + 1, y0) * fx * (1 - fy) + alpha(x0, y0 + 1) * (1 - fx) * fy + alpha(x0 + 1, y0 + 1) * fx * fy;
    };
    const n = w * 6;
    let open = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (sample((i + 0.5) / n, (j + 0.5) / n) < mat.alphaTest) open++;
    expect(open / (n * n)).toBeGreaterThan(0.7);
  });

  it("a ray through the bag crosses one weave layer, not two (single-sided)", () => {
    const net = makeNet();
    net.updateMatrixWorld(true);
    const mesh = net.getObjectByName("netMesh") as THREE.SkinnedMesh;
    mesh.skeleton.update();
    // Horizontal ray across the middle of the bag, from outside on the +x side.
    const y = -NET_SHAPE.bagDepth * 0.4;
    const z = -(NET_SHAPE.handle + NET_SHAPE.hoopR);
    const ray = new THREE.Raycaster(new THREE.Vector3(1, y, z), new THREE.Vector3(-1, 0, 0));
    const hits = ray.intersectObject(mesh, false);
    // Double-sided, the near and the far wall would both block it.
    expect(hits.length).toBe(1);
  });

  it("swing: wind-up, sweep and follow-through, then rest; the trail shows only during the sweep", () => {
    expect(swingAngles(-1)).toEqual([0, 0, 0]);
    const up = swingAngles(NET.windUpMs);
    expect(up[0]).toBeGreaterThan(0.3);
    expect(up[1]).toBeGreaterThan(0.8);
    const end = swingAngles(NET.windUpMs + NET.swingMs);
    expect(end[1]).toBeLessThan(-0.8);
    expect(swingAngles(NET.windUpMs + NET.swingMs + 1000)).toEqual([0, 0, 0]);
    const net = makeNet();
    netSwingPose(net, NET.windUpMs / 2, 0);
    expect(st(net).trail.visible).toBe(false);
    netSwingPose(net, NET.windUpMs + NET.swingMs / 2, 16);
    expect(st(net).trail.visible).toBe(true);
    expect(st(net).pivot.rotation.y).toBeCloseTo(swingAngles(NET.windUpMs + NET.swingMs / 2)[1], 5);
    netSwingPose(net, -1, 32);
    expect(st(net).trail.visible).toBe(false);
    expect(st(net).pivot.rotation.y).toBe(0);
  });

  it("the bag sways against the motion and settles at rest", () => {
    const holder = new THREE.Group();
    const net = makeNet();
    holder.add(net);
    let now = 0;
    // Run to the right (+x) for a moment: the bag swings back (the bone rolls).
    for (let i = 0; i < 20; i++) {
      holder.position.x += 0.08;
      holder.updateMatrixWorld(true);
      netSwingPose(net, -1, (now += 16));
    }
    expect(st(net).bagBone.rotation.z).toBeLessThan(0);
    const moving = st(net).sway.length();
    expect(moving).toBeGreaterThan(0.05);
    for (let i = 0; i < 200; i++) netSwingPose(net, -1, (now += 16));
    expect(st(net).sway.length()).toBeLessThan(0.02);
  });
});
