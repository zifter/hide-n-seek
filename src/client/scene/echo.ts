// The cat's echo on screen (spec echolocation). The wave is light on the surfaces it runs over: the shader of every room
// material draws it (ambient-shade.ts), so it goes through walls and costs no draw call. What it found, the cat sees through
// walls: mice as figures, mice in disguise as blurred spots.
import { Constants } from "@babylonjs/core/Engines/constants";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ECHO } from "../../shared/constants";
import { echoStrength, type EchoFound, type EchoWave } from "../../shared/echo";
import type { Vec3 } from "../../shared/geom";
import { fades, overAll, setStrength, shownMouse } from "./shown-mouse";

/** What the shader draws of a wave. */
export interface WaveLight {
  pos: Vec3;
  /** How far the front is, m. */
  front: number;
  /** 0 to 1. */
  strength: number;
  /** Reduced motion: a still glow around the cat in place of the running rings. */
  calm: boolean;
}

export interface EchoView {
  call(wave: EchoWave): void;
  /** Shows the cat what its wave has just reached. */
  show(found: EchoFound): void;
  /** Every frame, server ms. */
  frame(now: number, calm: boolean): void;
  clear(): void;
  dispose(): void;
}

/** The rings behind the front run out past the end of the wave for this part of its time. */
const RUN_OUT = 0.3;
/** What the echo shows comes softly, ms. */
const SOFT_IN_MS = 90;
const BLUR_PX = 64;

/** The wave at a moment, or null when there is nothing to draw. */
export function waveLight(w: EchoWave, now: number, calm: boolean): WaveLight | null {
  const k = (now - w.at) / ECHO.waveMs;
  if (k <= 0 || k >= 1 + RUN_OUT) return null;
  if (calm) return { pos: w.pos, front: ECHO.radius, strength: Math.sin((k / (1 + RUN_OUT)) * Math.PI), calm };
  return { pos: w.pos, front: k * ECHO.radius, strength: Math.min(1, (1 + RUN_OUT - k) / RUN_OUT), calm };
}

/** How large something shown is, by how long ago the wave reached it, ms. It goes by fading, not by getting small. */
export function shownSize(ms: number, calm = false): number {
  if (ms < 0) return 0;
  return calm ? 1 : 1 - (1 - Math.min(1, ms / SOFT_IN_MS)) ** 2;
}

/** A round spot without an edge: nothing in it tells where its middle is to the centimetre. */
function blurTexture(scene: Scene): RawTexture {
  const data = new Uint8Array(BLUR_PX * BLUR_PX * 4);
  for (let y = 0; y < BLUR_PX; y++)
    for (let x = 0; x < BLUR_PX; x++) {
      const r = Math.hypot(x + 0.5 - BLUR_PX / 2, y + 0.5 - BLUR_PX / 2) / (BLUR_PX / 2);
      const k = Math.max(0, 1 - r * r);
      data.set([255, 255, 255, Math.round(255 * 0.78 * k * k * (3 - 2 * k))], (y * BLUR_PX + x) * 4);
    }
  const t = new RawTexture(data, BLUR_PX, BLUR_PX, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  t.hasAlpha = true;
  return t;
}

export function createEchoView(scene: Scene, light: (wave: WaveLight | null) => void): EchoView {
  let wave: EchoWave | null = null;
  let shown: { at: number; mesh: InstancedMesh }[] = [];
  let mouse: Mesh | null = null;
  let spot: Mesh | null = null;
  const blur = (): Mesh => {
    if (spot) return spot;
    spot = CreatePlane("echo-spot", { size: ECHO.blur * 2 }, scene);
    const m = overAll(scene, "echo-spot");
    m.opacityTexture = blurTexture(scene);
    m.backFaceCulling = false;
    spot.material = m;
    spot.isPickable = false;
    spot.setEnabled(false);
    fades(spot);
    return spot;
  };
  const add = (from: Mesh, at: number, pos: Vec3): InstancedMesh => {
    const mesh = from.createInstance("echoed");
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.position.set(...pos);
    mesh.scaling.setAll(0.01);
    setStrength(mesh, 0);
    shown.push({ at, mesh });
    return mesh;
  };
  const clear = () => {
    if (wave) light(null);
    wave = null;
    for (const s of shown) s.mesh.dispose();
    shown = [];
  };
  return {
    call: (w) => void (wave = w),
    show(found) {
      for (const m of found.mice) add((mouse ??= shownMouse(scene)), found.at, m.pos).rotation.y = m.yaw;
      for (const pos of found.spots) add(blur(), found.at, pos).billboardMode = Mesh.BILLBOARDMODE_ALL;
    },
    frame(now, calm) {
      if (wave) {
        const l = waveLight(wave, now, calm);
        light(l);
        if (!l && now > wave.at) wave = null;
      }
      if (!shown.length) return;
      shown = shown.filter((s) => {
        const ms = now - s.at;
        if (ms >= ECHO.showMs) {
          s.mesh.dispose();
          return false;
        }
        s.mesh.scaling.setAll(Math.max(0.01, shownSize(ms, calm)));
        setStrength(s.mesh, echoStrength(ms));
        return true;
      });
    },
    clear,
    dispose() {
      clear();
      for (const m of [mouse, spot]) m?.dispose(false, true);
    },
  };
}
