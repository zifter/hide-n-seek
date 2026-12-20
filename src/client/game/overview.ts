// Lobby and results establishing view (default-grandma-house D5): a dollhouse cutaway of the room's
// level. The camera circles high above one open floor at a time, everything above that floor's
// ceiling is clipped away (ceilings, the floors above, the roof), and tiers with more than one
// storey take turns between their floors. Pure, so it is unit-tested without WebGL.
import { openZones } from "../../shared/level/compile";
import type { LevelDef, TierId } from "../../shared/level/types";
import type { Vec3 } from "../../shared/map";

export interface OverviewShot {
  pos: Vec3;
  target: Vec3;
  /** Keep only geometry below this height (the shown floor's ceiling, minus a little). */
  cutY: number;
  floor: string;
}

/** Seconds per floor when a tier has several storeys, and per full orbit. */
const FLOOR_MS = 14_000;
const ORBIT_MS = 60_000;

/** The storeys a tier shows, ground first (the cellar is under the house and never framed). */
export function overviewFloors(def: LevelDef, tier: TierId): { id: string; y: number; ceiling: number; rect: [number, number, number, number] }[] {
  const zones = openZones(def, tier);
  const out: { id: string; y: number; ceiling: number; rect: [number, number, number, number] }[] = [];
  for (const f of [...def.floors].sort((a, b) => a.y - b.y)) {
    if (f.y < 0) continue;
    const zs = zones.filter((z) => z.floor === f.id);
    if (!zs.length) continue;
    const rect: [number, number, number, number] = [Math.min(...zs.map((z) => z.rect[0])), Math.min(...zs.map((z) => z.rect[1])), Math.max(...zs.map((z) => z.rect[2])), Math.max(...zs.map((z) => z.rect[3]))];
    out.push({ id: f.id, y: f.y, ceiling: f.ceiling, rect });
  }
  return out;
}

/** The establishing shot at `now` (ms) for the level and tier, with the camera's vertical field of view in degrees. */
export function overviewShot(def: LevelDef, tier: TierId, now: number, fovDeg = 70, aspect = 16 / 9): OverviewShot {
  const floors = overviewFloors(def, tier);
  const f = floors.length ? floors[Math.floor(now / FLOOR_MS) % floors.length]! : { id: "ground", y: 0, ceiling: 2.8, rect: [-5, -5, 5, 5] as [number, number, number, number] };
  const cx = (f.rect[0] + f.rect[2]) / 2;
  const cz = (f.rect[1] + f.rect[3]) / 2;
  const radius = Math.hypot(f.rect[2] - f.rect[0], f.rect[3] - f.rect[1]) / 2;
  // Start close and back off until every corner of the floor fits the frame (with a margin), as the
  // camera that renders it would project it.
  const vHalf = ((fovDeg / 2) * Math.PI) / 180;
  const tanV = Math.tan(vHalf);
  const tanH = tanV * aspect;
  const pitch = (50 * Math.PI) / 180;
  const a = (now / ORBIT_MS) * Math.PI * 2;
  const target: Vec3 = [cx, f.y + 0.4, cz];
  const corners: Vec3[] = [
    [f.rect[0], f.y, f.rect[1]],
    [f.rect[2], f.y, f.rect[1]],
    [f.rect[0], f.y, f.rect[3]],
    [f.rect[2], f.y, f.rect[3]],
    [f.rect[0], f.y + f.ceiling, f.rect[1]],
    [f.rect[2], f.y + f.ceiling, f.rect[1]],
    [f.rect[0], f.y + f.ceiling, f.rect[3]],
    [f.rect[2], f.y + f.ceiling, f.rect[3]],
  ];
  const at = (dist: number): Vec3 => [cx + Math.cos(a) * Math.cos(pitch) * dist, f.y + Math.sin(pitch) * dist, cz + Math.sin(a) * Math.cos(pitch) * dist];
  const fits = (pos: Vec3) => {
    const fw = norm(sub(target, pos));
    const right = norm(cross(fw, [0, 1, 0]));
    const up = cross(right, fw);
    return corners.every((c) => {
      const d = sub(c, pos);
      const z = dot(d, fw);
      return z > 0.1 && Math.abs(dot(d, right) / (z * tanH)) <= 0.92 && Math.abs(dot(d, up) / (z * tanV)) <= 0.92;
    });
  };
  let dist = Math.max(4, radius);
  for (let i = 0; i < 60 && !fits(at(dist)); i++) dist *= 1.06;
  const pos = at(dist);
  return { pos, target, cutY: f.y + f.ceiling - 0.05, floor: f.id };
}

const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const norm = (p: Vec3): Vec3 => {
  const l = Math.hypot(p[0], p[1], p[2]) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};
