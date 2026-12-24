// The character workbench: a GLB under the light of the game's rooms (src/client/scene/lights.ts), from any side, in
// any clip. characters.mjs takes the reference pictures and films with it.
import {
  Color3,
  Color4,
  CubeTexture,
  DirectionalLight,
  Engine,
  FreeCamera,
  ImageProcessingConfiguration as IP,
  ColorCurves,
  MeshBuilder,
  PBRMaterial,
  Scene,
  SceneLoader,
  ShadowGenerator,
  TransformNode,
  Vector3 as V,
  type AssetContainer,
  type AnimationGroup,
  type AbstractMesh,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

export interface Shot {
  /** Files to stand side by side, metres apart. */
  files: string[];
  apart?: number;
  /** Degrees round the character from its face, degrees up, metres away, and the height looked at. */
  yaw?: number;
  pitch?: number;
  far?: number;
  at?: number;
  aside?: number;
  clip?: string;
  /** Seconds into the clip. */
  time?: number;
  lod?: number;
  tint?: string;
  floor?: string;
  clay?: boolean;
  /** Metres a second along the floor. */
  speed?: number;
}

const canvas = document.querySelector("canvas")!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.86, 0.72, 0.52, 1).toLinearSpace();
const ip = scene.imageProcessingConfiguration;
ip.toneMappingEnabled = true;
ip.toneMappingType = IP.TONEMAPPING_KHR_PBR_NEUTRAL;
ip.exposure = 0.9;
ip.contrast = 1.25;
const curves = new ColorCurves();
curves.globalSaturation = -6;
curves.shadowsHue = 260;
curves.shadowsDensity = 18;
curves.highlightsHue = 35;
curves.highlightsDensity = 22;
ip.colorCurves = curves;
ip.colorCurvesEnabled = true;
const env = new CubeTexture("/assets/env/room.env", scene, {
  prefiltered: true,
  createPolynomials: true,
  forcedExtension: ".env",
});
env.gammaSpace = false;
env.rotationY = Math.PI / 2;
scene.environmentTexture = env;
const key = new DirectionalLight(
  "key",
  new V(-0.45, -1, 0.55).normalize(),
  scene,
);
key.position = new V(2, 5, -2.5);
key.intensity = 2.4;
key.diffuse = new Color3(1, 0.93, 0.82);
key.shadowMinZ = 0.5;
key.shadowMaxZ = 12;
const shadows = new ShadowGenerator(2048, key);
shadows.usePercentageCloserFiltering = true;
shadows.bias = 0.002;
shadows.normalBias = 0.008;
const floor = MeshBuilder.CreateGround(
  "floor",
  { width: 60, height: 60 },
  scene,
);
floor.receiveShadows = true;
const ground = new PBRMaterial("floor", scene);
ground.metallic = 0;
ground.roughness = 0.9;
floor.material = ground;
const cam = new FreeCamera("view", new V(0, 0.6, -3), scene);
cam.minZ = 0.02;
cam.fov = 0.42;

const files = new Map<string, Promise<AssetContainer>>();
interface Figure {
  holder: TransformNode;
  meshes: AbstractMesh[];
  clips: AnimationGroup[];
}
let figures: Figure[] = [];
let shown = "";

async function stand(shot: Shot): Promise<void> {
  const want = JSON.stringify([shot.files, shot.apart, shot.tint, shot.clay]);
  if (want === shown) return;
  shown = want;
  for (const f of figures) {
    for (const c of f.clips) c.dispose();
    f.holder.dispose(false, true);
  }
  figures = [];
  let i = 0;
  for (const file of shot.files) {
    if (!files.has(file))
      files.set(
        file,
        SceneLoader.LoadAssetContainerAsync("", file, scene, undefined, ".glb"),
      );
    const container = await files.get(file)!;
    const made = container.instantiateModelsToScene((n) => n, true);
    const holder = new TransformNode("holder", scene);
    holder.position.x = -(i - (shot.files.length - 1) / 2) * (shot.apart ?? 1);
    for (const r of made.rootNodes) r.parent = holder;
    const meshes = holder
      .getChildMeshes(false)
      .filter((m) => m.getTotalVertices());
    for (const m of meshes) {
      const mat = m.material as PBRMaterial;
      if (/player$/.test(mat.name) && shot.tint)
        mat.albedoColor = Color3.FromHexString(shot.tint).toLinearSpace();
      if (shot.clay) {
        mat.albedoTexture = null;
        mat.albedoColor = new Color3(0.5, 0.48, 0.46);
        mat.bumpTexture = null;
      }
      m.receiveShadows = true;
      m.alwaysSelectAsActiveMesh = true;
      shadows.addShadowCaster(m, false);
    }
    figures.push({ holder, meshes, clips: made.animationGroups });
    i++;
  }
}

/** Draws one picture. */
async function take(shot: Shot): Promise<void> {
  await stand(shot);
  ground.albedoColor = Color3.FromHexString(
    shot.floor ?? "#a8713f",
  ).toLinearSpace();
  const rad = Math.PI / 180;
  for (const f of figures) {
    for (const m of f.meshes)
      m.setEnabled(m.name.includes(`LOD${shot.lod ?? 0}`));
    for (const c of f.clips) c.stop();
    const clip =
      f.clips.find((c) => c.name === (shot.clip ?? "idle")) ?? f.clips[0];
    if (clip) {
      clip.start(true);
      clip.pause();
      const fps = clip.targetedAnimations[0]!.animation.framePerSecond;
      clip.goToFrame(
        clip.from +
          (((shot.time ?? 0) * fps) % Math.max(1e-6, clip.to - clip.from)),
      );
    }
    f.holder.rotation.y = (shot.yaw ?? 0) * rad;
  }
  const target = new V(shot.aside ?? 0, shot.at ?? 0.5, 0);
  const [p, far] = [(shot.pitch ?? 8) * rad, shot.far ?? 3];
  cam.position = target.add(new V(0, Math.sin(p) * far, -Math.cos(p) * far));
  cam.setTarget(target);
  await scene.whenReadyAsync();
  scene.render();
}
Object.assign(window, { take, ready: true, engine, scene });
