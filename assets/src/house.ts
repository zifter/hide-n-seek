// Shows one shipped GLB in the game's own light, for reference images (assets/house.mjs).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { ImportMeshAsync } from "../../src/client/scene/gltf";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import "@babylonjs/core/Culling/ray";
import { createAmbientShade } from "../../src/client/scene/ambient-shade";
import { mergedBoxes } from "../../src/client/scene/boxes";
import type { Manifest } from "../../src/client/scene/assets";
import { ENVIRONMENT_URL } from "../../src/client/scene/downloads";
import { applyLightmap, loadLightmap } from "../../src/client/scene/lightmap";
import { createLighting, readEnvironment } from "../../src/client/scene/lights";
import { attachToSlot } from "../../src/client/scene/map-view";
import { matte } from "../../src/client/scene/materials";
import { createRoomLamps } from "../../src/client/scene/room-lamps";
import { SharedMaterials } from "../../src/client/scene/shared-materials";
import { createStage } from "../../src/client/scene/stage";
import type { MapDef } from "../../src/shared/maps/types";

declare global {
  interface ImportMeta {
    env: { DEV: boolean; PROD: boolean };
  }
}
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
  rooms: [],
} as unknown as MapDef;
createAmbientShade(
  scene,
  map,
  createRoomLamps(scene, map, () => {}).texture,
);
const lighting = createLighting(
  scene,
  map,
  "high",
  await readEnvironment(scene, await (await fetch(ENVIRONMENT_URL)).blob()),
);
lighting.sun.setEnabled(false);
const stand = map.boxes.map((b, i) => {
  const m = mergedBoxes(scene, "room" + i, [b])!;
  m.material = matte(
    scene,
    "room" + i,
    Color3.FromHexString(i ? "#d9cbb0" : "#b98d5c").toLinearSpace(),
  );
  m.receiveShadows = true;
  return m;
});

const manifest = (await (
  await fetch("/assets/manifest.json")
).json()) as Manifest;
const shared = new SharedMaterials(scene, manifest.materials);

let meshes: AbstractMesh[] = [];
let isRoom = false;
let lo = Vector3.Zero(),
  hi = Vector3.Zero();
async function show(file: string): Promise<void> {
  meshes[0]?.dispose();
  meshes.forEach((m) => lighting.removeCaster(m));
  const bytes = new Uint8Array(
    await (await fetch("/assets/" + file)).arrayBuffer(),
  );
  await shared.prepare(bytes);
  meshes = (await ImportMeshAsync(bytes, scene, { pluginExtension: ".glb" }))
    .meshes;
  // A room shell brings its own light and stands alone: without its near walls it looks like a doll's house.
  const room = (isRoom = file.startsWith("room/"));
  stand.forEach((m) => m.setEnabled(!room));
  shared.apply(meshes, room);
  if (room) {
    const light = await loadLightmap(
      scene,
      file.replace(".glb", "-light.webp"),
    );
    if (light) applyLightmap(meshes, light);
  }
  // The front looks at the key light, which shines towards +z.
  attachToSlot(scene, { slot: file, pos: [0, 0, 0], yaw: Math.PI }, meshes[0]!);
  for (const m of meshes) {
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
  // A shell without its near walls is seen from above; its details from inside.
  const rooms: Record<string, string> = {
    front: "0,42,1.7",
    "three-quarter": "38,34,1.6",
    "close-up": "-60,16,0.6",
  };
  const [yaw, pitch, away, x, y, z] = (
    (isRoom && rooms[view]) ||
    (named[view] ?? view)
  )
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
