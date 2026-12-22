// Short effects in the world (spec seeker-tagging, catch feedback): the puff where a mouse is caught
// or changes shape (spec hider-disguise).
// A fixed pool of small meshes made once, moved by hand for half a second: no particle system and
// nothing to build while playing.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";

const PUFFS = 9;
const SPARKS = 7;
/** Two mice in one swing are two bursts, and disguises puff meanwhile. */
const BURSTS = 4;
export const POOF_MS = 520;

export interface Effects {
  /** A puff of dust with sparks in a colour (linear): the caught mouse's. */
  poof(at: Vec3, color: Color3): void;
  update(dt: number): void;
  /** Hides everything at once (a new round, leaving). */
  clear(): void;
  dispose(): void;
}

interface Bit {
  mesh: Mesh;
  dir: Vec3;
  size: number;
  spark: boolean;
}

interface Burst {
  bits: Bit[];
  sparks: StandardMaterial;
  at: Vec3;
  t: number;
}

function flat(scene: Scene, name: string, color: Color3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = color;
  return m;
}

export function createEffects(scene: Scene): Effects {
  const dust = flat(scene, "fx-dust", new Color3(0.93, 0.87, 0.74));
  const shape = CreateIcoSphere("fx-bit", { radius: 1, subdivisions: 2 }, scene);
  shape.setEnabled(false);
  const bursts: Burst[] = [];
  for (let b = 0; b < BURSTS; b++) {
    const sparks = flat(scene, `fx-sparks-${b}`, new Color3(1, 1, 1));
    const bits: Bit[] = [];
    for (let i = 0; i < PUFFS + SPARKS; i++) {
      const spark = i >= PUFFS;
      const n = spark ? SPARKS : PUFFS;
      const a = ((i % PUFFS) / n) * Math.PI * 2 + (spark ? 0.4 : 0);
      const mesh = shape.clone(`fx-${b}-${i}`);
      mesh.material = spark ? sparks : dust;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      // Sparks rise into the cat's level view but stay under its eye: a mouse caught close by
      // is below a level view.
      const up = spark ? 1.1 + (i % 3) * 0.4 : 0.4 + (i % 3) * 0.5;
      bits.push({ mesh, dir: [Math.cos(a), up, Math.sin(a)], size: spark ? 0.026 : 0.075 + (i % 3) * 0.02, spark });
    }
    bursts.push({ bits, sparks, at: [0, 0, 0], t: -1 });
  }
  const hide = (b: Burst) => {
    b.t = -1;
    for (const x of b.bits) x.mesh.setEnabled(false);
  };
  return {
    poof(at, color) {
      // The free burst, or the one that has played longest.
      const b = bursts.find((x) => x.t < 0) ?? bursts.reduce((p, c) => (c.t > p.t ? c : p));
      b.at = [at[0], at[1] + 0.16, at[2]];
      b.t = 0;
      // A dark coat still sparks: lifted toward white.
      b.sparks.emissiveColor = Color3.Lerp(color, Color3.White(), 0.35);
      for (const x of b.bits) x.mesh.setEnabled(true);
      this.update(0);
    },
    update(dt) {
      for (const b of bursts) {
        if (b.t < 0) continue;
        b.t += dt;
        const k = (b.t * 1000) / POOF_MS;
        if (k >= 1) {
          hide(b);
          continue;
        }
        // Out fast, then hanging: ease-out for the way, a quick swell and a slow shrink for the size.
        const way = 1 - (1 - k) ** 3;
        for (const x of b.bits) {
          const r = way * (x.spark ? 0.34 : 0.32);
          const fall = x.spark ? 0.3 * k * k : 0;
          x.mesh.position.set(b.at[0] + x.dir[0] * r, Math.max(0.01, b.at[1] + x.dir[1] * r - fall), b.at[2] + x.dir[2] * r);
          x.mesh.scaling.setAll(x.size * Math.min(1, k / 0.15) * (1 - Math.max(0, k - 0.35) / 0.65));
        }
      }
    },
    clear() {
      for (const b of bursts) hide(b);
    },
    dispose() {
      for (const b of bursts) {
        for (const x of b.bits) x.mesh.dispose();
        b.sparks.dispose();
      }
      shape.dispose();
      dust.dispose();
    },
  };
}
