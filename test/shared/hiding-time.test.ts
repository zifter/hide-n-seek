// The time to hide (spec round-lifecycle) is enough in every house: from each start a mouse has several hiding spots on its way.
import { describe, expect, it } from "vitest";
import { MOVE, ROUND } from "../../src/shared/constants";
import { mapWithCage } from "../../src/shared/cage";
import { FLAT } from "../../src/shared/maps/flat";
import { houseById } from "../../src/shared/maps/house";
import { houseId, HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { reachableWaypoint, routesFrom } from "../../src/shared/nav";

const MAPS = [FLAT, ...HOUSE_VARIANTS.map((v) => mapWithCage(houseById(houseId(v))!, true))];
/** Most of the way is bends and jumps, and a mouse looks around first. */
const SPARE_MS = 5000;

describe.each(MAPS.map((m) => [m.id, m] as const))("hiding on %s", (_, map) => {
  it("from every start at least ten spots, or nearly all, are in reach with time to spare", () => {
    const at = new Map(map.waypoints.map((w) => [w.id, w.pos]));
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));
    const enough = Math.min(10, map.hidingSpots.length - 2);
    for (const s of map.mouseSpawns) {
      const from = reachableWaypoint(map, s.pos, "mouse")!;
      const { dist } = routesFrom(map, "mouse", from.id);
      const ways = map.hidingSpots.map((h) => ((apart(s.pos, from.pos) + (dist.get(h.near) ?? Infinity) + apart(at.get(h.near)!, h.pos)) / MOVE.mouseSpeed) * 1000);
      expect(ways.filter((ms) => ms <= ROUND.hidingMs - SPARE_MS).length).toBeGreaterThanOrEqual(enough);
    }
  });
});
