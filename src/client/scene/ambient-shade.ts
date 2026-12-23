// Ambient occlusion from the map (improve-rendering D5): every physically based material, static or
// moving, looks up how open the air is in front of it and dims the environment light, and the direct
// light about two thirds as much. It is one texture read and the same on every quality level, so nobody is darker on one level than on another.
import { Constants } from "@babylonjs/core/Engines/constants";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { RegisterMaterialPlugin, UnregisterMaterialPlugin } from "@babylonjs/core/Materials/materialPluginManager";
import { PBRBaseMaterial } from "@babylonjs/core/Materials/PBR/pbrBaseMaterial";
import { RawTexture3D } from "@babylonjs/core/Materials/Textures/rawTexture3D";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Scene } from "@babylonjs/core/scene";
import type { MapDef } from "../../shared/maps/types";
import { lightGrid, lightGridSlowly, PLAIN_LIGHT, type LightGrid } from "./area-light";
import { OCCLUSION_CELL, occlusionGrid, occlusionGridSlowly, type OcclusionGrid } from "./occlusion";

const NAME = "NooksAmbientShade";
/** The least environment light left in the most closed-in place: hiders stay visible (spec Fair brightness). */
export const SHADE_FLOOR = 0.35;

/** The shade and the light of one map. */
export interface MapLight {
  shade: OcclusionGrid;
  light: LightGrid;
}
interface Uploaded extends MapLight {
  shadeMap: RawTexture3D;
  softMap: RawTexture3D;
  directMap: RawTexture3D;
  roomMap: RawTexture3D;
  guestMap: RawTexture3D;
}

/**
 * An evening (lights-out): the light of the room's lamps by how far they are on, what comes in from the next room's, dusk or
 * fire, the lantern, and the little that the player's eyes make out in the dark. Rooms and lamps: room-lamps.ts.
 */
const EVENING = `
    int lampRoom = int(texture(roomGrid, lightAt).r * 255.0 + 0.5);
    vec4 lampHere = texelFetch(lampState, ivec2(lampRoom, 0), 0);
    vec3 duskHere = texelFetch(lampState, ivec2(lampRoom, 1), 0).rgb;
    // What the lamps of the next rooms send in, and how much of the lantern's light comes in when it is there.
    vec4 guest = texture(guestGrid, lightAt);
    vec4 eyes = texelFetch(lampState, ivec2(0, 2), 0);
    vec4 night = texelFetch(lampState, ivec2(1, 2), 0);
    vec4 lantern = texelFetch(lampState, ivec2(2, 2), 0);
    vec4 lanternIn = texelFetch(lampState, ivec2(3, 2), 0);
    float dark = 1.0 - lampHere.x;
    vec3 spill = guest.rgb * dark;
    // Not through walls: only in its own room, and through the openings of it.
    float reach = min(1.0, guest.a + (lampRoom == int(lanternIn.x + 0.5) ? lanternIn.w : 0.0) + (lampRoom == int(lanternIn.z + 0.5) ? 1.0 - lanternIn.w : 0.0));
    vec3 toLantern = lantern.xyz - vPositionW;
    float lanternFar = length(toLantern);
    float shine = max(0.0, 1.0 - lanternFar / lanternIn.y);
    shine *= shine * lantern.w * reach * (0.4 + 0.6 * max(dot(normalW, toLantern / max(lanternFar, 0.001)), 0.0)) * (1.0 - 0.8 * lampHere.x);
#ifdef NOOKS_FADES
    // The server sends no mice from beyond the cat's sight, so what they can turn into goes there too: neither appears alone.
    float seen = 1.0 - smoothstep(eyes.w - 0.5, eyes.w, distance(vPositionW, eyes.xyz));
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= mix(1.0, seen, night.w * dark)) discard;
#endif
    float near = 1.0 - smoothstep(0.35 * eyes.w, eyes.w, distance(vPositionW, eyes.xyz));
#ifdef REFLECTION
    // The baked light is that of the lamp: half of it stays, for the corners.
    finalIrradiance *= mix(vec3(1.0), pow(max(aoOut.ambientOcclusionColor, vec3(0.08)), vec3(-0.5)), dark);
#endif
    softLight = softLight * lampHere.x + spill * 0.85 + duskHere * directHere.a * (0.35 + 0.65 * dark) + vec3(0.72, 0.88, 1.2) * mix(night.y, night.x, near) * dark + vec3(2.4, 1.55, 0.76) * shine;
    directLight = directLight * lampHere.x + spill * 0.3 + vec3(0.03, 0.04, 0.06) * dark;
    nooksGrey = night.z * dark * (1.0 - min(1.0, shine * 3.0)) * (1.0 - min(0.8, spill.r));
    if (lampsNow.y > 0.5) finalEmissive += step(0.6, surfaceAlbedo.r) * surfaceAlbedo * 1.5 * (lampsNow.y > 1.5 ? lantern.w : lampHere.x);
`;

/**
 * The wave of the cat's echo (echo.ts), the same on everything it runs over: a mouse in disguise and a real object light up
 * alike. A bright front, then rings in a wake that is darker and cooler than the warm rooms, and less of it all the farther
 * it has come. With reduced motion only a tint.
 */
const ECHO_WAVE = `
vec4 wave = texelFetch(lampState, ivec2(4, 2), 0);
if (wave.w > 0.0) {
  vec4 echo = texelFetch(lampState, ivec2(5, 2), 0);
  float waveFar = distance(vPositionW, wave.xyz);
  float behind = wave.w - waveFar;
  float past = step(0.0, behind);
  float front = smoothstep(-0.16, 0.0, behind) * exp(-3.6 * max(behind, 0.0)) * (0.35 + 0.65 * smoothstep(1.0, 4.0, waveFar));
  float rings = past * exp(-0.5 * behind) * pow(0.5 + 0.5 * cos(behind * 7.0), 5.0);
  float wake = past * exp(-0.4 * behind);
  float fade = echo.y * step(waveFar, echo.x) * (1.0 - smoothstep(0.6, 1.0, waveFar / echo.x));
  if (echo.z > 0.5) {
    finalColor.rgb = mix(finalColor.rgb, finalColor.rgb * vec3(0.62, 0.95, 0.93) + vec3(0.0, 0.05, 0.05), 0.8 * fade);
  } else {
    finalColor.rgb = mix(finalColor.rgb, finalColor.rgb * vec3(0.30, 0.62, 0.66), wake * fade);
    finalColor.rgb = mix(finalColor.rgb, vec3(0.22, 0.86, 0.78), rings * 0.6 * fade);
    finalColor.rgb = mix(finalColor.rgb, vec3(0.95, 1.30, 1.12), front * 0.9 * fade);
  }
}
`;

class AmbientShadePlugin extends MaterialPluginBase {
  /** How strongly this shade applies to the environment light: less where a lightmap also does it. */
  ambient = 1;
  /** 1 for lamps: their bright paint glows while the light of their room is on. 2 for the lantern, which glows in the dark. */
  glass = 0;
  /** Whether the cat cannot see it far away in a dark room. A shader of its own: one that can leave out pixels is slower on phones. */
  fades = false;

  constructor(
    material: Material,
    private readonly shade: Uploaded,
    private readonly lamps: BaseTexture,
  ) {
    super(material, NAME, 210, { NOOKS_FADES: false }, true, true);
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.NOOKS_FADES = this.fades;
  }
  override getClassName(): string {
    return NAME;
  }
  override getSamplers(samplers: string[]): void {
    samplers.push("shadeGrid", "softGrid", "directGrid", "roomGrid", "guestGrid", "lampState");
  }
  override getUniforms() {
    return {
      ubo: [{ name: "shadeMin", size: 3, type: "vec3" }, { name: "shadeScale", size: 3, type: "vec3" }, { name: "lightMin", size: 3, type: "vec3" }, { name: "lightScale", size: 3, type: "vec3" }, { name: "shadeAmbient", size: 1, type: "float" }, { name: "lampsNow", size: 2, type: "vec2" }],
      // For the materials that are compiled without uniform buffers.
      fragment: "uniform vec3 shadeMin;\nuniform vec3 shadeScale;\nuniform vec3 lightMin;\nuniform vec3 lightScale;\nuniform float shadeAmbient;\nuniform vec2 lampsNow;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    for (const [name, { min, size, cell }] of [["shade", this.shade.shade], ["light", this.shade.light]] as const) {
      ubo.updateFloat3(`${name}Min`, min[0], min[1], min[2]);
      ubo.updateFloat3(`${name}Scale`, 1 / (size[0] * cell), 1 / (size[1] * cell), 1 / (size[2] * cell));
    }
    ubo.updateFloat("shadeAmbient", this.ambient);
    // Whether it is evening, and whether this is a lamp.
    ubo.updateFloat2("lampsNow", this.shade.light.rooms ? 1 : 0, this.glass);
    ubo.setTexture("roomGrid", this.shade.roomMap);
    ubo.setTexture("guestGrid", this.shade.guestMap);
    ubo.setTexture("lampState", this.lamps);
    ubo.setTexture("shadeGrid", this.shade.shadeMap);
    ubo.setTexture("softGrid", this.shade.softMap);
    ubo.setTexture("directGrid", this.shade.directMap);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform highp sampler3D shadeGrid;\nuniform mediump sampler3D softGrid;\nuniform mediump sampler3D directGrid;\nuniform mediump sampler3D roomGrid;\nuniform mediump sampler3D guestGrid;\nuniform highp sampler2D lampState;\nfloat nooksGrey = 0.0;",
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifndef UNLIT
{
  // The light of the area, a little in front of the surface: never that of the room behind a wall.
  vec3 lightAt = (vPositionW + normalW * 0.075 - lightMin) * lightScale;
  vec4 directHere = texture(directGrid, lightAt);
  vec3 softLight = texture(softGrid, lightAt).rgb * ${(255 / 127).toFixed(6)};
  vec3 directLight = directHere.rgb * ${(255 / 127).toFixed(6)};
  if (lampsNow.x > 0.5) {
${EVENING}
  }
  float open = texture(shadeGrid, (vPositionW + normalW * ${(OCCLUSION_CELL * 0.6).toFixed(3)} - shadeMin) * shadeScale).r;
  float shade = mix(${SHADE_FLOOR.toFixed(2)}, 1.0, open * open * open);
#ifdef REFLECTION
  float ambientShade = mix(1.0, shade, shadeAmbient);
  finalIrradiance *= ambientShade * softLight;
  finalRadianceScaled *= ambientShade * softLight;
#endif
  // The key light stands for a wide soft source, so close surroundings take part of it too.
  finalDiffuse *= mix(1.0, shade, 0.65) * directLight;
#ifdef SPECULARTERM
  finalSpecularScaled *= directLight;
#endif
}
#endif
`,
      // The eye sees little colour in the dark, but what shines keeps it.
      CUSTOM_FRAGMENT_BEFORE_FOG: `
if (nooksGrey > 0.0) {
  float greyLight = dot(finalColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  finalColor.rgb = mix(finalColor.rgb, greyLight * vec3(0.72, 0.90, 1.28), nooksGrey * (1.0 - smoothstep(0.2, 0.6, greyLight)));
}
${ECHO_WAVE}`,
    };
  }
}

/** With a baked lightmap half of this shade stays: the bake is coarser than the grid in corners. */
export function shareAmbientWithLightmap(material: Material): void {
  const plugin = material.pluginManager?.getPlugin<AmbientShadePlugin>(NAME);
  if (plugin) plugin.ambient = 0.5;
}

/** The bright paint of this material is the glass of lamps. Set it before it is frozen. */
export function glowsAsLamp(material: Material, as: "lamp" | "lantern" = "lamp"): void {
  const plugin = material.pluginManager?.getPlugin<AmbientShadePlugin>(NAME);
  if (plugin) plugin.glass = as === "lamp" ? 1 : 2;
}

/** Mice, and objects a mouse can turn into: in a dark room the cat sees them close by only, both in the same way. */
export function fadesInDark(material: Material | null | undefined): void {
  const plugin = material?.pluginManager?.getPlugin<AmbientShadePlugin>(NAME);
  if (!plugin || plugin.fades) return;
  plugin.fades = true;
  plugin.markAllDefinesAsDirty();
}

/** The worker's answer is waited for this long; then the game also works it out itself, between frames. */
const WORKER_MS = 10_000;

/** No shade anywhere, until a map's own grid is ready. */
export const NO_SHADE: OcclusionGrid = { size: [4, 1, 1], min: [0, 0, 0], cell: 1000, values: new Uint8Array(4).fill(255) };

export const NO_LIGHT: MapLight = { shade: NO_SHADE, light: PLAIN_LIGHT };

/** The shade and light grids of a map, worked out beside the game where the browser can. Never holds up a frame. */
export function mapLight({ boxes, bounds, rooms, placements, windows }: MapDef, evening = false): Promise<MapLight> {
  const lit = { boxes, bounds, rooms, placements, windows, evening };
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let over = false;
    const finish = (light: MapLight | null) => {
      if (over || !light) return;
      over = true;
      clearTimeout(timer);
      worker?.terminate();
      resolve(light);
    };
    let asked = false;
    const here = () => {
      if (asked) return;
      asked = true;
      void (async () => {
        const shade = await occlusionGridSlowly(boxes, bounds, () => over);
        const light = await lightGridSlowly(lit, () => over);
        finish(shade && light && { shade, light });
      })();
    };
    const timer = setTimeout(here, WORKER_MS);
    try {
      worker = new Worker(new URL("./occlusion-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<MapLight>) => finish(e.data);
      worker.onerror = here;
      worker.postMessage(lit);
    } catch {
      here();
    }
  });
}

export interface AmbientShade {
  /** From now on the shade and the light are those of another map. Frozen materials show it once they are frozen again. */
  setLight(light: MapLight): void;
  /** The light that comes in from next rooms: `colors` are what each room's lamps send out now, and `lantern` how much the lantern is in each room. */
  setGuests(colors: readonly (readonly number[])[], lantern: readonly number[]): void;
  dispose(): void;
}

/** Shades every PBR material made in `scene` from now on. */
export function createAmbientShade(scene: Scene, map: MapDef, lamps: BaseTexture): AmbientShade {
  // 3D textures need WebGL2; the rare browser without it draws the rooms without this shade.
  if (scene.getEngine().version < 2) return { setLight: () => {}, setGuests: () => {}, dispose: () => {} };
  const volume = ([nx, ny, nz]: readonly number[], values: Uint8Array, format: number, mode: number = Texture.BILINEAR_SAMPLINGMODE) => {
    const texture = new RawTexture3D(values, nx!, ny!, nz!, format, scene, false, false, mode);
    texture.wrapU = texture.wrapV = texture.wrapR = Texture.CLAMP_ADDRESSMODE;
    return texture;
  };
  const upload = ({ shade, light }: MapLight): Uploaded => ({
    shade,
    light,
    shadeMap: volume(shade.size, shade.values, Constants.TEXTUREFORMAT_R),
    softMap: volume(light.size, light.soft, Constants.TEXTUREFORMAT_RGBA),
    directMap: volume(light.size, light.direct, Constants.TEXTUREFORMAT_RGBA),
    // By day small ones that nobody reads. Rows of single bytes need a width of a multiple of four, so the numbers go in all four values.
    roomMap: volume(light.rooms ? light.size : [1, 1, 1], light.rooms ? Uint8Array.from({ length: light.rooms.length * 4 }, (_, i) => light.rooms![i >> 2]!) : new Uint8Array(4), Constants.TEXTUREFORMAT_RGBA, Texture.NEAREST_SAMPLINGMODE),
    guestMap: volume(light.rooms ? light.size : [1, 1, 1], new Uint8Array(light.rooms ? light.rooms.length * 4 : 4), Constants.TEXTUREFORMAT_RGBA),
  });
  const free = ({ shadeMap, softMap, directMap, roomMap, guestMap }: Uploaded) => [shadeMap, softMap, directMap, roomMap, guestMap].forEach((t) => t.dispose());
  const shade = upload({ shade: occlusionGrid(map.boxes, map.bounds), light: lightGrid(map) });
  let guests: Uint8Array | null = null;
  RegisterMaterialPlugin(NAME, (material) => (material instanceof PBRBaseMaterial && material.getScene() === scene ? new AmbientShadePlugin(material, shade, lamps) : null));
  return {
    setLight(light) {
      const old = { ...shade };
      Object.assign(shade, upload(light));
      free(old);
      guests = null;
    },
    setGuests(colors, lantern) {
      const { rooms, spill } = shade.light;
      if (!rooms || !spill) return;
      guests ??= new Uint8Array(rooms.length * 4);
      guests.fill(0);
      for (let i = 0; i < spill.cells.length; i++) {
        const at = spill.cells[i]! * 4;
        const share = spill.shares[i]!;
        const color = colors[spill.rooms[i]!]!;
        for (let k = 0; k < 3; k++) guests[at + k] = Math.min(255, guests[at + k]! + color[k]! * share);
        guests[at + 3] = Math.min(255, guests[at + 3]! + lantern[spill.rooms[i]!]! * share);
      }
      shade.guestMap.update(guests);
    },
    dispose() {
      UnregisterMaterialPlugin(NAME);
      free(shade);
    },
  };
}
