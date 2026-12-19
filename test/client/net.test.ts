import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { NET } from "../../src/shared/constants";
import { NET_ALPHA_TEST, NET_SHAPE, makeNet, netSwingPose, netTriangles, swingAngles, weaveTexture } from "../../src/client/game/net";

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

  it("the weave is mostly open up close and stays visible from far away (mean alpha above the alpha test)", () => {
    const t = weaveTexture();
    const d = t.image.data as Uint8Array;
    let a = 0;
    for (let i = 3; i < d.length; i += 4) a += d[i]!;
    const mean = a / (d.length / 4) / 255;
    expect(mean).toBeGreaterThan(NET_ALPHA_TEST);
    // At least 70% of the texels are empty: a mouse behind the bag shows through.
    expect(mean).toBeLessThan(0.3);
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
    const moving = st(net).sway.length();
    expect(moving).toBeGreaterThan(0.05);
    for (let i = 0; i < 200; i++) netSwingPose(net, -1, (now += 16));
    expect(st(net).sway.length()).toBeLessThan(0.02);
  });
});
