// Where mice pass most (spec bot-players): a cat with a trap puts it down there. It is worked out from the map alone, once,
// as a person learns it from playing: the ways between the mouse holes and every hiding spot and cheese spot.
import type { MapDef } from "../../shared/maps/types";
import { routesFrom, routeTo } from "../../shared/nav";

/** A place counts as busy from this part of the ways on. */
const SHARE = 0.15;

const known = new WeakMap<MapDef, ReadonlySet<string>>();

/** Null while the tick's allowance (`work`) has no searches left for it. */
export function busyPlaces(map: MapDef, work?: { search(n?: number): boolean }): ReadonlySet<string> | null {
  let busy = known.get(map);
  if (busy) return busy;
  if (work && !work.search(map.mouseHoles.length)) return null;
  const ends = [...map.hidingSpots, ...map.cheeseSpots].map((s) => s.near);
  const count = new Map<string, number>();
  let ways = 0;
  for (const hole of map.mouseHoles) {
    const routes = routesFrom(map, "mouse", hole.near);
    for (const end of ends) {
      const ids = routeTo(routes, end);
      if (!ids) continue;
      ways++;
      for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
    }
  }
  known.set(map, (busy = new Set([...count].filter(([, n]) => n >= ways * SHARE).map(([id]) => id))));
  return busy;
}
