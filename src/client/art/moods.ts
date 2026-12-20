// Lighting moods and per-zone surfaces (add-halt-art; rich-house-art D5). Pure data and math: the
// dresser reads it, tests check it. A level with a night mood (the halt's `moonlight` platform) is
// lit as night: dark-blue sky and fog, cool moonlight, dim ambient, warm lamp pools per zone mood.

export type WallKind = "house" | "brick" | "plaster" | "painted-brick" | "tiles" | "night-backdrop";
export type FloorKind = "wood" | "flags" | "quarry";
export type CeilingKind = "plaster" | "canopy";

export interface Lighting {
  night: boolean;
  background: number;
  fog: { color: number; near: number; far: number };
  hemi: { sky: number; ground: number; intensity: number };
  key: { color: number; intensity: number };
  fill: { color: number; intensity: number };
}

const DAY: Lighting = {
  night: false,
  background: 0x2a2420,
  fog: { color: 0xe9dcc4, near: 14, far: 34 },
  hemi: { sky: 0xfff1dc, ground: 0x9a7b5c, intensity: 1.5 },
  key: { color: 0xffd59a, intensity: 2.4 },
  fill: { color: 0xbcd0ff, intensity: 0.35 },
};

const NIGHT: Lighting = {
  night: true,
  background: 0x0e1526,
  fog: { color: 0x1b2440, near: 12, far: 34 },
  // A dim cool ambient with a warm bounce from the floors, so the lamp-lit rooms stay readable.
  hemi: { sky: 0x9aaedb, ground: 0x8a6a50, intensity: 1.55 },
  key: { color: 0xa9bde8, intensity: 0.85 },
  fill: { color: 0xffc890, intensity: 0.55 },
};

/** Moods that make a level a night level. */
export const NIGHT_MOODS = new Set(["moonlight"]);

export function lightingFor(moods: string[]): Lighting {
  return moods.some((m) => NIGHT_MOODS.has(m)) ? NIGHT : DAY;
}

/** Lamp pool colour (rgb 0-255) and strength per zone mood. */
export function lampFor(mood: string | undefined): { rgb: [number, number, number]; alpha: number; point: number } {
  switch (mood) {
    case "moonlight":
      return { rgb: [255, 206, 130], alpha: 0.6, point: 0xffcf86 };
    case "desk-lamp":
      return { rgb: [255, 214, 150], alpha: 0.7, point: 0xffd8a0 };
    case "stove-glow":
      return { rgb: [255, 170, 100], alpha: 0.75, point: 0xffb070 };
    case "warm-lamps":
      return { rgb: [255, 196, 120], alpha: 0.75, point: 0xffc888 };
    case "work-light":
      return { rgb: [225, 235, 255], alpha: 0.6, point: 0xe8f0ff };
    case "warm-steam":
      return { rgb: [255, 200, 140], alpha: 0.7, point: 0xffcf98 };
    default:
      return { rgb: [255, 214, 150], alpha: 0.55, point: 0xffd8a0 };
  }
}

/** Wall, floor and ceiling of a zone by its mood (house moods keep the house look). */
export function surfacesFor(mood: string | undefined, wallId = ""): { wall: WallKind; floor: FloorKind; ceiling: CeilingKind } {
  switch (mood) {
    case "moonlight":
      // The platform: brick on the building side, the night backdrop (track, fence, sky) on the
      // track side (its north wall), a plank canopy overhead, stone flags underfoot.
      return { wall: wallId.endsWith("wall-n") ? "night-backdrop" : "brick", floor: "flags", ceiling: "canopy" };
    case "desk-lamp":
    case "stove-glow":
    case "warm-lamps":
      return { wall: "plaster", floor: "wood", ceiling: "plaster" };
    case "work-light":
      return { wall: "painted-brick", floor: "quarry", ceiling: "plaster" };
    case "warm-steam":
      return { wall: "tiles", floor: "quarry", ceiling: "plaster" };
    default:
      return { wall: "house", floor: "wood", ceiling: "plaster" };
  }
}

/**
 * The texture offset of a belt surface at time `t` (s): features move at the surface velocity
 * `vx` (m/s) for a texture tile `tile` metres long along +x (offset in [0, 1)).
 */
export function beltOffset(vx: number, t: number, tile: number): number {
  const o = (-vx * t) / tile;
  return ((o % 1) + 1) % 1;
}

/**
 * Point-light candidates (High): the first lamp of each zone, so no room gets two (the halt brief:
 * one point light per room at most).
 */
export function pointLightCandidates<T extends { id: string; zone: string }>(lamps: T[]): T[] {
  const seen = new Set<string>();
  return lamps.filter((l) => !seen.has(l.zone) && seen.add(l.zone));
}

/** The `n` candidates nearest the camera (squared distance, stable for ties). */
export function nearestLights<T extends { pos: [number, number, number] }>(cands: T[], cam: [number, number, number], n: number): T[] {
  const d = (p: [number, number, number]) => (p[0] - cam[0]) ** 2 + (p[1] - cam[1]) ** 2 + (p[2] - cam[2]) ** 2;
  return cands
    .map((c, i) => ({ c, i, d: d(c.pos) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, Math.max(0, n))
    .map((x) => x.c);
}
