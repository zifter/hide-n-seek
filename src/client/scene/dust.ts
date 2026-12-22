// Dust in the window light (improve-rendering D8): a few slow specks that hang only inside the sun
// that comes through the windows. Decoration: too small and faint to hide anybody.
import { Constants } from "@babylonjs/core/Engines/constants";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";

export const DUST_SPECKS = 140;

/** A random point in the sunlight between the windows and the floor. `sun` is the light's direction. */
export function pointInSun(map: MapDef, sun: Vec3, random: () => number = Math.random): Vec3 {
  const w = map.windows[Math.min(map.windows.length - 1, Math.floor(random() * map.windows.length))]!;
  // On the inner face of the wall, leaving out what the edges of the slanted opening shade.
  const through = (w.max[2] - w.min[2]) / sun[2];
  const across = (i: 0 | 1) => {
    const lo = w.min[i] + Math.max(0, sun[i] * through);
    const hi = w.max[i] + Math.min(0, sun[i] * through);
    return lo + random() * (hi - lo);
  };
  const x = across(0);
  const y = across(1);
  const z = w.max[2];
  // Down to the floor of the window's own storey.
  const floor = Math.max(map.bounds.min[1], ...map.rooms.map((r) => r.min[1]).filter((f) => f < w.min[1]));
  const t = random() * ((y - floor) / -sun[1]);
  return [x + sun[0] * t, y + sun[1] * t, z + sun[2] * t];
}

/** A soft round speck, drawn once. */
function speck(scene: Scene): RawTexture {
  const n = 16;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n) - 7.5, Math.floor(i / n) - 7.5) / 7.5;
    px.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r) ** 2)], i * 4);
  }
  return new RawTexture(px, n, n, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
}

export interface Dust {
  setOn(on: boolean): void;
  dispose(): void;
}

export function createDust(scene: Scene, map: MapDef, sun: Vec3): Dust {
  let system: ParticleSystem | null = null;
  const start = () => {
    const s = new ParticleSystem("dust", DUST_SPECKS, scene);
    s.particleTexture = speck(scene);
    s.emitter = Vector3.Zero();
    s.startPositionFunction = (_world, position) => position.set(...pointInSun(map, sun));
    s.startDirectionFunction = (_world, direction) => direction.set(Math.random() - 0.5, Math.random() * 0.4 - 0.25, Math.random() - 0.5);
    s.minEmitPower = 0.01;
    s.maxEmitPower = 0.04;
    s.minLifeTime = 6;
    s.maxLifeTime = 12;
    s.emitRate = DUST_SPECKS / 9;
    s.minSize = 0.01;
    s.maxSize = 0.024;
    s.blendMode = ParticleSystem.BLENDMODE_ADD;
    const clear = new Color4(1, 0.85, 0.6, 0);
    s.addColorGradient(0, clear);
    s.addColorGradient(0.25, new Color4(1, 0.88, 0.66, 0.6));
    s.addColorGradient(0.75, new Color4(1, 0.88, 0.66, 0.6));
    s.addColorGradient(1, clear);
    // Babylon counts time in 60 Hz frames; this keeps the speed in seconds.
    s.updateSpeed = 1 / 60;
    s.preWarmCycles = 600;
    s.preWarmStepOffset = 1;
    s.start();
    return s;
  };
  return {
    setOn(on) {
      // Dust hangs in window light only: a cellar has none.
      if (!map.windows.length || on === !!system) return;
      if (on) system = start();
      else {
        system?.dispose(true);
        system = null;
      }
    },
    dispose() {
      system?.dispose(true);
      system = null;
    },
  };
}
