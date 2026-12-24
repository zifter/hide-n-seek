// Short effects in the world (spec seeker-tagging, catch feedback): the puff where a mouse is caught
// or changes shape (spec hider-disguise).
// A fixed pool of small meshes made once, moved by hand for half a second: no particle system and
// nothing to build while playing.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";

const PUFFS = 9;
const SPARKS = 7;
/** Two mice in one swing are two bursts, and disguises puff meanwhile. */
const BURSTS = 4;
export const POOF_MS = 520;

export interface Effects {
  /**
   * A puff of dust with sparks in a colour (linear): the caught mouse's. It opens around the place
   * and leaves the middle to see, or covers it (`cover`: a change of shape happens under it).
   */
  poof(at: Vec3, color: Color3, cover?: boolean): void;
  /** A ring of dust on the floor, without sparks: a net came down here and got nothing. */
  dust(at: Vec3): void;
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
  cover: boolean;
  /** Only dust. */
  plain: boolean;
}

function flat(scene: Scene, name: string, color: Color3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = color;
  return m;
}

export function createEffects(scene: Scene): Effects {
  const dust = flat(scene, "fx-dust", new Color3(0.93, 0.87, 0.74));
  const shape = CreateIcoSphere("fx-bit", { radius: 1, subdivisions: 3, flat: false }, scene);
  // Lighter on top than below, so a puff is a ball of dust and not a flat spot.
  const normals = shape.getVerticesData(VertexBuffer.NormalKind)!;
  const shade = new Float32Array((normals.length / 3) * 4);
  for (let i = 0; i < normals.length / 3; i++) {
    const k = 0.8 + 0.2 * normals[i * 3 + 1]!;
    shade.set([k, k * (0.97 + 0.03 * k), k * (0.92 + 0.08 * k), 1], i * 4);
  }
  shape.setVerticesData(VertexBuffer.ColorKind, shade);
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
    bursts.push({ bits, sparks, at: [0, 0, 0], t: -1, cover: false, plain: false });
  }
  const hide = (b: Burst) => {
    b.t = -1;
    for (const x of b.bits) x.mesh.setEnabled(false);
  };
  const start = (at: Vec3, cover: boolean, plain: boolean): Burst => {
    // The free burst, or the one that has played longest.
    const b = bursts.find((x) => x.t < 0) ?? bursts.reduce((p, c) => (c.t > p.t ? c : p));
    Object.assign(b, { at: [at[0], at[1] + (plain ? 0.08 : 0.16), at[2]], t: 0, cover, plain });
    for (const x of b.bits) x.mesh.setEnabled(!plain || !x.spark);
    return b;
  };
  return {
    poof(at, color, cover = false) {
      const b = start(at, cover, false);
      // A dark coat still sparks: lifted toward white.
      b.sparks.emissiveColor = Color3.Lerp(color, Color3.White(), 0.35);
      this.update(0);
    },
    dust(at) {
      start(at, false, true);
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
          const ring = !b.cover && !x.spark;
          // Around the mouse: from its sides outward along the floor.
          const side = ring ? 0.17 + way * 0.2 : r;
          const up = ring ? x.dir[1] * r * 0.45 - 0.08 : x.dir[1] * r - fall;
          x.mesh.position.set(b.at[0] + x.dir[0] * side, Math.max(0.01, b.at[1] + up), b.at[2] + x.dir[2] * side);
          const fade = 1 - Math.max(0, k - 0.35) / 0.65;
          x.mesh.scaling.setAll(x.size * (b.plain ? 0.32 : ring ? 0.62 : 1) * Math.min(1, k / 0.15) * (x.spark ? fade : 0.7 + 0.3 * fade));
          x.mesh.visibility = x.spark ? 1 : fade * 0.92;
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
