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
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { build } from "./export";
async function main() {
  const cat = new URLSearchParams(location.search).get("asset") === "cat",
    id = cat ? "cat" : "mouse";
  const tricks = ["transform", "revert", "carry", "carryIdle"];
  if (!cat) {
    for (const name of tricks)
      document.querySelector("select")!.add(new Option(name, name));
  }
  const canvas = document.querySelector("canvas")!,
    engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  const blob = await build(engine, cat);
  const link = document.querySelector("a")!;
  link.href = URL.createObjectURL(blob);
  link.download = id + ".glb";
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const imported = await SceneLoader.ImportMeshAsync(
    "",
    "",
    new File([blob], id + ".glb"),
    scene,
    undefined,
    ".glb",
  );
  console.log(imported.meshes.map((m) => m.name).join(" "));
  const cam = new FreeCamera("view", new V(0, 0.6, -3), scene);
  cam.minZ = 0.01;
  cam.fov = 0.38;
  scene.clearColor = new Color4(0.64, 0.74, 0.85, 1);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = IP.TONEMAPPING_ACES;
  const sun = new DirectionalLight("key", new V(-0.5, -1, 0.58), scene);
  sun.position = new V(2, 4, -2.32);
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 10;
  sun.intensity = 2.05;
  const fill = new HemisphericLight("fill", V.Up(), scene);
  fill.intensity = 1.23;
  fill.groundColor = new Color3(0.7, 0.57, 0.53);
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.00008;
  shadows.normalBias = 0.0006;
  for (const mesh of imported.meshes.slice(1)) {
    shadows.addShadowCaster(mesh, false);
    mesh.receiveShadows = true;
  }
  const floor = MeshBuilder.CreateGround(
    "stage",
    { width: 100, height: 100 },
    scene,
  );
  floor.receiveShadows = true;
  const mat = new StandardMaterial("floor", scene);
  mat.diffuseColor = new Color3(0.19, 0.28, 0.41);
  mat.specularColor = Color3.Black();
  floor.material = mat;
  const h = cat ? 1 : 0.36;
  const rig = imported.transformNodes.map((n) => ({
    n,
    position: n.position.clone(),
  }));
  scene.stopAllAnimations();
  await scene.whenReadyAsync();
  async function pose(view: string) {
    const close = view === "close-up",
      far = view === "lod1",
      action = view === "action",
      run = view === "run";
    for (const mesh of imported.meshes.slice(1))
      mesh.setEnabled(mesh.name.includes(far ? "LOD1" : "LOD0"));
    for (const ag of imported.animationGroups) ag.stop();
    for (const { n, position } of rig) {
      n.position.copyFrom(position);
      n.scaling.setAll(1);
      n.rotationQuaternion?.set(0, 0, 0, 1);
    }
    const group = imported.animationGroups.find(
      (g) =>
        g.name ===
        (action
          ? cat
            ? "catch"
            : "caught"
          : ["run", "walk", "jump", ...tricks].includes(view)
            ? view
            : "idle"),
    )!;
    group.start(false);
    group.pause();
    const phase: Record<string, number> = {
      action: cat ? 0.48 : 0.146,
      run: 0.46,
      jump: 0.5,
      walk: 0.09,
      idle: 0.25,
      transform: 0.61,
      revert: 0.73,
      carry: 0.42,
      carryIdle: 0.5,
    };
    group.goToFrame(group.to * (phase[view] ?? 0));
    const yaw =
      view === "front"
        ? 0
        : view === "rear"
          ? 2.63
          : close
            ? -0.32
            : action
              ? cat
                ? -0.96
                : -0.89
              : run
                ? 1.06
                : cat
                  ? -0.63
                  : 0.68;
    const center = new V(
      cat && !close ? 0.108 : 0,
      close ? 0.85 : cat ? 0.613 : 0.598,
      0,
    ).scale(h);
    const distance =
      h *
      (far
        ? 19
        : close
          ? cat
            ? 1.9
            : 2.08
          : action || view === "jump"
            ? 5
            : cat
              ? 4.47
              : 3.98);
    cam.position = center.add(
      new V(Math.sin(yaw), close ? 0.077 : 0.27, -Math.cos(yaw)).scale(
        distance,
      ),
    );
    cam.setTarget(center);
    for (let i = 0; i < 4; i++) {
      scene.render();
      await scene.whenReadyAsync();
    }
  }
  await pose("front");
  Object.assign(window, { pose, ready: true });
  document.querySelector("select")!.onchange = (e) =>
    pose((e.target as HTMLSelectElement).value);
}
main().catch((e) => {
  console.error(e.stack || e);
  Object.assign(window, { failed: true });
});
