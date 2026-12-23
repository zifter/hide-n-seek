// What ghosts have pranked, on screen (spec ghost-spectators): objects that wobble, fall, lie and stand up again, and lamps that
// go down once. Everything follows from when it began, so whoever joins late sees the same.
import { DISGUISE, PRANK } from "../../shared/constants";
import { leanAt, UPRIGHT } from "../../shared/disguise";
import type { MapDef, RoomId } from "../../shared/maps/types";
import { isPranked, prankTargets, type PrankedObject } from "../../shared/pranks";
import { fallWay, restAngle, toppled, type Toppled } from "../../shared/topple";
import type { MapView } from "./map-view";

/** How long the fall itself takes, ms, and the small hop after it. */
const FALL = { ms: 400, hopMs: 220, hop: 0.12 } as const;
/** How much of their light the lamps keep; with reduced motion they lose less. */
const DIM = { to: 0.45, calm: 0.75 } as const;

const smooth = (k: number) => k * k * (3 - 2 * k);

/** The angle of an object `t` ms after it began to fall, where `rest` is lying; with reduced motion only what it ends in. */
export function angleAt(t: number, rest: number, calm = false): number {
  if (t < 0) return 0;
  const up = (t - PRANK.lieMs) / PRANK.riseMs;
  if (up >= 1) return 0;
  if (up >= 0) return calm ? 0 : rest * (1 - smooth(up));
  if (calm || t >= FALL.ms + FALL.hopMs) return rest;
  // Slowly over its edge, then faster and faster.
  if (t < FALL.ms) return rest * (t / FALL.ms) ** 2.2;
  return rest * (1 - FALL.hop * Math.sin(((t - FALL.ms) / FALL.hopMs) * Math.PI));
}

/** An object `t` ms after its wobble began at `at`: just like a mouse in disguise, or the cat could tell them apart. */
export function wobbled(at: number, t: number): Toppled {
  const k = t / DISGUISE.wobbleMs;
  return { pos: [0, 0, 0], ...(k >= 0 && k <= 1 ? leanAt(Math.floor(at / DISGUISE.wobbleSlotMs), k) : UPRIGHT) };
}

/** How bright a lamp is `t` ms after it began to go down: once, softly, and back. */
export function dimAt(t: number, calm = false): number {
  if (t <= 0 || t >= PRANK.dimMs) return 1;
  return 1 - (1 - (calm ? DIM.calm : DIM.to)) * Math.sin((t / PRANK.dimMs) * Math.PI) ** 2;
}

export interface PrankView {
  /** What the room server said last; it replaces what was known. */
  set(objects: readonly PrankedObject[]): void;
  /** Once per frame, by server time. */
  frame(now: number, calm: boolean): void;
  /** Everything as it was. */
  clear(): void;
}

/** `pose` moves an object of the map on screen (null: as it stood); `dim` gets the rooms whose lamps are down. */
export function createPrankView(map: () => MapDef, pose: MapView["pose"], dim: (rooms: ReadonlyMap<RoomId, number>) => void): PrankView {
  let objects: readonly PrankedObject[] = [];
  /** Which objects are not as they stood, and what was set last. */
  const moved = new Map<string, number>();
  let dimmed = false;
  const put = (slot: string, t: Toppled | null) => {
    if (t) moved.set(slot, t.angle);
    else moved.delete(slot);
    pose(slot, t);
  };
  return {
    set: (next) => void (objects = next),
    frame(now, calm) {
      if (!objects.length && !moved.size && !dimmed) return;
      objects = objects.filter((o) => isPranked(o, now));
      const m = map();
      const lamps = new Map<RoomId, number>();
      const poses = new Map<string, Toppled>();
      for (const o of objects) {
        const target = prankTargets(m).find((t) => t.id === o.id);
        if (!target) continue;
        if (o.how === "dim") {
          if (target.room) lamps.set(target.room, dimAt(now - o.at, calm));
          continue;
        }
        const way = fallWay(m, o.id);
        poses.set(o.id, o.how === "fall" && way !== null ? toppled(m, o.id, way, angleAt(now - o.at, restAngle(m, o.id, way), calm)) : wobbled(o.at, now - o.at));
      }
      for (const slot of [...moved.keys()]) if (!poses.has(slot)) put(slot, null);
      // One that lies still is not placed again every frame.
      for (const [slot, pose] of poses) if (moved.get(slot) !== pose.angle) put(slot, pose);
      if (lamps.size || dimmed) dim(lamps);
      dimmed = lamps.size > 0;
    },
    clear() {
      objects = [];
      for (const slot of [...moved.keys()]) put(slot, null);
      if (dimmed) dim(new Map());
      dimmed = false;
    },
  };
}
