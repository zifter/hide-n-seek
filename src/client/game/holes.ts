// Where a mouse with cheese can bring it (spec cheese-heist): every mouse hole of the round, how far it is on foot, and which
// one is nearest. On foot, because the hole right below may be a long way down the stairs.
import { CHEESE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { holeFront } from "../scene/holes";
import { clearWalk, reachableWaypoint, routesFrom, routeTo } from "../../shared/nav";

export interface HoleAhead {
  id: string;
  /** Where its light stands. */
  pos: Vec3;
  /** The way there with a piece, m. */
  way: number;
  nearest: boolean;
}

/** The ways are looked up this often, ms. */
const LOOK_MS = 250;
/** Another hole becomes the nearest one only when it is nearer by this much, m: halfway between two nothing flickers. */
const SWITCH_BY = 1;

const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How far a carrier at `from` has to walk to each hole, m; as the crow flies where no way is known. */
export function waysToHoles(map: MapDef, from: Vec3): number[] {
  const at = new Map(map.waypoints.map((w) => [w.id, w.pos]));
  const straight = (to: Vec3) => Math.abs(to[1] - from[1]) < CHEESE.holeZone && clearWalk(map, "carrier", from, to);
  const start = reachableWaypoint(map, from, "carrier");
  const routes = start && routesFrom(map, "carrier", start.id);
  return map.mouseHoles.map((h) => {
    if (straight(h.pos)) return apart(from, h.pos);
    const ids = routes && routeTo(routes, h.near);
    if (!ids) return apart(from, h.pos);
    // Not back to the waypoint behind me: from the farthest of the next ones I can walk straight to.
    const legs = [...ids.map((id) => at.get(id)!), h.pos];
    const first = Math.max(0, legs.slice(0, 4).map(straight).lastIndexOf(true));
    return legs.slice(first + 1).reduce((sum, p, i) => sum + apart(p, legs[first + i]!), apart(from, legs[first]!));
  });
}

export class HolesAhead {
  private seen: { at: number; map: MapDef; holes: HoleAhead[] } | null = null;

  /** The holes for a carrier at `from`. */
  look(map: MapDef, from: Vec3, now: number): readonly HoleAhead[] {
    const { seen } = this;
    if (seen?.map === map && now - seen.at < LOOK_MS) return seen.holes;
    const ways = waysToHoles(map, from);
    const was = seen?.map === map ? seen.holes.findIndex((h) => h.nearest) : -1;
    const best = ways.indexOf(Math.min(...ways));
    const near = was >= 0 && ways[was]! - ways[best]! < SWITCH_BY ? was : best;
    const holes = map.mouseHoles.map((h, i) => ({ id: h.id, pos: holeFront(map, h), way: ways[i]!, nearest: i === near }));
    this.seen = { at: now, map, holes };
    return holes;
  }

  reset(): void {
    this.seen = null;
  }
}
