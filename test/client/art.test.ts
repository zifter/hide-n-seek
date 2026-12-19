import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { artLoadStarts, loadArt, resetArtLoad, type ArtPack } from "../../src/client/art/assets";
import { makePropModel } from "../../src/client/art/dress";
import { Avatar } from "../../src/client/game/avatar";
import type { AvatarKit } from "../../src/client/art/dress";
import { makeGhost, makeMouse, makeSeeker } from "../../src/client/art/characters";

/** A tiny art pack: two jar variants as differently colored boxes. */
function fakePack(): Pick<ArtPack, "parts" | "manifest"> {
  const part = (color: number) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(0, 0.25, 0), new THREE.MeshStandardMaterial({ color })));
    return g;
  };
  const bounds = { min: [-0.25, 0, -0.25] as [number, number, number], max: [0.25, 0.5, 0.25] as [number, number, number] };
  return {
    parts: new Map([
      ["r:jar_A", part(0x88aaff)],
      ["r:jar_B", part(0xffaa88)],
    ]),
    manifest: {
      glb: { file: "x.glb", bytes: 0 },
      ao: { file: "x.bin", bytes: 0, items: {}, panels: {} },
      textures: [],
      parts: { "r:jar_A": { bounds, triangles: 12, vertices: 24, primitives: [24] }, "r:jar_B": { bounds, triangles: 12, vertices: 24, primitives: [24] } },
      items: { "prop/jar": { layout: "fit", variants: { a: { parts: ["r:jar_A"] }, b: { parts: ["r:jar_B"] } } } },
      totals: { triangles: 24, geometryBytes: 0, textureGpuBytes: 0 },
    },
  };
}

function meshes(o: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => x instanceof THREE.Mesh && out.push(x));
  return out;
}

describe("variant identity of props and disguises (rich-house-art D7)", () => {
  it("a disguise renders the same model, variant, scale and material as the real prop, apart from the flaw", () => {
    const pack = fakePack();
    const kit: AvatarKit = { mouse: (c, b) => makeMouse(c, b), seeker: (c, b, n) => makeSeeker(c, b, n), ghost: (c, b) => makeGhost(c, b), prop: (k, v) => makePropModel(pack, k, v, false), cheese: () => new THREE.Group() };
    for (const variant of ["a", "b"]) {
      const real = makePropModel(pack, "jar", variant, false);
      const av = new Avatar("h1", "Mouse", 0, "mouse", kit);
      av.setDisguise("jar", 0, false, variant);
      const disguise = av.root.getObjectByName("disguiseModel")!;
      expect(disguise.name).toBe("disguiseModel");
      const rm = meshes(real);
      const dm = meshes(disguise);
      expect(dm.length).toBe(rm.length);
      rm.forEach((m, i) => {
        const d = dm[i]!;
        // Same geometry (model and variant) and the same placement matrix (scale).
        expect(d.geometry).toBe(m.geometry);
        expect(d.parent!.matrix.toArray()).toEqual(m.parent!.matrix.toArray());
        // Same material apart from the tint (the flaw).
        const a = m.material as THREE.MeshLambertMaterial;
        const b = d.material as THREE.MeshLambertMaterial;
        expect(b.map).toBe(a.map);
        expect(b.vertexColors).toBe(a.vertexColors);
        expect(b.type).toBe(a.type);
        expect(b.userData.flawTint).toBeGreaterThan(0);
        expect(b.color.getHex()).not.toBe(a.color.getHex());
      });
    }
    // Different variants are different models.
    expect(meshes(makePropModel(pack, "jar", "a", false))[0]!.geometry).not.toBe(meshes(makePropModel(pack, "jar", "b", false))[0]!.geometry);
  });
});

describe("one shared art load (rich-house-art D10)", () => {
  afterEach(() => {
    resetArtLoad();
    vi.unstubAllGlobals();
  });

  it("the solo panel, the join form and the lobby start the load once, never twice", async () => {
    const fetch = vi.fn(async () => new Response("nope", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    const a = loadArt();
    const b = loadArt();
    const c = loadArt();
    expect(a).toBe(b);
    expect(b).toBe(c);
    await expect(a).rejects.toThrow();
    expect(artLoadStarts).toBe(1);
    // Every download is tried three times (two retries) before the fallback stays.
    expect(fetch).toHaveBeenCalledTimes(3);
    // A later entry point may try again after a failure.
    await expect(loadArt()).rejects.toThrow();
    expect(artLoadStarts).toBe(2);
  });
});
