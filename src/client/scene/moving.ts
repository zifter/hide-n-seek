// Movement of still things in the shader (OpenSpec living-house D1): a vertex says how far and in which turn of the
// clock it moves, so a curtain or a globe stays part of its model and costs no draw call. Only this device sees it
// and nothing asks for it: it depends on the time alone, never on a player.
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import { LOOP_S, MOVING, type Light, type Move, type Moving } from "./moves";

const NAME = "NooksMoving";
const KIND = "sway";

/** The movement of one scene; every moving material reads it for each draw. */
export interface Motion {
  /** Seconds. */
  time: number;
  /** Off for players who reduce motion: everything is then where its model has it. */
  on: boolean;
  /** Also light that wanders over large surfaces. */
  light: boolean;
  /** Dusk outside the windows. */
  evening?: boolean;
}

/** Of the paint material the vertex colours are relative to (assets/blender/kit.py). */
const PAINT: Vec3 = [0.894, 0.878, 0.837];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const part = (v: number) => v - Math.floor(v);
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Whether a vertex colour is this paint under any shade. */
export function isTint(tint: number, r: number, g: number, b: number): boolean {
  const want = [16, 8, 0].map((s, i) => linear(((tint >> s) & 255) / 255) / PAINT[i]!);
  const dot = want[0]! * r + want[1]! * g + want[2]! * b;
  return dot / (Math.hypot(...want) * Math.hypot(r, g, b) || 1) > 0.9975;
}

const within = (p: Vec3, [min, max]: readonly [Vec3, Vec3]) => p.every((v, i) => v >= min[i]! && v <= max[i]!);

/**
 * How the vertex at `p` moves, in the model's frame: x, y, z and w. The whole part of w is the number of swings in a loop, the rest where in
 * a swing it is at the start. Below zero it turns, and x, y, z lead to it from the axis; from half a turn on, backwards.
 */
export function swayAt(m: Move, p: Vec3): [number, number, number, number] | null {
  if (!within(p, m.box) || m.except?.some((b) => within(p, b))) return null;
  const count = Math.round(LOOP_S / m.period);
  switch (m.how) {
    case "swing": {
      const [x, y, z] = [p[0] - m.pivot[0], p[1] - m.pivot[1], p[2] - m.pivot[2]];
      const [a, b, c] = m.axis;
      return [(b * z - c * y) * m.angle, (c * x - a * z) * m.angle, (a * y - b * x) * m.angle, count];
    }
    case "hang": {
      const k = clamp((p[1] - m.top) / (m.free - m.top));
      let along = p[0] * m.waves[0] + p[1] * m.waves[1] + p[2] * m.waves[2];
      if (m.each) {
        const long = Math.hypot(...m.waves);
        along = Math.round(along / long / m.each) * m.each * long;
      }
      return [m.by[0] * k, m.by[1] * k, m.by[2] * k, count + part(along)];
    }
    case "flutter": {
      const k = clamp((p[1] - m.top) / (m.free - m.top)) * m.by;
      const [x, z] = [Math.abs(p[0]) - m.room[0], Math.abs(p[2]) - m.room[1]];
      const phase = count + part((p[0] + p[2]) * m.waves);
      return x > z ? [-Math.sign(p[0]) * k, 0, 0, phase] : [0, 0, -Math.sign(p[2]) * k, phase];
    }
    case "turn": {
      const d: Vec3 = [p[0] - m.pivot[0], p[1] - m.pivot[1], p[2] - m.pivot[2]];
      const h = d[0] * m.axis[0] + d[1] * m.axis[1] + d[2] * m.axis[2];
      const r: Vec3 = [d[0] - h * m.axis[0], d[1] - h * m.axis[1], d[2] - h * m.axis[2]];
      if (m.within && Math.hypot(...r) > m.within) return null;
      return [...r, -(count + (m.back ? 0.75 : 0.25))];
    }
    case "slide":
      return [...m.by, count];
    case "shine": {
      const cell = p.map((v) => Math.round(v / m.spot));
      return [0, 0, 0, count + part(Math.abs(Math.sin(cell[0]! * 12.99 + cell[1]! * 37.7 + cell[2]! * 78.23)) * 43758.5)];
    }
  }
}

/** The movement of all vertices of a mesh, or null when none of them moves. The files have z the other way round. */
function swayOf(mesh: Mesh, moves: readonly Move[]): Float32Array | null {
  const at = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!at) return null;
  const tinted = moves.some((m) => m.tints) ? mesh.getVerticesData(VertexBuffer.ColorKind) : null;
  const wide = tinted && tinted.length / (at.length / 3);
  const out = new Float32Array((at.length / 3) * 4);
  let some = false;
  for (let i = 0; i < at.length / 3; i++) {
    const p: Vec3 = [at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!];
    for (const m of moves) {
      const s = swayAt(m, p);
      if (!s) continue;
      if (m.tints) {
        const c = i * (wide ?? 0);
        if (!tinted || !m.tints.some((t) => isTint(t, tinted[c]!, tinted[c + 1]!, tinted[c + 2]!))) continue;
      }
      out.set([s[0], s[1], -s[2], s[3]], i * 4);
      some = true;
      break;
    }
  }
  return some ? out : null;
}

class MovingPlugin extends MaterialPluginBase {
  constructor(
    material: PBRMaterial,
    private readonly motion: Motion,
    private readonly moves: readonly Move[],
    private readonly light: Light | undefined,
  ) {
    super(material, NAME, 220, { NOOKS_SWAY: false, NOOKS_SHINE: false, NOOKS_FIRE: false, NOOKS_FLAMES: false, NOOKS_RIPPLE: false, NOOKS_GLEAM: false }, true, false);
    // Before it is enabled: it wants the call before every draw.
    this.registerForExtraEvents = true;
    this._enable(true);
  }
  override getClassName(): string {
    return NAME;
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.NOOKS_SWAY = this.moves.length > 0;
    defines.NOOKS_SHINE = this.moves.some((m) => m.how === "shine");
    defines.NOOKS_FIRE = this.light?.kind === "fire";
    defines.NOOKS_FLAMES = this.light?.kind === "flames";
    defines.NOOKS_RIPPLE = this.light?.kind === "ripple";
    defines.NOOKS_GLEAM = this.light?.kind === "gleam";
  }
  override getAttributes(attributes: string[]): void {
    if (this.moves.length) attributes.push(KIND);
  }
  override getUniforms() {
    // Set for every draw, so not in the buffer that a frozen material keeps.
    return { externalUniforms: ["movingNow", "movingAxis", "movingLight"] };
  }
  override hardBindForSubMesh(_ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    const effect = subMesh.effect;
    if (!effect) return;
    const { time, on, light } = this.motion;
    const turn = this.moves.find((m) => m.how === "turn");
    const [x, y, z] = turn?.how === "turn" ? turn.axis : [0, 1, 0];
    // Things on a wall only move away from it.
    const lean = this.moves.some((m) => m.how === "flutter" || m.how === "slide" || (m.how === "hang" && m.wall)) ? 1.3 : 0;
    effect.setFloat4("movingNow", on ? part(time / LOOP_S) : 0, on ? 1 : 0, on && light ? 1 : 0, lean);
    // An axis is mirrored the other way than a place.
    effect.setFloat3("movingAxis", -x, -y, z);
    const l = this.light;
    if (l?.kind === "ripple") effect.setFloat4("movingLight", l.at[0], l.at[1], -l.at[2], l.reach);
    if (l?.kind === "flames") effect.setFloat4("movingLight", l.low, l.high, 0, 0);
    if (l?.kind === "gleam") effect.setFloat4("movingLight", l.from, l.to, l.low, l.high);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    return shaderType === "vertex" ? VERTEX : FRAGMENT;
  }
}

const WAVE = `
uniform vec4 movingNow;
float movingTurn(float count) { return fract(count * movingNow.x); }
float movingWave(float count, float start) { return sin(6.2831853 * (movingTurn(count) + start)); }
`;

const VERTEX = {
  CUSTOM_VERTEX_DEFINITIONS: `${WAVE}
varying vec3 movingAt;
#ifdef NOOKS_SWAY
attribute vec4 ${KIND};
uniform vec3 movingAxis;
#endif
#ifdef NOOKS_SHINE
varying float movingShine;
#endif
`,
  CUSTOM_VERTEX_UPDATE_POSITION: `
movingAt = position;
#ifdef NOOKS_SWAY
{
  float swings = abs(${KIND}.w);
  float start = fract(swings);
  if (${KIND}.w > 0.0) {
    float at = movingWave(floor(swings), start);
    // A second, smaller swing keeps cloth and leaves from ticking like a clock.
    float more = 0.35 * movingWave(floor(swings) * 2.0, start + 0.2);
    positionUpdated += ${KIND}.xyz * movingNow.y * (at + (start > 0.0 ? more : 0.0) + movingNow.w);
#ifdef NOOKS_SHINE
    movingShine = movingNow.y * at;
#endif
  } else if (swings > 0.0) {
    float turn = 6.2831853 * movingTurn(floor(swings)) * movingNow.y * (start > 0.5 ? -1.0 : 1.0);
    positionUpdated += ${KIND}.xyz * (cos(turn) - 1.0) + cross(movingAxis, ${KIND}.xyz) * sin(turn);
    normalUpdated = mix(movingAxis * dot(movingAxis, normalUpdated), normalUpdated, cos(turn)) + cross(movingAxis, normalUpdated) * sin(turn);
  }
}
#endif
`,
};

const FRAGMENT = {
  CUSTOM_FRAGMENT_DEFINITIONS: `${WAVE}
varying vec3 movingAt;
uniform vec4 movingLight;
#ifdef NOOKS_SHINE
varying float movingShine;
#endif
`,
  CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef NOOKS_SHINE
finalEmissive += surfaceAlbedo * max(0.0, movingShine) * 0.8;
#endif
#if defined(NOOKS_FIRE) && defined(EMISSIVE)
{
  // The flames lick up through the same picture; the bed of embers below them breathes.
  const float BED = 0.73;
  vec2 at = vEmissiveUV;
  float up = clamp((BED - at.y) / BED, 0.0, 1.0);
  if (at.y < BED) {
    at.x += up * (0.05 * movingWave(300.0, at.y * 1.7) + 0.025 * movingWave(520.0, at.y * 3.1 + at.x));
    at.y = clamp(at.y + up * (0.10 * movingWave(260.0, at.x * 1.3) + 0.06 * movingWave(430.0, at.x * 2.9)), 0.01, BED - 0.01);
  }
  vec3 fire = texture2D(emissiveSampler, at).rgb;
#ifdef GAMMAEMISSIVE
  fire = toLinearSpace(fire);
#endif
  float glow = vEmissiveUV.y < BED ? 1.0 : 0.85 + 0.4 * movingWave(110.0, vEmissiveUV.x * 1.4) * movingWave(170.0, vEmissiveUV.x * 2.3 + 0.3);
  finalEmissive = vEmissiveColor * fire * glow * vEmissiveInfos.y * vLightingIntensity.y;
}
#endif
#ifdef NOOKS_FLAMES
{
  // The glass in the sides of the stove: flames behind it, in the colours of the fire picture.
  float along = movingAt.x + movingAt.z;
  float up = clamp((movingAt.y - movingLight.x) / (movingLight.y - movingLight.x), 0.0, 1.0);
  float x = along + (0.02 + 0.07 * up) * movingWave(290.0, up * 1.3 + along) + 0.03 * up * movingWave(510.0, up * 2.6);
  float tongues = 0.45 * abs(sin(9.0 * x + 0.4)) + 0.32 * abs(sin(16.0 * x + 1.9)) + 0.2 * abs(sin(27.0 * x));
  float high = 0.35 + 0.75 * tongues * (0.9 + 0.2 * movingWave(230.0, along * 1.5));
  float heat = clamp(1.05 - up / high, 0.0, 1.0);
  vec3 fire = mix(vec3(0.12, 0.012, 0.002), vec3(0.95, 0.16, 0.015), smoothstep(0.0, 0.4, heat));
  fire = mix(fire, vec3(1.1, 0.5, 0.1), smoothstep(0.45, 1.0, heat));
  finalDiffuse *= 0.25;
#ifdef REFLECTION
  finalIrradiance *= 0.25;
#endif
  finalEmissive += fire;
}
#endif
#if defined(NOOKS_RIPPLE) && defined(REFLECTION)
{
  // Light from the water on the ceiling. As much darker as brighter, so the room stays as light as it was.
  vec2 from = movingAt.xz - movingLight.xz;
  float near = movingNow.z * smoothstep(0.25, 0.0, abs(movingAt.y - movingLight.y)) * smoothstep(1.0, 0.25, length(from * vec2(0.8, 1.2)) / movingLight.w);
  if (near > 0.0) {
    vec2 q = from * 0.8;
    q += 0.11 * vec2(movingWave(90.0, q.y * 1.9), movingWave(75.0, q.x * 1.7 + 0.4));
    q += 0.06 * vec2(movingWave(130.0, q.y * 4.1 + 0.2), movingWave(115.0, q.x * 3.7));
    float net = abs(sin(9.4 * q.x + 3.0 * q.y)) * abs(sin(8.2 * q.y - 3.4 * q.x));
    finalIrradiance *= 1.0 + near * (0.75 * pow(1.0 - net, 5.0) - 0.16);
  }
}
#endif
#ifdef NOOKS_GLEAM
{
  // The window in the enamel: two narrow panes that wander along the side.
  float along = movingAt.x - mix(movingLight.x, movingLight.y, 0.5 + 0.5 * movingWave(24.0, 0.0));
  float high = smoothstep(movingLight.z, movingLight.z + 0.03, movingAt.y) * smoothstep(movingLight.w, movingLight.w - 0.03, movingAt.y);
  along += 0.35 * (movingAt.y - movingLight.z);
  float panes = smoothstep(0.10, 0.08, abs(abs(along) - 0.11));
  finalEmissive += vec3(0.9, 0.97, 1.0) * movingNow.z * 0.35 * high * panes;
}
#endif
`,
};

/** What moves in a model, or undefined. */
export const movingOf = (asset: string): Moving | undefined => MOVING[asset];

/** Paint under a hand that now moves: the shade the model has where the hand was goes. */
function unshade(meshes: readonly Mesh[], boxes: NonNullable<Moving["unshade"]>): void {
  for (const m of meshes)
    for (const { on, box } of boxes) {
      if (m.material!.name.replace(/^nooks\//, "") !== on) continue;
      const at = m.getVerticesData(VertexBuffer.PositionKind);
      const paint = m.getVerticesData(VertexBuffer.ColorKind);
      if (!at || !paint) continue;
      const wide = paint.length / (at.length / 3);
      const inside = Array.from({ length: at.length / 3 }, (_, i) => i).filter((i) => within([at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!], box));
      const light = inside.reduce((best, i) => (paint[i * wide]! > paint[best * wide]! ? i : best), inside[0] ?? 0);
      const out = Float32Array.from(paint);
      for (const i of inside) for (let k = 0; k < 3; k++) out[i * wide + k] = paint[light * wide + k]!;
      m.setVerticesData(VertexBuffer.ColorKind, out, false, wide);
    }
}

/** Sets the parts of a freshly loaded model in motion. Its materials must be its own. */
export function setMoving(meshes: readonly AbstractMesh[], { moves = [], lights = [], unshade: plain = [] }: Moving, motion: Motion): void {
  const solid = meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0 && m.material instanceof PBRMaterial);
  unshade(solid, plain);
  for (const material of new Set(solid.map((m) => m.material as PBRMaterial))) {
    const key = material.name.replace(/^nooks\//, "");
    const using = solid.filter((m) => m.material === material);
    const mine = moves.filter((m) => m.on === key);
    const sways = mine.length ? using.map((m) => swayOf(m, mine)) : [];
    const moved = sways.some(Boolean);
    const light = lights.find((l) => l.on === key);
    if (!moved && !light) continue;
    if (moved)
      using.forEach((m, i) => m.setVerticesBuffer(new VertexBuffer(m.getEngine(), sways[i] ?? new Float32Array(m.getTotalVertices() * 4), KIND, false, false, 4)));
    new MovingPlugin(material, motion, moved ? mine : [], light);
  }
}
