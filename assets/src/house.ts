// Shows one shipped GLB in the game's own light, for reference images (assets/house.mjs).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ImportMeshAsync } from "../../src/client/scene/gltf";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import "@babylonjs/core/Culling/ray";
import { createAmbientShade } from "../../src/client/scene/ambient-shade";
import { mergedBoxes } from "../../src/client/scene/boxes";
import { createLighting, loadEnvironment } from "../../src/client/scene/lights";
import { attachToSlot } from "../../src/client/scene/map-view";
import { matte } from "../../src/client/scene/materials";
import { createStage } from "../../src/client/scene/stage";
import type { MapDef } from "../../src/shared/maps/types";

declare global {
  interface ImportMeta {
    env: { DEV: boolean };
  }
}
type Files = { base: string; normal?: string; orm?: string };
const canvas = document.querySelector("canvas")!;
const stage = createStage(canvas, "high");
const { scene, camera } = stage;
const wall = (min: number[], max: number[], kind = "wall") => ({
  min,
  max,
  kind,
  slot: kind,
});
const map = {
  boxes: [
    wall([-4, -0.2, -4], [4, 0, 4], "floor"),
    wall([-4, 0, 2.2], [4, 5, 2.3]),
  ],
  bounds: { min: [-4, -0.2, -4], max: [4, 5, 4] },
  windows: [],
  placements: [],
} as unknown as MapDef;
createAmbientShade(scene, map);
const lighting = createLighting(
  scene,
  map,
  "high",
  await loadEnvironment(scene),
);
lighting.sun.setEnabled(false);
map.boxes.forEach((b, i) => {
  const m = mergedBoxes(scene, "room" + i, [b])!;
  m.material = matte(
    scene,
    "room" + i,
    Color3.FromHexString(i ? "#d9cbb0" : "#b98d5c").toLinearSpace(),
  );
  m.receiveShadows = true;
});

const shared = new Map<string, PBRMaterial>();
function material(key: string, files: Files, like: PBRMaterial): PBRMaterial {
  let m = shared.get(key);
  if (m) return m;
  const load = (file?: string, srgb = false) =>
    file
      ? new Texture("/assets/" + file, scene, {
          invertY: false,
          useSRGBBuffer: srgb,
        })
      : null;
  m = new PBRMaterial("nooks/" + key, scene);
  m.albedoTexture = load(files.base, true);
  m.bumpTexture = load(files.normal);
  m.metallicTexture = load(files.orm);
  m.metallic = m.roughness = 1;
  m.useRoughnessFromMetallicTextureAlpha = false;
  m.useRoughnessFromMetallicTextureGreen =
    m.useMetallnessFromMetallicTextureBlue = true;
  m.useAmbientOcclusionFromMetallicTextureRed = true;
  // As the importer sets them for a right-handed file with opaque materials.
  m.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
  m.invertNormalMapX = like.invertNormalMapX;
  m.invertNormalMapY = like.invertNormalMapY;
  shared.set(key, m);
  return m;
}

let meshes: AbstractMesh[] = [];
let lo = Vector3.Zero(),
  hi = Vector3.Zero();
async function show(
  file: string,
  materials: Record<string, Files>,
): Promise<void> {
  meshes[0]?.dispose();
  meshes.forEach((m) => lighting.removeCaster(m));
  const bytes = new Uint8Array(
    await (await fetch("/assets/" + file)).arrayBuffer(),
  );
  meshes = (await ImportMeshAsync(bytes, scene, { pluginExtension: ".glb" }))
    .meshes;
  // The front looks at the key light, which shines towards +z.
  attachToSlot(scene, { slot: file, pos: [0, 0, 0], yaw: Math.PI }, meshes[0]!);
  for (const m of meshes) {
    const key = m.material?.name.replace(/^nooks\//, "") ?? "";
    if (m.material?.name.startsWith("nooks/") && materials[key])
      m.material = material(key, materials[key]!, m.material as PBRMaterial);
    m.receiveShadows = true;
    lighting.addCaster(m);
  }
  const drawn = meshes.filter((m) => m.getTotalVertices());
  drawn.forEach((m) => m.computeWorldMatrix(true));
  lo = drawn.reduce(
    (a, m) => Vector3.Minimize(a, m.getBoundingInfo().boundingBox.minimumWorld),
    new Vector3(9, 9, 9),
  );
  hi = drawn.reduce(
    (a, m) => Vector3.Maximize(a, m.getBoundingInfo().boundingBox.maximumWorld),
    new Vector3(-9, -9, -9),
  );
}

/** view: a name, or "yaw,pitch,distance[,x,y,z]": degrees around the front, radii away, aim in the asset's frame. */
async function pose(view: string): Promise<string> {
  const named: Record<string, string> = {
    front: "0,8,2.5",
    "three-quarter": "35,18,2.5",
    "close-up": "-28,14,1.25",
    back: "180,14,2.5",
    lod1: "35,18,2.5",
  };
  const [yaw, pitch, away, x, y, z] = (named[view] ?? view)
    .split(",")
    .map(Number) as number[];
  const low = view === "lod1";
  // Both levels are in the file: draw one.
  meshes.forEach(
    (m) => m.getTotalVertices() && m.setEnabled(/_LOD1/.test(m.name) === low),
  );
  const aim = z === undefined ? lo.add(hi).scale(0.5) : new Vector3(-x!, y, -z);
  const r = z === undefined ? hi.subtract(lo).length() / 2 : 1;
  const a = ((yaw! + 180) * Math.PI) / 180,
    p = (pitch! * Math.PI) / 180;
  camera.fov = 0.8;
  camera.position = aim.add(
    new Vector3(
      Math.sin(a) * Math.cos(p),
      Math.sin(p),
      Math.cos(a) * Math.cos(p),
    ).scale(r * away!),
  );
  camera.setTarget(aim);
  await scene.whenReadyAsync();
  for (let i = 0; i < 3; i++) scene.render();
  return canvas.toDataURL("image/webp", 0.9).split(",")[1]!;
}
Object.assign(window, { show, pose, ready: true });
