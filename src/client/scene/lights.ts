// Lights and shadows (improve-rendering D1-D3, spec game-rendering): image-based fill from a small
// prefiltered room HDRI, a warm key light with soft shadows for everything that stands in the flat,
// and low sun that enters only through the windows. Shadow frusta are fixed to the map, so shadow
// edges do not crawl when somebody moves. Levels, exposure and grading are the same on every
// quality level: only shadow resolution and softness change.
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Bounds, Box, Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { mergedBoxes } from "./boxes";
import { matte, refreezeMaterials } from "./materials";
import type { Quality } from "./quality";
import { storeys } from "./rooms";

/** The sun's intensity by day. */
const SUN = 6;

/** Meshes on this layer are in shadow maps only: the game camera's mask does not include it. */
export const SHADOW_ONLY_LAYER = 0x10000000;

/** Shadow map side for the sun, whose window edges are crisp. */
export function shadowMapSize(q: Quality): number {
  return q === "high" ? 2048 : 1024;
}
/** The key light's map is small on every level: its wide filter over 1.5 cm texels is what makes it soft. */
export const KEY_SHADOW_MAP = 1024;

export interface Lighting {
  key: DirectionalLight;
  sun: DirectionalLight;
  shadows: ShadowGenerator;
  /** `sun`: also in the shadow map of the sun, for what the sun can reach. */
  addCaster(mesh: AbstractMesh, sun?: boolean): void;
  removeCaster(mesh: AbstractMesh): void;
  setQuality(q: Quality): void;
  /** The eye's height: the key light goes through floors, so what stands on a floor above it casts no shadow of that light. */
  look(eyeY: number): void;
  /** Fits the lights, their shadows and what stops the sun to another map. */
  /** In the evening no sun comes in. */
  setMap(map: MapDef, evening?: boolean): void;
  dispose(): void;
}

/** Fixes a directional light's shadow frustum to the map, independent of what moves in it. */
export function fitToBounds(light: DirectionalLight, b: Bounds): void {
  const view = Matrix.LookAtLH(light.position, light.position.add(light.direction), Vector3.Up());
  const lo = new Vector3(Infinity, Infinity, Infinity);
  const hi = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const x of [b.min[0], b.max[0]])
    for (const y of [b.min[1], b.max[1]])
      for (const z of [b.min[2], b.max[2]]) {
        const p = Vector3.TransformCoordinates(new Vector3(x, y, z), view);
        lo.minimizeInPlace(p);
        hi.maximizeInPlace(p);
      }
  light.autoUpdateExtends = false;
  light.autoCalcShadowZBounds = false;
  light.shadowOrthoScale = 0.01;
  light.orthoLeft = lo.x;
  light.orthoRight = hi.x;
  light.orthoBottom = lo.y;
  light.orthoTop = hi.y;
  light.shadowMinZ = lo.z - 0.5;
  light.shadowMaxZ = hi.z + 0.5;
}

/** The floors, ceilings and closed holes of the house. The flat has nothing under its floor. */
const FLOOR = /^(?:floor|walls|lid)-/;
/** Floors reach this far into the walls, m: the shadow bias makes every blocker a little smaller, and light came in at the seams. */
const SEAM = 0.03;
const grown = (p: Vec3, by: number): Vec3 => [p[0] + by, p[1] + by, p[2] + by];

/** What stops the sun: the map's walls with the window openings cut out, its floors, and a roof. */
export function sunBlockers(map: MapDef): Box[] {
  const out: Box[] = [];
  for (const wall of map.boxes) {
    // A floor stops it below its surface: a blocker right in the surface would speckle it.
    const floor = !!wall.slot && FLOOR.test(wall.slot) && wall.kind === "floor";
    if (!floor && wall.kind !== "wall") continue;
    let rest: Box[] = [floor ? { min: grown(wall.min, -SEAM), max: [wall.max[0] + SEAM, wall.max[1] - SEAM, wall.max[2] + SEAM] } : wall];
    for (const w of map.windows) rest = rest.flatMap((r) => cut(r, w));
    out.push(...rest);
  }
  const { min, max } = map.bounds;
  out.push({ min: [min[0] - 0.1, max[1], min[2] - 0.1], max: [max[0] + 0.1, max[1] + 0.1, max[2] + 0.1] });
  return out;
}

/** `b` without the part inside `hole`, for a hole that goes all the way through it in z. */
function cut(b: Box, hole: Box): Box[] {
  const x0 = Math.max(b.min[0], hole.min[0]);
  const x1 = Math.min(b.max[0], hole.max[0]);
  const y0 = Math.max(b.min[1], hole.min[1]);
  const y1 = Math.min(b.max[1], hole.max[1]);
  if (x0 >= x1 || y0 >= y1 || b.min[2] < hole.min[2] || b.max[2] > hole.max[2]) return [b];
  const part = (ax: number, ay: number, bx: number, by: number): Box => ({ min: [ax, ay, b.min[2]], max: [bx, by, b.max[2]] });
  return [part(b.min[0], b.min[1], x0, b.max[1]), part(x1, b.min[1], b.max[0], b.max[1]), part(x0, b.min[1], x1, y0), part(x0, y1, x1, b.max[1])].filter(
    (p) => p.max[0] - p.min[0] > 1e-4 && p.max[1] - p.min[1] > 1e-4,
  );
}

/** Tells whether the sun that comes through the windows can reach any of a box. */
export function sunReach(map: MapDef, sun: Vec3): (box: Box) => boolean {
  const lit = map.windows.map(({ min, max }): Box => {
    const floor = Math.max(map.bounds.min[1], ...storeys(map).filter((y) => y < min[1]));
    const t = (max[1] - floor) / -sun[1];
    const [dx, dz] = [sun[0] * t, sun[2] * t];
    return {
      min: [min[0] + Math.min(0, dx) - SEAM, floor - SEAM, min[2] + Math.min(0, dz) - SEAM],
      max: [max[0] + Math.max(0, dx) + SEAM, max[1] + SEAM, max[2] + Math.max(0, dz) + SEAM],
    };
  });
  return (b) => lit.some((l) => [0, 1, 2].every((i) => b.min[i]! < l.max[i]! && l.min[i]! < b.max[i]!));
}

function grade(ip: ImageProcessingConfiguration): void {
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
  ip.exposure = 0.9;
  ip.contrast = 1.25;
  const c = new ColorCurves();
  c.globalSaturation = -6;
  c.shadowsHue = 260;
  c.shadowsDensity = 18;
  c.highlightsHue = 35;
  c.highlightsDensity = 22;
  ip.colorCurves = c;
  ip.colorCurvesEnabled = true;
}

/**
 * Reads the downloaded room HDRI, or null if there is none or it cannot be read. It is ready before
 * anything is drawn: the static materials are frozen, so they must be compiled with their final lights.
 */
export async function readEnvironment(scene: Scene, file: Blob | null, timeoutMs = 5000): Promise<CubeTexture | null> {
  if (!file) return null;
  let env: CubeTexture | null = null;
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    const url = URL.createObjectURL(file);
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("timed out")));
      env = new CubeTexture(url, scene, {
        prefiltered: true,
        createPolynomials: true,
        forcedExtension: ".env",
        onLoad: () => resolve(),
        onError: (message) => reject(new Error(message || "not readable")),
      });
      // Kept as long as the texture: Babylon reads it again when a lost WebGL context comes back.
      env.onDisposeObservable.addOnce(() => URL.revokeObjectURL(url));
      env.gammaSpace = false;
      // The HDRI's bright side faces the walls that the key light does not reach.
      env.rotationY = Math.PI / 2;
    });
    return env;
  } catch (e) {
    console.warn("room environment not loaded", e);
    (env as CubeTexture | null)?.dispose();
    return null;
  }
}

/** A plain fill of about the same brightness for when there is no HDRI. */
function fallbackFill(scene: Scene): HemisphericLight {
  const fill = new HemisphericLight("fill", new Vector3(0.1, 1, -0.2), scene);
  fill.intensity = 1.1;
  fill.diffuse = new Color3(1, 0.95, 0.88);
  fill.groundColor = new Color3(0.62, 0.52, 0.42);
  fill.specular = Color3.Black();
  return fill;
}

export function createLighting(scene: Scene, map: MapDef, quality: Quality, environment: CubeTexture | null): Lighting {
  grade(scene.imageProcessingConfiguration);

  // The room's soft light, from the window side; it reaches every room, so nobody hides in the dark.
  const key = new DirectionalLight("key", new Vector3(-0.35, -1, 0.45).normalize(), scene);
  key.intensity = 1.6;
  key.diffuse = new Color3(1, 0.93, 0.82);

  // Low afternoon sun, let in by the windows only.
  const sun = new DirectionalLight("sun", new Vector3(-0.42, -0.62, 0.8).normalize(), scene);
  sun.intensity = SUN;
  sun.diffuse = new Color3(1, 0.74, 0.45);
  const black = matte(scene, "sun-blocker", Color3.Black());
  /** Places the lights for a map and returns what stops its sun. */
  const fit = ({ bounds, ...rest }: MapDef): Mesh => {
    const { min, max } = bounds;
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    key.position = new Vector3(cx + 4, 12, cz - 6);
    fitToBounds(key, bounds);
    sun.position = new Vector3(cx + 6, 9, cz - 12);
    fitToBounds(sun, { min: [min[0] - 0.1, min[1], min[2] - 0.1], max: [max[0] + 0.1, max[1] + 0.1, max[2] + 0.1] });
    const mesh = mergedBoxes(scene, "sun-blocker", sunBlockers({ bounds, ...rest })) as Mesh;
    mesh.layerMask = SHADOW_ONLY_LAYER;
    mesh.material = black;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return mesh;
  };
  let blocker = fit(map);

  const fill = environment ? null : fallbackFill(scene);
  if (environment) {
    scene.environmentTexture = environment;
    scene.environmentIntensity = 1.0;
  }

  /** The map's storeys, and the height of the first of them above the eye. */
  let floors = storeys(map);
  let above = Infinity;

  /** The sun is down. */
  let down = false;
  const casters = new Map<AbstractMesh, { sun: boolean }>();
  let level = quality;
  let shadows = makeKeyShadows(level);
  let sunShadows = makeSunShadows(level);

  function makeShadows(light: DirectionalLight, size: number, filter: number): ShadowGenerator {
    const g = new ShadowGenerator(size, light);
    g.usePercentageCloserFiltering = true;
    g.filteringQuality = filter;
    g.bias = 0.002;
    g.normalBias = 0.01;
    for (const [m, { sun: inSun }] of casters) if (inSun || light === key) g.addShadowCaster(m, true);
    return g;
  }
  function makeKeyShadows(q: Quality): ShadowGenerator {
    const g = makeShadows(key, KEY_SHADOW_MAP, q === "high" ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM);
    g.customAllowRendering = (part) => part.getMesh().getBoundingInfo().boundingBox.minimumWorld.y < above;
    return g;
  }
  function makeSunShadows(q: Quality): ShadowGenerator {
    const g = makeShadows(sun, shadowMapSize(q), q === "high" ? ShadowGenerator.QUALITY_MEDIUM : ShadowGenerator.QUALITY_LOW);
    g.addShadowCaster(blocker);
    // Nothing to cast without sun, so its map is not drawn again each frame.
    g.getShadowMap()!.refreshRate = down ? RenderTargetTexture.REFRESHRATE_RENDER_ONCE : RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
    return g;
  }

  return {
    key,
    sun,
    get shadows() {
      return shadows;
    },
    addCaster(mesh, inSun = true) {
      casters.set(mesh, { sun: inSun });
      shadows.addShadowCaster(mesh, true);
      if (inSun) sunShadows.addShadowCaster(mesh, true);
    },
    removeCaster(mesh) {
      casters.delete(mesh);
      shadows.removeShadowCaster(mesh, true);
      sunShadows.removeShadowCaster(mesh, true);
    },
    setQuality(q) {
      if (q === level) return;
      level = q;
      shadows.dispose();
      sunShadows.dispose();
      shadows = makeKeyShadows(q);
      sunShadows = makeSunShadows(q);
      refreezeMaterials(scene);
    },
    look(eyeY) {
      // Its pieces may reach a little into their floor; nothing below hangs this high.
      above = (floors.find((y) => y > eyeY) ?? Infinity) - 0.2;
    },
    setMap(next, evening = false) {
      down = evening;
      sun.intensity = down ? 0 : SUN;
      floors = storeys(next);
      sunShadows.removeShadowCaster(blocker);
      blocker.dispose();
      blocker = fit(next);
      sunShadows.addShadowCaster(blocker);
      sunShadows.getShadowMap()!.refreshRate = down ? RenderTargetTexture.REFRESHRATE_RENDER_ONCE : RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
    },
    dispose() {
      shadows.dispose();
      sunShadows.dispose();
      blocker.dispose(false, true);
      if (environment) {
        scene.environmentTexture = null;
        environment.dispose();
      }
      key.dispose();
      sun.dispose();
      fill?.dispose();
    },
  };
}
