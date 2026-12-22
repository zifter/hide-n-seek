import {
  Engine,
  Scene,
  SceneLoader,
  Vector3 as V,
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  ShadowGenerator,
  ImageProcessingConfiguration as IP,
  MeshBuilder,
  StandardMaterial,
  FreeCamera,
  AbstractMesh,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { large } from "./furniture";
import { small } from "./props";
import layout from "./flat.json";

const canvas = document.querySelector("canvas")!,
  engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
const catalog = Object.fromEntries(
  [...large, ...small, "floor", "walls"].map((id) => [
    id,
    large.includes(id) ? "furniture" : small.includes(id) ? "prop" : "room",
  ]),
);
const slots = layout.placements.map((p) => ({
  slot: p.slot,
  id: p.asset.slice(5),
  pos: p.pos,
  yaw: p.yaw,
}));
let active: Scene;
async function show(id: string) {
  active?.dispose();
  const scene = (active = new Scene(engine)),
    all = id === "overview",
    architecture = all || catalog[id] === "room";
  engine.setSize(all ? 1536 : 720, all ? 1024 : 720);
  const cam = new FreeCamera("view", new V(0, 1, 3), scene);
  cam.minZ = 0.005;
  cam.fov = 0.46;
  scene.clearColor = new Color4(0.16, 0.23, 0.33, 1);
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = IP.TONEMAPPING_ACES;
  ip.exposure = 1.1;
  const center = all ? new V(7, 0, 5) : V.Zero();
  const key = new DirectionalLight(
    "sun",
    new V(-0.35, -1, 0.45).normalize(),
    scene,
  );
  key.position = center.add(new V(4, 12, -6));
  key.intensity = 2.4;
  key.diffuse = new Color3(1, 0.93, 0.82);
  key.shadowMinZ = 1;
  key.shadowMaxZ = 30;
  const fill = new HemisphericLight("fill", new V(0.1, 1, -0.2), scene);
  fill.intensity = 0.55;
  fill.diffuse = new Color3(0.86, 0.9, 1);
  fill.groundColor = new Color3(0.42, 0.33, 0.26);
  const shadows = new ShadowGenerator(2048, key);
  shadows.usePercentageCloserFiltering = true;
  shadows.darkness = 0.25;
  shadows.bias = 0.00003;
  shadows.normalBias = 0.0008;
  const meshes: AbstractMesh[] = [];
  async function place(name: string, pos: number[], yaw: number, blob?: Blob) {
    const data = blob ?? (await (await fetch("/asset/" + name)).blob());
    const result = await SceneLoader.ImportMeshAsync(
      "",
      "",
      new File([data], name + ".glb"),
      scene,
      undefined,
      ".glb",
    );
    const root = result.meshes[0];
    root.position.copyFromFloats(pos[0], pos[1], pos[2]);
    root.rotationQuaternion = null;
    root.rotation.y = yaw;
    root.computeWorldMatrix(true);
    for (const mesh of result.meshes.slice(1)) {
      mesh.computeWorldMatrix(true);
      mesh.setEnabled(mesh.name.endsWith("LOD0"));
      meshes.push(mesh);
      mesh.receiveShadows = true;
      if (catalog[name] !== "room") shadows.addShadowCaster(mesh, false);
    }
  }
  const link = document.querySelector("a")!;
  link.hidden = all;
  if (all) {
    for (const p of slots) await place(p.id, p.pos, p.yaw);

  } else {
    const data = await (await fetch("/asset/" + id)).blob();
    URL.revokeObjectURL(link.href);
    link.href = URL.createObjectURL(data);
    link.download = id + ".glb";
    await place(id, [0, 0, 0], 0, data);
  }
  let min = new V(100, 100, 100),
    max = new V(-100, -100, -100);
  for (const mesh of meshes.filter((m) => m.isEnabled())) {
    const b = mesh.getBoundingInfo().boundingBox;
    min = V.Minimize(min, b.minimumWorld);
    max = V.Maximize(max, b.maximumWorld);
  }
  const mid = min.add(max).scale(0.5),
    extent = max.subtract(min);
  if (!architecture) {
    const floor = MeshBuilder.CreateGround(
      "stage",
      { width: 120, height: 120 },
      scene,
    );
    floor.position.y = min.y - 0.001;
    floor.receiveShadows = true;
    const material = new StandardMaterial("floor", scene);
    material.diffuseColor = new Color3(0.24, 0.34, 0.45);
    material.specularColor = Color3.Black();
    floor.material = material;
  }
  const ceiling = MeshBuilder.CreatePlane(
    "ceiling",
    { width: 14, height: 10 },
    scene,
  );
  ceiling.position.set(7, 2.6, 5);
  ceiling.rotation.x = -Math.PI / 2;
  const paint = new StandardMaterial("ceiling", scene);
  paint.diffuseColor = new Color3(0.95, 0.93, 0.88).toLinearSpace();
  paint.emissiveColor = new Color3(0.65, 0.64, 0.59);
  paint.specularColor = Color3.Black();
  ceiling.material = paint;
  ceiling.setEnabled(false);
  const debug: AbstractMesh[] = [];
  if (all) {
    const wire = new StandardMaterial("collision", scene);
    wire.wireframe = true;
    wire.emissiveColor = new Color3(0.1, 1, 0.6);
    wire.disableLighting = true;
    for (const b of layout.boxes) {
      const [x, y, z] = b.min,
        [X, Y, Z] = b.max;
      const cube = MeshBuilder.CreateBox(
        "bounds",
        { width: X - x, height: Y - y, depth: Z - z },
        scene,
      );
      cube.position.copyFromFloats((X + x) / 2, (Y + y) / 2, (Z + z) / 2);
      cube.material = wire;
      cube.setEnabled(false);
      debug.push(cube);
    }
  }
  async function pose(view: string) {
    if (all) {
      for (const m of debug) m.setEnabled(view === "collision");
      const shots: Record<string, number[]> = {
        mouse: [3.94, 0.39, 3.8, 7.36, 0.98, 4.52],
        living: [6.76, 1.48, 5.59, 3.09, 0.77, 1.35],
        kitchen: [8.37, 1.54, 5.67, 12.09, 0.86, 2.8],
        hall: [0.44, 1.27, 6.38, 5.8, 1.07, 9.21],
      };
      const [x, y, z, a, b, c] = shots[view] ?? [7, 19, 5.85, 7, 0, 5];
      ceiling.setEnabled(!!shots[view]);
      cam.fov = shots[view] ? 1.06 : 0.71;
      cam.position.copyFromFloats(x, y, z);
      cam.setTarget(new V(a, b, c));
    } else {
      const close = view === "close-up",
        far = view === "lod1",
        front = view === "front";
      for (const mesh of meshes)
        mesh.setEnabled(mesh.name.endsWith(far ? "LOD1" : "LOD0"));
      const angle = front ? 0 : -0.58;
      const height = architecture ? (front ? 1.05 : 0.92) : front ? 0.19 : 0.45;
      const distance =
        Math.max(extent.x, extent.y, extent.z) *
        (far ? 12 : close ? 1.8 : front ? 2.82 : 3.34);
      let target = mid.clone();
      if (architecture && close)
        target =
          id === "walls" ? new V(-3.85, 1.55, -4.8) : new V(-3.6, 0, -2.8);
      cam.position = target.add(
        architecture && close
          ? new V(0.65, 1.85, 4.62)
          : new V(
              Math.sin(angle) * Math.cos(height),
              Math.sin(height),
              Math.cos(angle) * Math.cos(height),
            ).scale(distance),
      );
      cam.setTarget(target);
    }
    scene.render();
    await scene.whenReadyAsync();
    scene.render();
    scene.render();
  }
  await pose("front");
  Object.assign(window, { pose });
  const select = document.querySelector("select")!;
  select.replaceChildren(
    ...(all
      ? ["overview", "living", "kitchen", "hall", "mouse", "collision"]
      : [
          "front",
          "three-quarter",
          "close-up",
          ...(architecture ? [] : ["lod1"]),
        ]
    ).map((s) => new Option(s, s)),
  );
  select.onchange = () => pose(select.value);
}
Object.assign(window, { catalog, show, slots });
const asset = new URLSearchParams(location.search).get("asset");
if (asset) show(asset).catch(console.error);
