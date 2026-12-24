// The light at the mouse holes for whoever carries cheese (spec cheese-heist): a glowing arch that shows through walls, but
// never over the mouse itself. All of them are one draw, and only this player's page draws them.
import { Constants } from "@babylonjs/core/Engines/constants";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { fades, overAll, setStrength, sparesMine } from "./shown-mouse";

/** One hole to light up. */
export interface HoleLight {
  id: string;
  pos: Vec3;
  /** The one that stands out. */
  nearest: boolean;
}

/** Where the light of a hole stands: at its little house front, on the wall beside it, or in the hole itself. */
export const holeFront = (map: MapDef, h: { id: string; pos: Vec3 }): Vec3 => map.placements.find((p) => p.slot === `home-${h.id}`)?.pos ?? h.pos;

export interface HolesView {
  /** Lights these and no others. `now` in ms drives the pulse; `calm`: none. */
  update(holes: readonly HoleLight[], eye: Vec3, now: number, calm: boolean): void;
  dispose(): void;
}

/** The picture is this wide and high, m, and the arch in it this much of that. */
const SIZE = 1.1;
const ARCH = { width: 0.42, height: 0.56, foot: 0.16 } as const;
/** From here on it gets no smaller on the screen, m. */
const FULL_TO = 7;
/** How clear the nearest one is, and the others. */
const STRENGTH = { nearest: 1, other: 0.5 } as const;
const PULSE = { ms: 1400, by: 0.06 } as const;
const PX = 128;

/** How many times as large as nearby a hole is drawn from `far` m away. */
export const holeScale = (far: number): number => Math.max(1, far / FULL_TO);
/** The top of the arch over the floor from there, m: the mark stands on it. */
export const holeTop = (far: number): number => (ARCH.foot + ARCH.height) * SIZE * holeScale(far);

/** How far a point of the picture (0..1, up from the foot) is outside the arch; negative inside. */
export function outsideArch(x: number, y: number): number {
  const r = ARCH.width / 2;
  const [dx, up] = [Math.abs(x - 0.5), y - ARCH.foot];
  const shoulder = ARCH.height - r;
  if (up > shoulder) return Math.hypot(dx, up - shoulder) - r;
  const [ox, oy] = [dx - r, -up];
  return ox > 0 && oy > 0 ? Math.hypot(ox, oy) : Math.max(ox, oy);
}

/** A golden arch with a dark edge, for light walls, in a soft glow, for dark ones. */
function archTexture(scene: Scene): RawTexture {
  const data = new Uint8Array(PX * PX * 4);
  const gold = [255, 190, 64] as const;
  const ink = [30, 20, 10] as const;
  for (let j = 0; j < PX; j++)
    for (let i = 0; i < PX; i++) {
      const [x, y] = [(i + 0.5) / PX, (j + 0.5) / PX];
      const d = outsideArch(x, y);
      const edge = Math.min(x, 1 - x, y, 1 - y);
      const halo = 0.5 * Math.max(0, 1 - Math.max(0, d) / 0.16) ** 2 * Math.min(1, edge / 0.08);
      const [color, alpha] = d < -0.055 ? [gold, 0.3] : d < 0 ? [gold, 1] : d < 0.028 ? [ink, 0.85] : [gold, halo];
      data.set([...color, Math.round(255 * alpha)], (j * PX + i) * 4);
    }
  const t = new RawTexture(data, PX, PX, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  t.hasAlpha = true;
  return t;
}

export function createHolesView(scene: Scene): HolesView {
  const lit = new Map<string, InstancedMesh>();
  let arch: Mesh | null = null;
  const source = (): Mesh => {
    if (arch) return arch;
    arch = CreatePlane("hole-light", { size: SIZE }, scene);
    // It grows from its foot.
    arch.position.y = SIZE * (0.5 - ARCH.foot);
    arch.bakeCurrentTransformIntoVertices();
    const m = overAll(scene, "hole-light", Color3.Black());
    m.emissiveTexture = m.opacityTexture = archTexture(scene);
    m.backFaceCulling = false;
    sparesMine(m);
    arch.material = m;
    arch.isPickable = false;
    arch.setEnabled(false);
    fades(arch);
    return arch;
  };
  return {
    update(holes, eye, now, calm) {
      for (const [id, mesh] of lit)
        if (!holes.some((h) => h.id === id)) {
          mesh.dispose();
          lit.delete(id);
        }
      for (const h of holes) {
        let mesh = lit.get(h.id);
        if (!mesh) {
          lit.set(h.id, (mesh = source().createInstance(`hole-${h.id}`)));
          mesh.isPickable = false;
          mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
        }
        mesh.position.set(...h.pos);
        const pulse = h.nearest && !calm ? 1 + PULSE.by * Math.sin((now / PULSE.ms) * 2 * Math.PI) : 1;
        mesh.scaling.setAll(holeScale(Math.hypot(...h.pos.map((v, i) => v - eye[i]!))) * pulse);
        setStrength(mesh, h.nearest ? STRENGTH.nearest : STRENGTH.other);
      }
    },
    dispose() {
      for (const m of lit.values()) m.dispose();
      lit.clear();
      arch?.dispose(false, true);
    },
  };
}
