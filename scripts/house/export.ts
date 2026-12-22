// The house as JSON for drawings: node scripts/run-ts.mjs scripts/house/export.ts <out.json>
import { writeFileSync } from "node:fs";
import { ALL_WINGS, house, houseWith, HOUSE_CHEESE, HOUSE_HOLES, HOUSE_SETS, HOUSE_SPOTS, HOUSE_WAYPOINTS } from "../../src/shared/maps/house";

const all = houseWith(ALL_WINGS);
const sets = Object.fromEntries((["S", "M", "L"] as const).map((s) => [s, HOUSE_SETS[s].map((w, i) => {
  const m = house(s, i);
  return { wings: w, rooms: m.rooms.map((r) => r.id), spots: m.hidingSpots.length, cheese: m.cheeseSpots.length, boxes: m.boxes.length, placements: m.placements.length };
})]));
writeFileSync(process.argv[2]!, JSON.stringify({ ...all, spots: HOUSE_SPOTS, cheese: HOUSE_CHEESE, holes: HOUSE_HOLES, points: HOUSE_WAYPOINTS, sets }));
