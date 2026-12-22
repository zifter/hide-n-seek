// The house's asset list for the artists: node scripts/run-ts.mjs scripts/house/assets.ts (npm run house:assets).
// Sizes, places and collision come from the map; only the notes are written here.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Vec3 } from "../../src/shared/geom";
import { turn } from "../../src/shared/maps/build";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import type { RoomId } from "../../src/shared/maps/types";

/** Areas whose furniture no longer changes, with the day they were frozen. */
const FROZEN: Partial<Record<RoomId, string>> = { hall: "2026-12-22", stairs: "2026-12-22", garden: "2026-12-22", pantry: "2026-12-22", boiler: "2026-12-22", vault: "2026-12-22" };
const ORDER: RoomId[] = ["hall", "stairs", "garden", "pantry", "boiler", "vault", "landing", "bedroom", "nursery", "bathroom", "library", "attic"];
const TITLE: Partial<Record<RoomId, string>> = { hall: "Hall and locked doors", stairs: "Stair hall", garden: "Winter garden (conservatory)", pantry: "Pantry", boiler: "Boiler room", vault: "Vault (cellar)", landing: "Landing", bedroom: "Bedroom", nursery: "Nursery", bathroom: "Bathroom", library: "Library", attic: "Attic" };
const LOOK: Partial<Record<RoomId, string>> = {
  hall: "The flat's hall. The locked doors appear in every area, so they belong to the first delivery.",
  stairs: "Two storeys, sunset light, red wood. Landmark: the tower clock.",
  garden: "Two storeys of glass, daylight, greens. Landmark: the lemon tree.",
  pantry: "One amber bulb, honey wood. Landmark: the yellow cheese safe.",
  boiler: "Fire light, the rest in shade, brick. Landmark: the glowing boiler.",
  vault: "Cold blue, stone, round shadows. Landmark: the giant cask.",
  landing: "Soft sand, nearly empty, a risky crossing. Landmark: the linen cupboard.",
  bedroom: "Moonlight, deep blue. Landmark: the four-poster.",
  nursery: "Sunny yellow, toy colours. Landmark: the dollhouse.",
  bathroom: "Cold white and pale blue, no shade to hide in. Landmark: the bath.",
  library: "Half dark, green lamp. Landmark: the bookcases and the globe.",
  attic: "Dusty rays, copper. Landmark: the model aeroplane.",
};
/** What a mouse does with the piece; the artist keeps these spaces free and these tops flat. */
const NOTE: Record<string, string> = {
  "house/clock-tower": "The mice's own staircase. Hollow and open to +z (no glass there). Inside, six flat ledges 0.48 m apart, alternating right and left. Mouse doors at the foot in both sides: 0.42 m high in the left one (-x), 0.95 m in the right one (+x). Way out in the dial side, top left (x -0.55 to -0.05, y 2.88 to 3.30). Cheese lies on the fifth ledge (y 2.40). The dial is on -z, seen from the gallery.",
  "house/garland-beam": "A flat plank from the clock to the gallery that mice walk on. A garland may hang below it.",
  "house/piano": "Hiding spot under it: the space under the keyboard stays open from the front.",
  "house/piano-bench": "Mice run under it.",
  "house/sideboard": "Hiding spot under it, 0.42 m high at least, open on the long sides.",
  "house/cat-basket": "The cat's start in small rounds; flat cushion, no rim above 0.10 m.",
  "house/chest": "Solid. Hiding spot beside it; flat lid with a book on it.",
  "house/settle": "Hiding spot under it, 0.42 m high at least, open on the long sides.",
  "house/settle-short": "The short sister of the gallery settle; a hiding spot under it, open on the long sides.",
  "house/door-locked": "Shuts a doorway that is not part of the round. Locked at first sight from both sides: two boards nailed across, a big padlock. No gap at the floor, or mice try to get under.",
  "house/gate-locked": "The same for the 2 m archways: two leaves.",
  "house/linen-cupboard": "Solid. Hiding spot beside it.",
  "house/four-poster": "Hiding spot under it: 0.42 m high at least, open on three sides. Cheese lies on the blanket (0.62 m), so keep its middle flat. The head is on -z.",
  "house/nightstand": "Solid, flat top.",
  "house/bed-chest": "The step up to the bed: flat top at 0.36 m.",
  "house/screen": "Three leaves down to the floor, a hiding spot behind it (-z side).",
  "house/vanity": "Hiding spot under it, open at the front.",
  "house/pouf": "Solid.",
  "house/dollhouse": "Mice live in it. Open front (+z), doors in both sides at the first floor, floors at 0.46 and 0.92 m, cheese on the upper one. Furnish it only flat against the back wall.",
  "house/block-castle": "Steps of 0.12 m that a mouse with cheese walks up; a hiding spot under the bridge at the right (+x) end.",
  "house/play-table": "Mice run under it.",
  "house/toy-box": "Solid. Hiding spot beside it.",
  "house/cot": "Hiding spot under it, open all round.",
  "house/bath": "A mouse lies low inside it: inner floor at 0.12 m, rim at 0.55 m. Keep the inside empty.",
  "house/washstand": "Hiding spot under it, open at the front and sides.",
  "house/hamper": "Solid. Hiding spot beside it.",
  "house/towel-rack": "A mouse runs under the towel (free up to 0.45 m). Not see-through.",
  "house/wc": "Solid.",
  "house/globe": "Hiding spot under its stand, 0.42 m high at least.",
  "house/desk": "Hiding spot under it; cheese on its flat top (0.77 m).",
  "house/model-plane": "Mice walk on the wings (0.58 m) and the body (0.95 m); cheese lies on the body. Hiding spot under it, open between the trestles.",
  "house/chimney": "Solid.",
  "house/trunk": "Solid. Cheese lies on a flat lid (0.50 m); hiding spot between the two.",
  "house/suitcases": "Solid steps. Hiding spot behind them.",
  "house/rolled-carpets": "Two rolls with a free lane of 0.45 m between them: a hiding spot.",
  "house/crate-stack": "Solid, flat lids. Hiding spot behind it.",
  "house/tailor-dummy": "Thin stand; does not hide a mouse.",
  "house/lemon-tree": "Solid tub, a mouse hides behind it. The crown is out of reach; keep it above 2.3 m.",
  "house/planting-table": "Hiding spot under it, 0.42 m high at least, open all round. The plants on top may be soft and higher than the box.",
  "house/planting-table-short": "Mice run under it, open all round. Matches the long one.",
  "house/plant-steps": "Three flat steps with real cacti on them: here a mouse poses as a cactus. No fixed plants on the steps.",
  "house/potting-table": "Hiding spot under it; flat top with a jar and a mug.",
  "house/rain-barrel": "Solid. Hiding spot behind it.",
  "house/pot-stack": "Solid.",
  "house/pantry-shelves": "Seen through from both sides, no back. Boards at 0.46 and 0.92 m are hiding places and carry real jars, so keep them flat and empty; the second one starts 0.6 m from the end. Goods belong on the top board (1.90 m).",
  "house/cheese-safe": "Solid. Cheese lies on its flat top (0.90 m). Hiding spot behind its right side.",
  "house/flour-sacks": "A step to the cheese safe: flat enough to stand on at 0.46 m.",
  "house/crate": "Solid, flat lid. A step for mice.",
  "house/step-stool": "Solid steps, flat treads.",
  "house/step-low": "Solid steps, flat treads.",
  "house/boiler": "Hiding spot under it: 0.42 m high at least, open all round between the legs, lit by the embers. The fire door is on -z.",
  "house/coal-bin": "A step on the way to the pipe: coal roughly flat at 0.60 m.",
  "house/pipe": "Mice walk along its top (1.02 m), cheese lies on it: flat walkway 0.34 m wide.",
  "house/laundry-heap": "Mice land here from the laundry chute. Soft look, 0.10 m high.",
  "house/sheet": "A mouse runs under it (free up to 0.45 m) and only its feet are seen. Not see-through.",
  "house/sheet-short": "A mouse runs under it (free up to 0.45 m) and only its feet are seen. Not see-through.",
  "house/workbench": "Hiding spot under it, open all round.",
  "house/wood-pile": "Solid. Hiding spot beside it.",
  "house/giant-cask": "Hiding spot under it, 0.42 m high at least, open all round between the cradle's feet.",
  "house/barrel": "Solid. Hiding spot between the two.",
  "house/wine-rack": "Closed back (-z). Boards at 0.46, 0.92 and 1.38 m; the lowest is a hiding place, so keep x -0.4 to 0.6 free on it.",
  "house/root-bin": "Solid. Hiding spot behind it.",
  "house/jam-shelves": "Closed back (-z). Jars on the lowest board are real props: leave room for them.",
  "house/book-steps": "Three flat steps of 0.12 m that the cat and a mouse with cheese walk up.",
};
const PROPS = /\/(mug|slipper|cactus|book|jar)$/;
const map = wholeHouse();
/** Rooms with their neighbours shut: here stand the locked doors, gates and boards. */
const shut = houseOf({ id: "shut", rooms: ["living", "hall"], cat: "hall", holes: ["hall", "living"] });
const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")).assets as Record<string, unknown>;
const boxesOf = (slot: string) => (slot.includes("/") ? shut.boxes.filter((b) => b.slot === shut.placements.find((p) => p.asset === slot)!.slot) : map.boxes.filter((b) => b.slot === slot));
const roomOf = (p: Vec3) => map.rooms.find((r) => p[1] >= r.min[1] - 0.05 && p[1] <= r.max[1] && p[0] >= r.min[0] - 0.05 && p[0] <= r.max[0] + 0.05 && p[2] >= r.min[2] - 0.05 && p[2] <= r.max[2] + 0.05)?.id;
const n = (v: number) => String(Math.round(v * 100) / 100 + 0);
/** The collision of a placed piece back in its own frame. */
function local(slot: string, pos: Vec3, yaw: number): number[][] {
  const back = ((4 - Math.round((yaw * 2) / Math.PI)) % 4) as 0 | 1 | 2 | 3;
  return boxesOf(slot).map((b) => {
    const [ax, az] = turn(b.min[0] - pos[0], b.min[2] - pos[2], back);
    const [bx, bz] = turn(b.max[0] - pos[0], b.max[2] - pos[2], back);
    return [Math.min(ax, bx), b.min[1] - pos[1], Math.min(az, bz), Math.max(ax, bx), b.max[1] - pos[1], Math.max(az, bz)];
  });
}
const size = (bs: number[][]) => [0, 1, 2].map((i) => Math.max(...bs.map((b) => b[i + 3]!)) - Math.min(...bs.map((b) => b[i]!)));

const out: string[] = [
  "# The house: asset list",
  "",
  "Generated from the map by `npm run house:assets`; do not edit by hand. Frame, naming, LODs and materials are as in",
  "[README.md](README.md): metres, origin at the bottom centre, the front faces +Z at yaw 0. The collision boxes are the truth: a visible",
  "surface stays within 1 cm of them, and no part of the model reaches into a space the notes keep free.",
  "",
  "- **Look:** the retro flat's (teal, cream, red, warm wood), with each area's own light and accent.",
  "- **Budget:** large pieces up to 700 KB, small ones up to 200 KB; aim for 200 KB and 40 KB. An area should stay below 1.5 MB with its shell.",
  "- **Mouse size:** 0.36 m high, 0.32 m wide. It needs 0.42 m of free height and jumps 0.70 m.",
  "- **See it in the game:** `DEV_MAP=house:garden+cellar npm run dev`, then `/?walk=mouse`; the Boxes button shows the collision.",
  "- **Frozen** areas do not change without a message to their artist. Room shells (walls, floors, stairs, railings) are not frozen yet and are not listed.",
  "",
];
const shapeOf = new Map<string, string>();
for (const room of ORDER) {
  const list = map.placements.filter((p) => p.class !== "roomkit" && !PROPS.test(p.asset) && roomOf(p.pos) === room);
  out.push(`## ${TITLE[room]}`, "", `${LOOK[room]} ${FROZEN[room] ? `**Furniture frozen ${FROZEN[room]}.**` : "Not frozen yet."}`, "");
  const fresh = list.filter((p) => !manifest[p.asset]);
  if (room === "hall") for (const asset of ["house/door-locked", "house/gate-locked"]) fresh.push({ ...shut.placements.find((p) => p.asset === asset)!, slot: asset });
  out.push("| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |", "| --- | --- | --- | --- |");
  const shapes: string[] = [];
  const groups = new Map<string, typeof fresh>();
  for (const p of fresh) {
    const shape = JSON.stringify(local(p.slot, p.pos, p.yaw).map((b) => b.map(n)));
    // One name is one model file, so it can have only one shape in the whole house.
    if ((shapeOf.get(p.asset) ?? shape) !== shape) throw new Error(`${p.asset} has two shapes: give ${p.slot} its own asset name`);
    shapeOf.set(p.asset, shape);
    groups.set(`${p.asset} ${shape}`, [...(groups.get(`${p.asset} ${shape}`) ?? []), p]);
  }
  for (const g of groups.values()) {
    const p = g[0]!;
    const bs = local(p.slot, p.pos, p.yaw);
    const at = p.slot.includes("/") ? "every doorway that is shut in the round" : g.map((q) => `\`${q.slot}\` (${q.pos.map(n).join(", ")}), ${Math.round((q.yaw * 180) / Math.PI)}°`).join("<br>");
    out.push(`| \`${p.asset}\` (${p.class === "small" ? "small" : "large"}) | ${size(bs).map(n).join(" x ")} | ${at} | ${NOTE[p.asset] ?? ""} |`);
    shapes.push(`${p.asset} (${g.map((q) => q.slot).join(", ")})`, ...bs.map((b) => `  x ${n(b[0]!)}..${n(b[3]!)}  y ${n(b[1]!)}..${n(b[4]!)}  z ${n(b[2]!)}..${n(b[5]!)}`));
  }
  const reused = [...new Set(list.filter((p) => manifest[p.asset]).map((p) => `\`${p.asset}\``))];
  const props = [...new Set(map.placements.filter((p) => PROPS.test(p.asset) && roomOf(p.pos) === room).map((p) => p.asset.split("/")[1]))];
  out.push("", `Reused: ${[...reused, `props (${props.join(", ")})`].join(", ")}.`, "", "<details><summary>Collision boxes in the piece's own frame</summary>", "", "```", ...shapes, "```", "", "</details>", "");
}
const text = out.join("\n");
const file = "assets/HOUSE.md";
if (process.argv.includes("--check")) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) throw new Error("assets/HOUSE.md is out of date: npm run house:assets");
} else writeFileSync(file, text);
