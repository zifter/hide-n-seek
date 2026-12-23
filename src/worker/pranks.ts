// What the room keeps about the ghosts' pranks of a round (spec ghost-spectators). Who may prank, and who is told, is in the
// engine.
import { PRANK } from "../shared/constants";
import type { MapDef } from "../shared/maps/types";
import { isPranked, prankTargets, type PrankedObject, type PrankTarget } from "../shared/pranks";
import { fallWay } from "../shared/topple";

export interface Pranks {
  objects: PrankedObject[];
  /** When the room's last prank was; null before the first. */
  last: number | null;
  /** When each ghost may prank again, by player. */
  ready: Record<string, number>;
  /** The pranks the cat has been told of (`prankKey`). */
  told: string[];
  /** The ghosts that have disarmed a trap: once each. */
  disarmed?: string[];
}

/** One prank on an object: the same one may be pranked again later. */
export const prankKey = (o: PrankedObject): string => `${o.id}@${o.at}`;

export const newPranks = (): Pranks => ({ objects: [], last: null, ready: {}, told: [] });

/** Forgets what is as it was before, and after a restart what the map no longer has. */
export function settlePranks(p: Pranks, map: MapDef, now: number): void {
  if (!p.objects.length) return;
  p.objects = p.objects.filter((o) => isPranked(o, now) && prankTargets(map).some((t) => t.id === o.id));
  p.told = p.told.filter((k) => p.objects.some((o) => prankKey(o) === k));
}

export const roomRests = (p: Pranks, now: number): boolean => p.last !== null && now < p.last + PRANK.roomMs;

/** One of the targets, by a random number, and what happens to it. */
export function prankOne(p: Pranks, map: MapDef, targets: readonly PrankTarget[], random: number, now: number): PrankedObject {
  const t = targets[random % targets.length]!;
  // The bits above decide whether it falls: half of the time where it can.
  const falls = t.kind === "prop" && fallWay(map, t.id) !== null && Math.floor(random / targets.length) % 2 === 0;
  const how = t.kind === "lamps" ? "dim" : falls ? "fall" : "wobble";
  const o: PrankedObject = { id: t.id, how, at: how === "wobble" ? now + PRANK.wobbleLeadMs : now };
  p.objects = [...p.objects.filter((x) => x.id !== t.id), o];
  p.last = now;
  return o;
}
