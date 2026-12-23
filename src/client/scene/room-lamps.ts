// Which lamps are on now (OpenSpec lights-out). The shader reads it from one small picture, so switching a room off
// changes no material and costs nothing per draw: for each room its level and colours, then the player's sight and the lantern, and by day too the wave of the cat's echo.
import { Constants } from "@babylonjs/core/Engines/constants";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import type { Scene } from "@babylonjs/core/scene";
import { ECHO } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { MapDef, RoomId } from "../../shared/maps/types";
import type { WaveLight } from "./echo";
import { EVENING_SOFT } from "./lamps";

/** What the picture shows of the lights. */
export interface Darkness {
  rooms: ReadonlySet<RoomId>;
  /** Whose eyes these are; null for a ghost or a watcher, who sees all of a dark room. */
  viewer: { role: "cat" | "mouse"; pos: Vec3; sight: number } | null;
  /** The lantern of the cat: where it hangs and how far it shines. It is lit in a dark room and close to one. */
  lantern: { pos: Vec3; reach: number } | null;
}

export const ALL_LIT: Darkness = { rooms: new Set(), viewer: null, lantern: null };

/** A lamp goes out and on in this time, s: soft enough not to flash. */
export const FADE_S = 0.4;
export const WIDTH = 16;
const ROWS = 3;

const DUSK = [0.17, 0.24, 0.46] as const;
const FIRE = [0.62, 0.2, 0.04] as const;

/** The room of a place: of two that overlap the later one, as in the light grid. */
export function roomIndex(rooms: MapDef["rooms"], p: Vec3): number {
  let best = 0;
  let near = Infinity;
  rooms.forEach((r, i) => {
    const far = apart(r, p);
    if (far <= near) [best, near] = [i, far];
  });
  return best;
}

/** How far a place is from a room, m. */
const apart = ({ min, max }: MapDef["rooms"][number], p: Vec3): number => Math.hypot(...p.map((v, k) => Math.max(min[k]! - v, 0, v - max[k]!)));

/** Whether the lantern shines into a room: not one a storey up or down. */
const isNear = (r: MapDef["rooms"][number], { pos, reach }: { pos: Vec3; reach: number }): boolean => pos[1] > r.min[1] - 0.3 && pos[1] < r.max[1] + 0.3 && apart(r, pos) < reach;

export interface RoomLamps {
  readonly texture: RawTexture;
  /** How lit the lantern is, 0 to 1. */
  readonly lantern: number;
  setMap(map: MapDef): void;
  /** Once per frame. `down`: how bright the lamps of a room are that a ghost has pranked, 0 to 1. */
  update(dark: Darkness, dt: number, down?: ReadonlyMap<RoomId, number>): void;
  /** The wave of the cat's echo, by day too; null for none. */
  setWave(wave: WaveLight | null): void;
  /** The grid of the map has come: it wants the light of the next rooms. */
  refresh(): void;
  dispose(): void;
}

/** `send` puts the light that goes from room to room into the grid (ambient-shade.ts); called only when it changes. */
export function createRoomLamps(scene: Scene, first: MapDef, send: (colors: readonly (readonly number[])[], lantern: readonly number[]) => void): RoomLamps {
  const data = new Float32Array(WIDTH * ROWS * 4);
  const texture = new RawTexture(data, WIDTH, ROWS, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  let rooms = first.rooms;
  let levels: number[] = [];
  /** What pranks leave of the light of each room. */
  let downs: number[] = [];
  let lantern = 0;
  /** The room the lantern is in, the one it came from, and how far it is from that to this, 0 to 1. */
  let [at, from, moved] = [-1, -1, 1];
  let fresh = true;
  /** What the grid has now. */
  let sent = "";
  const setMap = (map: MapDef) => {
    rooms = map.rooms;
    levels = rooms.map(() => 1);
    downs = rooms.map(() => 1);
    lantern = 0;
    [at, from, moved] = [-1, -1, 1];
    fresh = true;
    sent = "";
    rooms.forEach((r, i) => {
      data.set([1, ...EVENING_SOFT[r.id]], i * 4);
      data.set([...(r.id === "boiler" ? FIRE : DUSK), 0], (WIDTH + i) * 4);
    });
  };
  setMap(first);
  const step = (from: number, to: number, dt: number) => (from < to ? Math.min(to, from + dt / FADE_S) : Math.max(to, from - dt / FADE_S));
  const smooth = (k: number) => k * k * (3 - 2 * k);
  return {
    texture,
    get lantern() {
      return lantern;
    },
    setMap,
    refresh: () => void (sent = ""),
    update(dark, dt, down) {
      let changed = fresh || !sent;
      rooms.forEach((r, i) => {
        const to = dark.rooms.has(r.id) ? 0 : 1;
        const pranked = down?.get(r.id) ?? 1;
        if (levels[i] === to && downs[i] === pranked && !fresh) return;
        levels[i] = step(levels[i]!, to, dt);
        downs[i] = pranked;
        data[i * 4] = smooth(levels[i]!) * pranked;
        changed = true;
      });
      const now = dark.lantern ? roomIndex(rooms, dark.lantern.pos) : at;
      if (now !== at) {
        // Back through the same door: from where it is.
        [at, from, moved] = at < 0 ? [now, now, 1] : [now, at, now === from ? 1 - moved : 0];
      }
      moved = step(moved, 1, dt);
      const lit = dark.lantern && rooms.some((r) => dark.rooms.has(r.id) && isNear(r, dark.lantern!)) ? 1 : 0;
      const was = lantern;
      lantern = step(lantern, lit, dt);
      // Nothing dark anywhere: nobody needs to know where the player stands.
      if (!changed && lantern === was && lantern === 0 && levels.every((l) => l === 1)) return;
      fresh = false;
      const v = dark.viewer;
      const cat = v?.role === "cat";
      const row = WIDTH * 2 * 4;
      data.set(v ? [...v.pos, v.sight] : [0, 0, 0, 1000], row);
      // Light close by and far away for these eyes, how grey it is, and whether mice and their objects fade.
      data.set(!v ? [0.3, 0.3, 0.45, 0] : cat ? [0.24, 0.085, 0.7, 1] : [0.3, 0.1, 0.8, 0], row + 4);
      if (dark.lantern) data.set(dark.lantern.pos, row + 8);
      data[row + 11] = smooth(lantern);
      data.set([Math.max(0, at), dark.lantern?.reach ?? 1, Math.max(0, from), moved], row + 12);
      texture.update(data);
      // In a few steps while a lamp goes out: the grid is large.
      const on = levels.map((l, i) => Math.round(smooth(l) * downs[i]! * 8) / 8);
      const into = Math.round(moved * 8) / 8;
      const key = [...on, at, from, into].join();
      if (key === sent) return;
      sent = key;
      send(rooms.map((r, i) => EVENING_SOFT[r.id].map((c) => c * on[i]!)), rooms.map((_, i) => (i === at ? into : 0) + (i === from ? 1 - into : 0)));
    },
    setWave(wave) {
      const row = (WIDTH * 2 + 4) * 4;
      if (wave) data.set([...wave.pos, wave.front, ECHO.radius, wave.strength, wave.calm ? 1 : 0, 0], row);
      else data.fill(0, row, row + 8);
      texture.update(data);
    },
    dispose: () => texture.dispose(),
  };
}
