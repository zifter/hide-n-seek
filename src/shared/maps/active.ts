// The maps the game runs on: another variant of the house every round (nooks-house-level D5). The client and
// the Worker share this file, so both know the same maps.
import { FLAT } from "./flat";
import { houseById, houseNamed, menuRoom } from "./house";
import { nextHouse } from "./house-variants";
import type { MapDef } from "./types";

/**
 * What the live game plays. To undo the house, change this word to "flat" and deploy: every round is in the old
 * flat again. Rooms that are open meanwhile play on, because both maps stay in the game either way.
 */
const LIVE: "house" | "flat" = "house";

/** One map for every round, for a development server: `DEV_MAP=house:cellar` or `flat` (.dev.vars or the environment). */
declare const __DEV_MAP__: string | undefined;

/** The maps rooms can play and the order they come in (OpenSpec map-per-round). */
export interface Maps {
  /** Null for an id this version of the game does not have. */
  byId(id: string): MapDef | null;
  /** The map of a round (the first is 1), by the players in it (seeker included). `seed` is fixed for a room. */
  next(players: number, round: number, seed: number): string;
}

/** Every round on one map. */
export function only(map: MapDef): Maps {
  return { byId: (id) => (id === map.id ? map : null), next: () => map.id };
}

const byId = (id: string): MapDef | null => (id === FLAT.id ? FLAT : houseById(id));

export function choose(live: "house" | "flat", dev = ""): { maps: Maps; first: MapDef } {
  if (dev.startsWith("house") && dev !== "house:turns") {
    const map = houseNamed(dev);
    return { maps: only(map), first: map };
  }
  if ((dev || live) === "flat") return { maps: { byId, next: () => FLAT.id }, first: FLAT };
  return { maps: { byId, next: (players, round, seed) => nextHouse(players, round - 1, seed) ?? FLAT.id }, first: menuRoom() };
}

const { maps, first } = choose(LIVE, typeof __DEV_MAP__ === "string" ? __DEV_MAP__ : "");

export const MAPS: Maps = maps;
/** What a client draws before it is in a room: only what the menu shows, so that a visit begins with little to load. */
export const MAP: MapDef = first;
