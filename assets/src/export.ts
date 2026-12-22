import { Engine, Scene, Matrix, Vector3 } from "@babylonjs/core";
import { GLTF2Export } from "@babylonjs/serializers/glTF";
import { body } from "./body";
import { face } from "./face";
import { cat } from "./cat";
import { mouse } from "./mouse";
import { Model } from "./model";
import { atlas } from "./atlas";

declare const BLENDER_ACTIONS: {
  name: string;
  times: number[];
  tracks: Record<string, number[]>;
}[][];

export async function build(engine: Engine, isCat: boolean) {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const models = [false, true].map((low) => {
    const m = new Model(isCat, low);
    body(m);
    face(m);
    (isCat ? cat : mouse)(m);
    m.mesh(scene);
    return m;
  });
  const result = await GLTF2Export.GLBAsync(scene, "model", {
    exportUnusedUVs: true,
    exportWithoutWaitingForScene: true,
  });
  scene.dispose();
  const data = await (result.glTFFiles["model.glb"] as Blob).arrayBuffer();
  const size = new DataView(data).getUint32(12, true);
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 20, size)),
  );
  const chunks = [new Uint8Array(data, 28 + size)];
  let offset = chunks[0].length;
  const view = (bytes: Uint8Array<ArrayBuffer>) => {
    const id =
      doc.bufferViews.push({
        buffer: 0,
        byteOffset: offset,
        byteLength: bytes.length,
      }) - 1;
    const pad = new Uint8Array((4 - (bytes.length % 4)) % 4);
    chunks.push(bytes, pad);
    offset += bytes.length + pad.length;
    return id;
  };
  function accessor(
    values: number[],
    type: string,
    componentType = 5126,
    bounds = {},
  ) {
    const array =
      componentType === 5121
        ? new Uint8Array(values)
        : new Float32Array(values);
    return (
      doc.accessors.push({
        bufferView: view(new Uint8Array(array.buffer)),
        componentType,
        type,
        count:
          values.length / (type === "MAT4" ? 16 : type === "SCALAR" ? 1 : 4),
        ...bounds,
      }) - 1
    );
  }
  // Babylon exports the vertex streams. Append shared skin, clips and EXT_texture_webp
  // without a second image encode or duplicating the skeleton across the LODs.
  doc.extensionsUsed = doc.extensionsRequired = ["EXT_texture_webp"];
  doc.images = atlas(isCat).map((bytes) => ({
    mimeType: "image/webp",
    bufferView: view(bytes),
  }));
  doc.textures = [0, 1, 2].map((source) => ({
    extensions: { EXT_texture_webp: { source } },
  }));
  doc.materials = ["coat", "player"].map((name, i) => ({
    name,
    doubleSided: true,
    alphaMode: "MASK",
    alphaCutoff: 0.45,
    normalTexture: { index: 1 },
    occlusionTexture: { index: 2 },
    pbrMetallicRoughness: {
      baseColorTexture: { index: 0 },
      metallicRoughnessTexture: { index: 2 },
      baseColorFactor: i ? [0.012, 0.51, 0.51, 1] : [1, 1, 1, 1],
    },
  }));
  const m = models[0],
    base = doc.nodes.length;
  const bone = (name: string) =>
    base + m.bones.findIndex((b) => b.name === name);
  const inverse: number[] = [];
  for (const { at, name, parent } of m.bones) {
    const origin = m.bones.find((b) => b.name === parent)?.at ?? Vector3.Zero();
    const children = m.bones
      .filter((b) => b.parent === name)
      .map((b) => bone(b.name));
    doc.nodes.push({
      name,
      translation: at.subtract(origin).asArray(),
      children: children.length ? children : undefined,
    });
    inverse.push(...Matrix.Translation(-at.x, -at.y, -at.z).asArray());
  }
  doc.scenes[0].nodes.push(base);
  doc.skins = [
    {
      joints: m.bones.map((b) => bone(b.name)),
      skeleton: base,
      inverseBindMatrices: accessor(inverse, "MAT4"),
    },
  ];
  models.forEach((model, i) => {
    const node = doc.nodes.find((n: { mesh: number }) => n.mesh === i);
    node.skin = 0;
    const mesh = doc.meshes[i];
    mesh.name = node.name;
    const p = mesh.primitives[0],
      indices = doc.accessors[p.indices];
    p.attributes.JOINTS_0 = accessor(model.joints, "VEC4", 5121);
    p.attributes.WEIGHTS_0 = accessor(model.weights, "VEC4");
    const start = model.faces[0].length;
    const second =
      doc.accessors.push({
        ...indices,
        count: model.faces[1].length,
        byteOffset:
          (indices.byteOffset || 0) +
          start * (indices.componentType === 5123 ? 2 : 4),
      }) - 1;
    indices.count = start;
    mesh.primitives = [
      { ...p, material: 0 },
      { ...p, indices: second, material: 1 },
    ];
  });
  doc.animations = BLENDER_ACTIONS[Number(isCat)].map(
    ({ name, times, tracks }) => {
      const input = accessor(times, "SCALAR", 5126, {
        min: [0],
        max: [times.at(-1)],
      });
      const samplers: { input: number; output: number }[] = [];
      const channels = Object.entries(tracks).map(([id, values]) => {
        const [target, path] = id.split(":");
        if (
          !m.bones.some((b) => b.name === target) ||
          values.length !== times.length * (path === "rotation" ? 4 : 3)
        )
          throw Error("Invalid Blender track " + id);
        const output = accessor(values, path === "rotation" ? "VEC4" : "VEC3");
        if (path !== "rotation") doc.accessors[output].count = times.length;
        return {
          sampler: samplers.push({ input, output }) - 1,
          target: { node: bone(target), path },
        };
      });
      return { name, samplers, channels };
    },
  );
  doc.buffers[0].byteLength = offset;
  const json = new TextEncoder().encode(JSON.stringify(doc)),
    padding = new Uint8Array((4 - (json.length % 4)) % 4).fill(32);
  const len = json.length + padding.length;
  return new Blob(
    [
      new Uint32Array([0x46546c67, 2, len + offset + 28, len, 0x4e4f534a]),
      json,
      padding,
      new Uint32Array([offset, 0x004e4942]),
      ...chunks,
    ],
    { type: "model/gltf-binary" },
  );
}
