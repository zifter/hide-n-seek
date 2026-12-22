import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadAsset } from "../../src/client/scene/assets";
import { LoadAssetContainerAsync } from "../../src/client/scene/gltf";
import { applyLightmap } from "../../src/client/scene/lightmap";
import { materialKeys, SharedMaterials } from "../../src/client/scene/shared-materials";

/** One triangle per material name with a second UV set, on `nodes` nodes that share the mesh. */
function glb(...names: string[]): Uint8Array {
  return file(names);
}
function file(names: string[], { nodes = 1, roughness = 0.6 } = {}): Uint8Array {
  const floats = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const view = (byteOffset: number, byteLength: number) => ({ buffer: 0, byteOffset, byteLength });
  const accessor = (bufferView: number, type: string) => ({ bufferView, componentType: 5126, count: 3, type, ...(bufferView ? {} : { min: [0, 0, 0], max: [1, 1, 0] }) });
  const doc = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: Array.from({ length: nodes }, (_, i) => i) }],
    nodes: Array.from({ length: nodes }, (_, i) => ({ name: `stool${i}`, mesh: 0 })),
    meshes: [{ name: "stool", primitives: names.map((_, material) => ({ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, TEXCOORD_1: 2 }, material })) }],
    materials: names.map((name) => ({ name, pbrMetallicRoughness: { baseColorFactor: [0.5, 0.4, 0.3, 1], metallicFactor: 0, roughnessFactor: roughness } })),
    buffers: [{ byteLength: 96 }],
    bufferViews: [view(0, 36), view(36, 36), view(72, 24)],
    accessors: [accessor(0, "VEC3"), accessor(1, "VEC3"), accessor(2, "VEC2")],
  };
  let json = JSON.stringify(doc);
  json += " ".repeat((4 - (json.length % 4)) % 4);
  const out = new Uint8Array(20 + json.length + 8 + 96);
  const u32 = new DataView(out.buffer);
  [0x46546c67, 2, out.length, json.length, 0x4e4f534a].forEach((v, i) => u32.setUint32(i * 4, v, true));
  out.set(new TextEncoder().encode(json), 20);
  u32.setUint32(20 + json.length, 96, true);
  u32.setUint32(24 + json.length, 0x004e4942, true);
  out.set(new Uint8Array(floats.buffer), 28 + json.length);
  return out;
}

const entries = {
  oak: { base: "material/oak-base.webp", normal: "material/oak-normal.webp", orm: "material/oak-orm.webp" },
  paint: { base: "material/paint-base.webp" },
  broken: { base: "material/oak-base.webp", normal: "material/missing.webp" },
};

let asked: string[];
let scene: Scene;
let shared: SharedMaterials;
const load = async (bytes: Uint8Array, copy = false) => {
  await shared.prepare(bytes);
  const meshes = (await loadAsset(scene, { file: "test.glb" }, bytes))!;
  shared.apply(meshes, copy);
  return meshes;
};
const materials = (meshes: { material: unknown }[]) => meshes.flatMap((m) => (m.material ? [m.material as PBRMaterial] : []));

beforeEach(() => {
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return url.includes("missing") ? new Response(null, { status: 404 }) : new Response(new Uint8Array([1]));
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  scene = new Scene(new NullEngine());
  shared = new SharedMaterials(scene, entries);
});
afterEach(() => {
  scene.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shared materials", () => {
  it("reads the keys from the file", () => {
    expect(materialKeys(glb("nooks/oak", "own", "nooks/none", "nooks/oak"))).toEqual(["oak", "none"]);
    expect(materialKeys(new Uint8Array([1, 2, 3]))).toEqual([]);
  });

  it("gives every model the same material and downloads it once", async () => {
    const [a, b] = await Promise.all([load(glb("nooks/oak")), load(glb("nooks/oak", "own"))]);
    const [oak] = materials(a);
    expect(materials(b)[0]).toBe(oak);
    expect(materials(b)[1]!.name).toBe("own");
    expect(asked.sort()).toEqual(Object.values(entries.oak).map((f) => `/assets/${f}`).sort());
    expect(oak!.albedoColor.asArray()).toEqual([1, 1, 1]);
    expect([oak!.metallic, oak!.roughness, oak!.transparencyMode]).toEqual([1, 1, PBRMaterial.PBRMATERIAL_OPAQUE]);
    expect((oak!.albedoTexture as Texture).wrapU).toBe(Texture.WRAP_ADDRESSMODE);
    expect(oak!.bumpTexture).toBeTruthy();
    // The importer's own setting for a normal map in a left-handed scene.
    expect([oak!.invertNormalMapX, oak!.invertNormalMapY]).toEqual([true, false]);
    // No flat copies are left behind.
    expect(scene.materials.filter((m) => m.name === "nooks/oak")).toEqual([oak]);
  });

  it("keeps the imported factors that have no texture", async () => {
    const [paint] = materials(await load(glb("nooks/paint")));
    expect(paint!.albedoTexture).toBeTruthy();
    expect([paint!.metallic, paint!.roughness]).toEqual([0, 0.6]);
  });

  it("does not let the first file decide the factors of the others", async () => {
    const [shiny] = materials(await load(file(["nooks/paint"], { roughness: 0.2 })));
    const [matte] = materials(await load(file(["nooks/paint"], { roughness: 0.9 })));
    const [again] = materials(await load(file(["nooks/paint"], { roughness: 0.2 })));
    expect([shiny!.roughness, matte!.roughness]).toEqual([0.2, 0.9]);
    expect(again).toBe(shiny);
    expect(matte!.albedoTexture).toBe(shiny!.albedoTexture);
  });

  it("keeps the shared material when a file draws one mesh twice", async () => {
    const twice = await load(file(["nooks/oak"], { nodes: 2 }));
    expect(twice.filter((m) => m.isAnInstance)).toHaveLength(1);
    const [oak, sameOak] = materials(twice);
    expect(sameOak).toBe(oak);
    expect(oak!.albedoTexture).toBeTruthy();
    expect(scene.materials).toContain(oak);
    shared.disposeModel(twice[0]!);
    expect(scene.materials).toContain(oak);
  });

  it("leaves the flat material when the key or a file is missing", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const loading = load(glb("nooks/none", "nooks/broken"));
    // The tries for the missing file.
    await vi.advanceTimersByTimeAsync(16_000);
    vi.useRealTimers();
    const [none, broken] = materials(await loading);
    for (const m of [none!, broken!]) {
      expect(m.albedoTexture).toBeNull();
      expect(m.albedoColor.r).toBeCloseTo(0.5);
    }
  });

  it("stays for the others when one model goes", async () => {
    const a = await load(glb("nooks/oak", "own"));
    const b = await load(glb("nooks/oak"));
    const [oak, own] = materials(a);
    shared.disposeModel(a[0]!);
    expect(materials(b)).toEqual([oak]);
    expect(scene.materials).toContain(oak);
    expect(scene.textures).toContain(oak!.albedoTexture);
    expect(scene.materials).not.toContain(own);
  });

  it("gives a model with a lightmap its own material over the same textures", async () => {
    const [oak] = materials(await load(glb("nooks/oak")));
    const lit = await load(glb("nooks/oak"), true);
    const [copy] = materials(lit);
    const lightmap = new Texture(null, scene);
    expect(applyLightmap(lit, lightmap)).toBe(1);
    expect(copy).not.toBe(oak);
    expect(copy!.albedoTexture).toBe(oak!.albedoTexture);
    expect(oak!.ambientTexture).toBeNull();
    shared.disposeModel(lit[0]!);
    expect(scene.textures).toContain(oak!.albedoTexture);
    expect(scene.textures).not.toContain(lightmap);
    expect(scene.materials).not.toContain(copy);
  });

  it("survives a disguise that copies, tints and drops it", async () => {
    const bytes = glb("nooks/oak");
    const [oak] = materials(await load(bytes));
    oak!.freeze();
    const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: ".glb" });
    shared.apply(container.meshes);
    const copy = container.instantiateModelsToScene((n) => n, true);
    const [tinted] = materials(copy.rootNodes.flatMap((r) => r.getChildMeshes(false)));
    expect(tinted).not.toBe(oak);
    expect(tinted!.albedoTexture!.getInternalTexture()).toBe(oak!.albedoTexture!.getInternalTexture());
    tinted!.dispose(false, true);
    container.dispose();
    expect(scene.materials).toContain(oak);
    expect(oak!.albedoTexture!.getInternalTexture()).toBeTruthy();
  });
});
