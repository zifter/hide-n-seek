// The maps the game runs on. The live game plays the flat; a development server started with
// `DEV_MAP=house:…` (.dev.vars or the environment) plays the grey-box house (nooks-house-level D5). The
// switch is a build constant shared by the client and the Worker, so both know the same maps, and a
// production build drops the house altogether.
import { FLAT } from "./flat";
import type { MapDef } from "./types";

declare const __DEV_MAP__: string | undefined;

/** The maps rooms can play and the order they come in (OpenSpec map-per-round). */
export interface Maps {
  /** Null for an id this version of the game does not have. */
  byId(id: string): MapDef | null;
  /** The map of a round, by the players in it (seeker included). `seed` is fixed for a room. */
  next(players: number, round: number, seed: number): string;
}

/** Every round on one map. */
export function only(map: MapDef): Maps {
  return { byId: (id) => (id === map.id ? map : null), next: () => map.id };
}

const chosen: MapDef = typeof __DEV_MAP__ === "string" && __DEV_MAP__ ? (await import("./house")).houseNamed(__DEV_MAP__) : FLAT;

export const MAPS: Maps = only(chosen);
/** What a client draws before it is in a room. */
export const MAP: MapDef = chosen;
