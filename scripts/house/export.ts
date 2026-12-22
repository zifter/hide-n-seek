// The house as JSON for drawings: node scripts/run-ts.mjs scripts/house/export.ts <out.json>
import { writeFileSync } from "node:fs";
import { cheeseRoute, HOUSE_CHEESE, HOUSE_HOLES, HOUSE_SPOTS, HOUSE_WAYPOINTS, houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";

const variants = HOUSE_VARIANTS.map((v) => {
  const m = houseOf(v);
  return { ...v, start: m.catSpawn, spots: m.hidingSpots.length, spawns: m.mouseSpawns.length, cheese: m.cheeseSpots.map((c) => ({ id: c.id, m: Math.round(cheeseRoute(m, c)) })), boxes: m.boxes.length, placements: m.placements.length, area: Math.round(m.rooms.reduce((s, r) => s + (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]), 0)) };
});
// What stands only in some variants: the closed ways.
const all = wholeHouse();
const known = new Set(all.placements.map((p) => p.slot));
const shut = { placements: [] as typeof all.placements, boxes: [] as typeof all.boxes };
for (const m of HOUSE_VARIANTS.map(houseOf)) {
  const fresh = m.placements.filter((p) => !known.has(p.slot));
  shut.placements.push(...fresh);
  shut.boxes.push(...m.boxes.filter((b) => fresh.some((p) => p.slot === b.slot)));
  for (const p of fresh) known.add(p.slot);
}
writeFileSync(process.argv[2]!, JSON.stringify({ ...all, shut, spots: HOUSE_SPOTS, cheese: HOUSE_CHEESE, holes: HOUSE_HOLES, points: HOUSE_WAYPOINTS, variants }));
