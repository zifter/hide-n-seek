// What is outside the windows (OpenSpec living-house D3): one yard and one town around the whole house. The glass draws
// them itself, along the line from the eye through each point of the pane, so near trees pass before far roofs when
// one walks by, and every window shows its own side. No mesh and no draw call; only pixels of glass pay for it.
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import type { Motion } from "./moving";
import { LOOP_S } from "./moves";
import { loadPicture } from "./textures";

/** Both rings, trees above and town below, each a third of a round (assets/blender/yard.py); its colours are multiplied by its alpha. */
const PICTURE = "env/yard.webp";
/** Rooms with windows wait for it, so not long. */
const TIMEOUT_MS = 5_000;

interface Glass {
  /** Materials of the panes and of what is painted behind them. */
  on: readonly string[];
  /** In the model's frame, as in moves.ts. */
  boxes: readonly (readonly [Vec3, Vec3])[];
  hour: "day" | "late" | "night";
}

/** The windows of the flat have a painted town behind the glass: all of it, back to front, is glass now. */
const flat = (x: number): Glass => ({ on: ["plaster", "paint"], boxes: [[[x - 1.3, 0.9, -3.0805], [x + 1.3, 2.4, -3.069]]], hour: "day" });
const upper = (from: number, to: number, hour: Glass["hour"]): Glass => ({ on: ["enamel"], boxes: [[[from, 0.95, -3.06], [to, 2.3, -3.04]]], hour });

export const GLASS: Readonly<Record<string, Glass>> = {
  "house/walls-living": flat(-0.85),
  "house/walls-kitchen": flat(-0.08),
  "house/walls-bedroom": upper(0.8, 2.8, "night"),
  "house/walls-nursery": upper(-0.1, 1.9, "day"),
  "house/walls-bathroom": upper(-1, 1, "day"),
  "house/walls-garden": {
    on: ["enamel"],
    boxes: [
      [[-2.31, 0.9, -5], [-2.28, 5.3, 5]],
      [[-2.3, 0.9, -5.06], [2.3, 5.3, -5.03]],
      [[-2.3, 0.9, 5.03], [2.3, 5.3, 5.06]],
      [[-2.3, 5.54, -5], [2.3, 5.56, 5]],
    ],
    hour: "day",
  },
  "house/walls-attic": { on: ["sky"], boxes: [[[-9, 1, -3], [9, 3, 3]]], hour: "late" },
};

export const isGlass = ({ boxes }: Glass, p: Vec3): boolean => boxes.some(([min, max]) => p.every((v, i) => v >= min[i]! && v <= max[i]!));

const pictures = new WeakMap<Scene, Promise<Texture | null>>();

/** The picture for this model's windows, or null when it has none or the picture did not come: the old paint then stays. */
export function yardFor(scene: Scene, asset: string): Promise<Texture | null> | null {
  // WebGL 1 cannot choose a level of the picture.
  if (!GLASS[asset] || scene.getEngine().version < 2) return null;
  let picture = pictures.get(scene);
  if (!picture) {
    picture = loadPicture(scene, PICTURE, { srgb: false, timeout: TIMEOUT_MS });
    pictures.set(scene, picture);
    // The next house asks again.
    void picture.then((got) => got ?? pictures.delete(scene));
  }
  return picture;
}

const KIND = "glass";
const HOURS = { day: 0, late: 1, night: 2, dusk: 3 } as const;

class YardPlugin extends MaterialPluginBase {
  constructor(
    material: PBRMaterial,
    private readonly motion: Motion,
    private readonly picture: Texture,
    private readonly hour: Glass["hour"],
  ) {
    super(material, "NooksYard", 230, { NOOKS_YARD: false }, true, false);
    this.registerForExtraEvents = true;
    this._enable(true);
  }
  override getClassName(): string {
    return "NooksYard";
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.NOOKS_YARD = true;
  }
  override getAttributes(attributes: string[]): void {
    attributes.push(KIND);
  }
  override getSamplers(samplers: string[]): void {
    samplers.push("yardPicture");
  }
  override getUniforms() {
    return { externalUniforms: ["yardNow"] };
  }
  override hardBindForSubMesh(_ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    const { time, on, evening } = this.motion;
    const hour = evening && this.hour !== "night" ? "dusk" : this.hour;
    // Clouds stand somewhere even when they stand still.
    subMesh.effect?.setFloat4("yardNow", on ? time / LOOP_S : 0, on ? 1 : 0, HOURS[hour], 0);
    subMesh.effect?.setTexture("yardPicture", this.picture);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    return shaderType === "vertex"
      ? { CUSTOM_VERTEX_DEFINITIONS: `attribute float ${KIND};\nvarying float yardGlass;`, CUSTOM_VERTEX_MAIN_END: `yardGlass = ${KIND};` }
      : { CUSTOM_FRAGMENT_DEFINITIONS: DEFINITIONS, CUSTOM_FRAGMENT_BEFORE_FOG: DRAW };
  }
}

const DEFINITIONS = `
varying float yardGlass;
uniform vec4 yardNow;
uniform sampler2D yardPicture;
// The middle of the house, how far the rings are, and how many times their picture goes round.
const vec2 YARD_AT = vec2(8.0, 7.0);
const float YARD_NEAR = 16.0;
const float YARD_FAR = 50.0;
// The town lies lower than the house.
const float YARD_LOW = 3.0;
const float YARD_TIMES = 3.0;
const float YARD_WIDE = 1536.0;
// A ring's picture is a quarter as high as it is wide.
const float YARD_HIGH = 6.2831853 / YARD_TIMES / 4.0;

float yardHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float yardNoise(vec2 p, float period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = vec2(mod(i.x, period), i.y), b = vec2(mod(i.x + 1.0, period), i.y);
  return mix(mix(yardHash(a), yardHash(b), f.x), mix(yardHash(a + vec2(0.0, 1.0)), yardHash(b + vec2(0.0, 1.0)), f.x), f.y);
}
vec3 yardLinear(vec3 c) { return pow(c, vec3(2.2)); }

// Where the ray leaves a ring: how far along the ray.
float yardReach(vec2 o, vec2 d, float r) {
  float a = max(dot(d, d), 1e-6), b = dot(o, d);
  return (sqrt(max(b * b - a * (dot(o, o) - r * r), 0.0)) - b) / a;
}
vec4 yardRing(vec3 eye, vec3 ray, float r, float top, float low, float turn, float px, float sway) {
  float t = yardReach(eye.xz - YARD_AT, ray.xz, r);
  vec2 at = eye.xz + ray.xz * t - YARD_AT;
  float v = (eye.y + ray.y * t + low) / (r * YARD_HIGH);
  if (v > 1.0) return vec4(0.0);
  float u = atan(at.x, at.y) * YARD_TIMES / 6.2831853 + turn + sway * v * v;
  // The level is set by hand: next to the edge of a pane, and where the round closes, there is none to be had.
  float lod = clamp(log2(max(px * t / r * YARD_WIDE * YARD_TIMES / 6.2831853, 1.0)), 0.0, 4.0);
  float edge = exp2(lod) / (YARD_WIDE / 4.0);
  vec4 c = texture2DLodEXT(yardPicture, vec2(u, top + 0.5 * clamp(1.0 - v, edge, 1.0 - edge)), lod);
  return vec4(yardLinear(c.rgb / max(c.a, 0.004)), c.a);
}
vec3 yardSky(vec3 ray, float hour) {
  float up = max(ray.y, 0.0);
  float k = pow(min(up * 1.3, 1.0), 0.6);
  vec3 sky = hour < 0.5 ? mix(vec3(0.66, 0.85, 0.93), vec3(0.20, 0.50, 0.86), k)
    : hour < 1.5 ? mix(vec3(1.0, 0.66, 0.36), vec3(0.42, 0.58, 0.78), k)
    : hour < 2.5 ? mix(vec3(0.085, 0.13, 0.30), vec3(0.018, 0.034, 0.115), k)
    : mix(mix(vec3(0.95, 0.42, 0.22), vec3(0.42, 0.25, 0.42), smoothstep(0.0, 0.30, up)), vec3(0.07, 0.11, 0.33), smoothstep(0.12, 0.75, up));
  if (hour > 1.5 && hour < 2.5) {
    vec2 cell = vec2(atan(ray.x, ray.z) * 22.0, up * 26.0);
    vec2 id = floor(cell);
    float star = yardHash(id);
    vec2 to = fract(cell) - 0.3 - 0.4 * vec2(yardHash(id + 7.0), yardHash(id + 13.0));
    sky += vec3(0.9, 0.93, 1.0) * step(0.62, star) * smoothstep(0.075, 0.02, length(to)) * (0.35 + star * 0.5);
    float moon = acos(clamp(dot(ray, normalize(vec3(0.36, 0.33, -0.90))), -1.0, 1.0));
    sky += vec3(0.95, 0.90, 0.72) * (smoothstep(0.062, 0.056, moon) + 0.10 * exp(-moon * 7.0));
  }
  // Clouds lie on a flat ceiling, so they grow smaller towards the roofs.
  vec2 p = ray.xz / (up + 0.22) * 1.5;
  p.x += 24.0 * yardNow.x;
  float n = 0.56 * yardNoise(p, 24.0) + 0.29 * yardNoise(p * 2.0 + 3.7, 48.0) + 0.15 * yardNoise(p * 4.0 + 9.1, 96.0);
  float body = smoothstep(0.50, 0.60, n);
  float lit = smoothstep(0.50, 0.74, n);
  vec3 cloud = hour < 0.5 ? mix(vec3(0.97, 0.98, 1.0), vec3(0.86, 0.91, 0.97), lit)
    : hour < 1.5 ? mix(vec3(1.0, 0.80, 0.58), vec3(0.86, 0.60, 0.50), lit)
    : hour < 2.5 ? mix(vec3(0.13, 0.18, 0.36), vec3(0.08, 0.115, 0.25), lit)
    : mix(vec3(0.85, 0.42, 0.34), vec3(0.32, 0.22, 0.38), lit);
  return mix(sky, cloud, body * (hour < 1.5 ? 0.92 : 0.7) * smoothstep(0.0, 0.12, ray.y + 0.02));
}
vec3 yardThrough(vec3 eye, vec3 ray, float px) {
  float hour = yardNow.z;
  vec3 c = yardSky(ray, hour);
  vec4 town = yardRing(eye, ray, YARD_FAR, 0.5, YARD_LOW, 0.0, px, 0.0);
  // Glass of the town is the only blue in the picture: at night there is light behind some of it.
  float pane = smoothstep(1.2, 1.5, town.b / max(max(town.r, town.g), 0.01)) * town.a;
  float haze = hour < 0.5 ? 0.16 : 0.22;
  vec3 far = mix(town.rgb, hour < 0.5 ? vec3(0.66, 0.85, 0.93) : vec3(1.0, 0.66, 0.36), haze);
  if (hour > 1.5) far = town.rgb * (hour < 2.5 ? vec3(0.10, 0.145, 0.30) : vec3(0.17, 0.15, 0.30));
  c = mix(c, far, town.a);
  if (hour > 1.5) {
    vec2 at = eye.xz + ray.xz * yardReach(eye.xz - YARD_AT, ray.xz, YARD_FAR) - YARD_AT;
    float who = yardHash(floor(vec2(atan(at.x, at.y) * 18.0, (eye.y + ray.y * 50.0) * 0.4)));
    c = mix(c, vec3(1.0, 0.62, 0.20), pane * step(0.12, who));
  }
  vec3 light = hour < 0.5 ? vec3(1.0) : hour < 1.5 ? vec3(1.05, 0.84, 0.62) : hour < 2.5 ? vec3(0.10, 0.15, 0.28) : vec3(0.10, 0.105, 0.20);
  // The lawn, as far as the fence.
  if (ray.y < 0.0) {
    vec3 on = eye - ray * eye.y / ray.y;
    if (length(on.xz - YARD_AT) < YARD_NEAR) return light * mix(vec3(0.22, 0.44, 0.13), vec3(0.27, 0.51, 0.16), smoothstep(-0.2, 0.2, sin(on.x * 2.2 + on.z * 1.1)));
  }
  vec4 trees = yardRing(eye, ray, YARD_NEAR, 0.0, 0.0, 0.0, px, 0.0011 * yardNow.y * sin(6.2831853 * 120.0 * yardNow.x));
  return mix(c, trees.rgb * light, trees.a);
}
`;

const DRAW = `
{
  vec3 yardRay = normalize(vPositionW - vEyePosition.xyz);
  float yardPx = length(fwidth(yardRay));
  // Not on the slope from the pane to its frame.
  float glass = smoothstep(0.93, 0.99, yardGlass);
  if (glass > 0.0) {
    vec3 yard = yardThrough(vEyePosition.xyz, yardRay, yardPx);
    // Nothing of finalColor: there is the town that was painted here before, which would show through the trees.
    finalColor.rgb = mix(finalColor.rgb, yard, glass);
  }
}
`;

/** Opens the windows of a freshly loaded room. Its materials must be its own. */
export function setYard(meshes: readonly AbstractMesh[], asset: string, picture: Texture, motion: Motion): void {
  const glass = GLASS[asset]!;
  const done = new Set<PBRMaterial>();
  const panes = meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0 && m.material instanceof PBRMaterial && glass.on.includes(m.material.name.replace(/^nooks\//, "")));
  for (const m of panes) {
    const at = m.getVerticesData(VertexBuffer.PositionKind)!;
    // The files have z the other way round.
    const is = Float32Array.from({ length: at.length / 3 }, (_, i) => (isGlass(glass, [at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!]) ? 1 : 0));
    m.setVerticesBuffer(new VertexBuffer(m.getEngine(), is, KIND, false, false, 1));
    const material = m.material as PBRMaterial;
    if (!done.has(material)) new YardPlugin(material, motion, picture, glass.hour);
    done.add(material);
  }
}
