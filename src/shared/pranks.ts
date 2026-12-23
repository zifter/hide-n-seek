// The ghosts' pranks (spec ghost-spectators), shared by the room server, the client and the bots. Pure functions over what was
// pranked and when; the room server decides. How long everything lasts follows from its start, so nothing else is sent.
import { DISGUISE, PRANK } from "./constants";
import { propSources } from "./disguise";
import type { Vec3 } from "./geom";
import type { Trap } from "./items";
import { LAMPS, placeLamp } from "./lamps";
import type { DarkRoom } from "./lights";
import type { MapDef, RoomId } from "./maps/types";

/** wobble, fall: a small object; dim: the lamps of a room. */
export type PrankKind = "wobble" | "fall" | "dim";

/** What everyone who may see it is told. Never who did it. */
export interface PrankedObject {
  /** The object's placement, or the lamps of a room (`lampsId`). */
  id: string;
  how: PrankKind;
  /** Since when, server ms. */
  at: number;
}

/** Something a ghost can prank. */
export interface PrankTarget {
  id: string;
  kind: "prop" | "lamps" | "trap";
  /** Where it is; for the lamps of a room each of them. */
  at: readonly Vec3[];
  /** The room of the lamps. */
  room?: RoomId;
}

/** Why a prank was refused: the ghost's own time, the room's, or nothing in reach. */
export type PrankError = "cooldown" | "room" | "nothing";

const LASTS: Readonly<Record<PrankKind, number>> = { wobble: DISGUISE.wobbleMs, fall: PRANK.lieMs + PRANK.riseMs, dim: PRANK.dimMs };

export const lampsId = (room: RoomId): string => `lamps:${room}`;

/** Whether it still moves, lies or is dim, or is about to wobble. */
export const isPranked = (o: PrankedObject, now: number): boolean => now < o.at + LASTS[o.how];

const cache = new WeakMap<MapDef, readonly PrankTarget[]>();

/**
 * Every target of a map: the objects a mouse can copy, and the lamps of each room. They come from the map alone, so a mouse in
 * disguise is not among them, and nothing is ever skipped because of one.
 */
export function prankTargets(map: MapDef): readonly PrankTarget[] {
  let out = cache.get(map);
  if (out) return out;
  out = [
    ...[...propSources(map).values()].map((s): PrankTarget => ({ id: s.placement.slot, kind: "prop", at: [s.placement.pos] })),
    // A map without cords has no evening.
    ...(map.cords.length ? map.rooms : []).map((r): PrankTarget => ({ id: lampsId(r.id), kind: "lamps", at: LAMPS[r.id].map((l) => placeLamp(r, l)), room: r.id })),
  ];
  cache.set(map, out);
  return out;
}

/** How far it is from `from` to the target, m. */
export const wayTo = (t: PrankTarget, from: Vec3): number => Math.min(...t.at.map((p) => Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2])));

/**
 * What can be pranked now. `dark` are the rooms without light, or null by day, when no lamp is lit. Something that still moves
 * or lies is left out.
 */
export function freeTargets(map: MapDef, dark: readonly Pick<DarkRoom, "room">[] | null, pranked: readonly PrankedObject[], now: number): PrankTarget[] {
  const busy = new Set(pranked.filter((o) => isPranked(o, now)).map((o) => o.id));
  return prankTargets(map).filter((t) => !busy.has(t.id) && (t.kind !== "lamps" || (!!dark && !dark.some((d) => d.room === t.room))));
}

/** Armed mousetraps as targets (spec room-economy): only for a ghost that has not disarmed one in this round. */
export const trapTargets = (traps: readonly Trap[]): PrankTarget[] => traps.map((t) => ({ id: t.id, kind: "trap", at: [t.pos] }));

/** Those of them in reach of a ghost at `from`. */
export const inReach = (targets: readonly PrankTarget[], from: Vec3): PrankTarget[] => targets.filter((t) => wayTo(t, from) <= PRANK.range);
