// The maps the game runs on. The live game plays the flat; a development server started with
// `DEV_MAP=house:…` (.dev.vars or the environment) plays the house (nooks-house-level D5): one variant, or
// with `house:turns` another variant every round, also those without art. The switch is a build constant shared by the client and the Worker, so both know the same maps, and a
// production build drops the house altogether.
import { FLAT } from "./flat";
import type { MapDef } from "./types";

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

async function choose(): Promise<{ maps: Maps; first: MapDef }> {
  if (typeof __DEV_MAP__ !== "string" || !__DEV_MAP__) return { maps: only(FLAT), first: FLAT };
  const { ALL_ROOMS, houseById, houseNamed } = await import("./house");
  if (__DEV_MAP__ !== "house:turns") {
    const map = houseNamed(__DEV_MAP__);
    return { maps: only(map), first: map };
  }
  const { nextHouse } = await import("./house-variants");
  const maps: Maps = {
    byId: (id) => {
      if (id === FLAT.id) return FLAT;
      try {
        return houseById(id);
      } catch {
        return null;
      }
    },
    next: (players, round, seed) => nextHouse(players, round - 1, seed, ALL_ROOMS) ?? FLAT.id,
  };
  return { maps, first: FLAT };
}

const { maps, first } = await choose();

export const MAPS: Maps = maps;
/** What a client draws before it is in a room. */
export const MAP: MapDef = first;
