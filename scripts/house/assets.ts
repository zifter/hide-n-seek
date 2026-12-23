// The house's asset list for the artists: node scripts/run-ts.mjs scripts/house/assets.ts (npm run house:assets).
// Sizes, places and collision come from the map; only the notes are written here.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Vec3 } from "../../src/shared/geom";
import { turn } from "../../src/shared/maps/build";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { DRESSED } from "../../src/shared/maps/house-dressing";
import type { RoomId } from "../../src/shared/maps/types";

const SHELLS_FROZEN = "2026-12-23";
/** Areas whose furniture no longer changes, with the day they were frozen. */
const FROZEN: Partial<Record<RoomId, string>> = { hall: "2026-12-22", stairs: "2026-12-22", garden: "2026-12-22", pantry: "2026-12-22", boiler: "2026-12-22", vault: "2026-12-22", landing: "2026-12-23", bedroom: "2026-12-23", nursery: "2026-12-23", bathroom: "2026-12-23", library: "2026-12-23", attic: "2026-12-23" };
const ORDER: RoomId[] = ["living", "kitchen", "hall", "stairs", "garden", "pantry", "boiler", "vault", "landing", "bedroom", "nursery", "bathroom", "library", "attic"];
const TITLE: Partial<Record<RoomId, string>> = { living: "Living room", kitchen: "Kitchen", hall: "Hall and locked doors", stairs: "Stair hall", garden: "Winter garden (conservatory)", pantry: "Pantry", boiler: "Boiler room", vault: "Vault (cellar)", landing: "Landing", bedroom: "Bedroom", nursery: "Nursery", bathroom: "Bathroom", library: "Library", attic: "Attic" };
const LOOK: Partial<Record<RoomId, string>> = {
  living: "The flat's living room; its furniture has its models already.",
  kitchen: "The flat's kitchen; its furniture has its models already.",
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
  "house/hole-locked": "Shuts a mouse hole: a small board nailed over it, plain to see from both sides.",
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
/** The shells by their room; stairs and what shuts them belong to the room where their foot is seen. */
const SHELL_ROOM: Record<string, RoomId> = { "stairs-main": "stairs", "cellar-shut": "stairs", "stairs-cellar": "vault", "vault-shut": "vault", "stairs-pantry": "boiler", "boiler-shut": "boiler", "stairs-garden": "garden", "stairs-attic-e": "landing", "stairs-attic-w": "library", "tube-chute": "bathroom" };
const SHELL_NOTE: [RegExp, string][] = [
  [/^floor-(stairs|garden)/, "The floor of the room and its gallery or balcony above, with the holes for stairs."],
  [/^floor-/, "The floor of the room, with its holes for stairs and shafts."],
  [/^walls-/, "The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat."],
  [/^rail-attic/, "A solid parapet around the stairs: nobody gets under or through."],
  [/^rail-(stairs|garden|pantry)/, "Mice slip under it: free up to 0.42 m. Its end posts may reach the floor, 5 cm thick."],
  [/^rail-/, "Mice slip under it: free up to 0.42 m."],
  [/^stairs-(main|cellar|pantry|garden|attic-[ew])$/, "Every step 0.12 m, flat and full width: bodies walk on the boxes."],
  [/^chimney-/, "The chimney breast; its mouth at the foot is 0.42 m high."],
  [/^chute-/, "The laundry chute."],
  [/^(cellar|vault|boiler|attic)-shut/, "Stands there instead of the stairs when the storey behind them is not part of the round. A locked door goes into its doorway."],
  [/^tube-/, "The inside of a shaft where it passes a room that is shut. Seen only while falling."],
];
const PROPS = /\/(mug|slipper|cactus|book|jar)$/;
const map = wholeHouse();
/** Rooms with their neighbours shut: here stand the locked doors, gates and boards. */
const shut = houseOf({ id: "shut", rooms: ["living", "hall"], cat: "hall", holes: ["hall", "living"] });
/** The flat's models serve again; the house's own pieces stay listed after they are made, for later repairs. */
const reuse = (p: { asset: string }) => !p.asset.startsWith("house/");
const boxesOf = (slot: string) => (slot.includes("/") ? shut.boxes.filter((b) => b.slot === shut.placements.find((p) => p.asset === slot)!.slot) : map.boxes.filter((b) => b.slot === slot));
const roomOf = (p: Vec3) => map.rooms.find((r) => p[1] >= r.min[1] - 0.05 && p[1] <= r.max[1] && p[0] >= r.min[0] - 0.05 && p[0] <= r.max[0] + 0.05 && p[2] >= r.min[2] - 0.05 && p[2] <= r.max[2] + 0.05)?.id;
const size = (bs: number[][]) => [0, 1, 2].map((i) => Math.max(...bs.map((b) => b[i + 3]!)) - Math.min(...bs.map((b) => b[i]!)));
/** Every shell piece of the house, also those that exist only when something is shut. */
const shells = new Map<string, { p: (typeof map.placements)[number]; boxes: typeof map.boxes }>();
for (const m of [map, ...HOUSE_VARIANTS.map(houseOf)]) for (const p of m.placements) if (p.class === "roomkit" && !shells.has(p.slot)) shells.set(p.slot, { p, boxes: m.boxes.filter((b) => b.slot === p.slot) });
const lids = new Map<string, number[]>();
for (const v of HOUSE_VARIANTS) for (const p of houseOf(v).placements) if (/\/lid-/.test(p.asset)) lids.set(p.asset, size(houseOf(v).boxes.filter((b) => b.slot === p.slot).map((b) => [...b.min, ...b.max])));
const shellRoom = (slot: string) => SHELL_ROOM[slot] ?? map.rooms.find((r) => new RegExp(`-${r.id}(-[ew])?$`).test(slot))?.id;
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
  "- **See it in the game:** `DEV_MAP=house:all npm run dev` (or a variant from `src/shared/maps/house-variants.ts`, for example `house:cellar`), then `/?walk=mouse`; the Boxes button shows the collision.",
  `- **Frozen** areas do not change without a message to their artist. Room shells (floors, walls, stairs, railings) are frozen for all areas since ${SHELLS_FROZEN}. Changed after that, on 2026-12-23: outer walls beside the stair wells reach 0.14 m further, to close a gap between the storeys (walls of the stair hall, pantry, boiler room, vault, landing, library and attic).`,
  "- **Shells:** a round opens some rooms and locks the rest, so every room has its own shell, the same in every round. What changes between rounds are separate pieces: locked doors, boards on mouse holes, lids on floor holes. Its origin is in the Origin column: the middle of the room at floor height for floors, walls, railings, chimneys, chutes and attic-shut, the bottom centre for stairs and cellar-shut.",
  "",
  "## Lids",
  "",
  "A lid closes a hole in a floor and in the ceiling below it when the way through is not part of the round: old boards, nailed down, seen from above and from below.",
  "",
  "| Asset | Size x, y, z (m) |",
  "| --- | --- |",
  ...[...lids].sort().map(([asset, d]) => `| \`${asset}\` | ${d.map(n).join(" x ")} |`),
  "",
  "## Home of the mice",
  "",
  "`house/mouse-home` (small, 0.41 x 0.70 m) hangs on the wall at both home holes of a round, where mice bring the cheese. The map finds the wall next to the hole (`mouseHome` in `src/shared/maps/house.ts`). It is art only and has no collision boxes, so below 0.36 m it stays within 5 cm of the wall, apart from the flat doormat.",
  "",
  "## What puts out the lights",
  "",
  "`house/light-cord` (0.21 m wide, up to 1.51 m) hangs in every room and `house/fuse-box` (0.75 m wide, pipes up to the ceiling) in the hall or on the landing, at the places in `src/shared/maps/house-lights.ts`; they are meant for evening rounds only, and by day nothing hangs there. The origin is on the wall at floor height, +z into the room. They have no collision boxes and stay within 12 cm of the wall. Each is two parts with two LODs and one material, `nooks/paint`: `switch` with `pull`, which moves down 6 cm, and `box` with `lever`, which stands at its own pivot and turns by -180 degrees about z from on (up) to off (down), past the side away from the box. `test/client/house-art.test.ts` checks it.",
  "",
  "## What the shop sells",
  "",
  "The shop's things (`assets/blender/gadgets.py`, OpenSpec room-economy) stand nowhere on the map; the game places them. `house/mousetrap` has the parts `base`, `hoop` and `pedal`: the origin is on the floor under the hinge, +z is the side it snaps to, and the model is armed; the hoop turns by 180 degrees about x to snapped. `house/popper` has `tube`, `lid` and `confetti`: the origin is the middle of its round foot, 6.5 cm over the floor in every pose, and `confetti` stays hidden until it pops. `src/client/scene/gadgets.ts` holds the poses, `test/client/gadgets.test.ts` checks them.",
  "",
  "## The cage and the net gun",
  "",
  "`assets/blender/cage_gun.py` makes them; the game places them. `house/mouse-cage` stands within a circle of 0.5 m and is 1.43 m high, its door faces +z. Its parts are `base`, `door`, which stands at its hinge and turns outwards about y, and `lock`, a fish that turns about its middle. `src/client/scene/cage-pose.ts` holds the turns and the seats for nine mice. `house/netgun` has the paw at its origin and blows to +z: `body` and the packed nets `net_1` and `net_2`. `house/gun-net` is the net in flight, with its origin in the middle of the rim, and `house/net-cover` the net over a mouse, on the floor; both have one part, `net`. `test/client/cage-gun.test.ts` checks them.",
  "",
  "## Things nobody can touch",
  "",
  `\`house/life-<room>\` (class life: 12000 and 3000 triangles, 700 KB, one sheet of pictures) makes a room look lived in: pictures, washing on a line, papers, the goods on a shelf. One model per room without collision boxes, listed in \`src/shared/maps/house-dressing.ts\`; its origin is the room's corner with the smallest x and z at floor height, its axes are the map's. Every part is on a wall (within 12 cm, above 1.05 m within 22 cm), 2 m over any place to stand, inside a solid piece or on one too high to reach, or drawn on the floor less than 1 cm high, and never in a doorway or a mouse hole. \`test/client/house-dressing.test.ts\` checks it; the few things allowed closer, each with its reason, are in its table \`ALLOWED\`. Nothing in it may look like something a mouse turns into. Rooms so far: ${DRESSED.join(", ")}.`,
  "",
];
const shapeOf = new Map<string, string>();
for (const room of ORDER) {
  const list = map.placements.filter((p) => p.class !== "roomkit" && !PROPS.test(p.asset) && roomOf(p.pos) === room);
  out.push(`## ${TITLE[room]}`, "", `${LOOK[room]} ${FROZEN[room] ? `**Furniture frozen ${FROZEN[room]}.**` : "Furniture not frozen yet."}`, "");
  const fresh = list.filter((p) => !reuse(p) && p.asset !== "house/mouse-home" && !p.asset.startsWith("house/life-"));
  if (room === "hall") for (const asset of ["house/door-locked", "house/gate-locked", "house/hole-locked"]) fresh.push({ ...shut.placements.find((p) => p.asset === asset)!, slot: asset });
  if (fresh.length) out.push("| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |", "| --- | --- | --- | --- |");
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
    const at = p.slot.includes("/") ? (p.asset === "house/hole-locked" ? "every mouse hole that is shut in the round" : "every doorway that is shut in the round") : g.map((q) => `\`${q.slot}\` (${q.pos.map(n).join(", ")}), ${Math.round((q.yaw * 180) / Math.PI)}°`).join("<br>");
    out.push(`| \`${p.asset}\` (${p.class === "small" ? "small" : "large"}) | ${size(bs).map(n).join(" x ")} | ${at} | ${NOTE[p.asset] ?? ""} |`);
    shapes.push(`${p.asset} (${g.map((q) => q.slot).join(", ")})`, ...bs.map((b) => `  x ${n(b[0]!)}..${n(b[3]!)}  y ${n(b[1]!)}..${n(b[4]!)}  z ${n(b[2]!)}..${n(b[5]!)}`));
  }
  const own = [...shells.values()].filter(({ p }) => shellRoom(p.slot) === room);
  const rows: string[] = [];
  const kit: string[] = [];
  for (const { p, boxes } of own) {
    const bs = boxes.map((b) => [...b.min.map((v, i) => v - p.pos[i]!), ...b.max.map((v, i) => v - p.pos[i]!)]);
    rows.push(`| \`${p.asset}\` | ${size(bs).map(n).join(" x ")} | (${p.pos.map(n).join(", ")}) | ${SHELL_NOTE.find(([re]) => re.test(p.slot))?.[1] ?? ""} |`);
    kit.push(p.asset, ...bs.map((b) => `  x ${n(b[0]!)}..${n(b[3]!)}  y ${n(b[1]!)}..${n(b[4]!)}  z ${n(b[2]!)}..${n(b[5]!)}`));
  }
  // Glass panes in the south wall, from the origin of the shell: the sun comes in only here.
  const area = map.rooms.find((r) => r.id === room)!;
  const shell = shells.get(`walls-${room}`)!.p.pos;
  const glass = map.windows.filter((w) => area.min[2] === 0 && w.min[0] >= area.min[0] && w.max[0] <= area.max[0] && w.min[1] >= area.min[1] && w.max[1] <= area.max[1]).map((w) => `  x ${n(w.min[0] - shell[0])}..${n(w.max[0] - shell[0])}  y ${n(w.min[1] - shell[1])}..${n(w.max[1] - shell[1])}`);
  if (glass.length) kit.push(`window panes in the south wall (glass; the collision box of the wall goes on behind them)`, ...glass);
  const reused = [...new Set(list.filter(reuse).map((p) => `\`${p.asset}\``))];
  const props = [...new Set(map.placements.filter((p) => PROPS.test(p.asset) && roomOf(p.pos) === room).map((p) => p.asset.split("/")[1]))];
  out.push("", `Reused: ${[...reused, `props (${props.join(", ")})`].join(", ")}.`, "", ...(shapes.length ? ["<details><summary>Collision boxes in the piece's own frame</summary>", "", "```", ...shapes, "```", "", "</details>", ""] : []));
  out.push(`### Shell of the ${TITLE[room]!.toLowerCase()}`, "", "| Asset | Size x, y, z (m) | Origin | Notes |", "| --- | --- | --- | --- |", ...rows, "", "<details><summary>Collision boxes of the shell, from its origin</summary>", "", "```", ...kit, "```", "", "</details>", "");
}
const text = out.join("\n");
const file = "assets/HOUSE.md";
if (process.argv.includes("--check")) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) throw new Error("assets/HOUSE.md is out of date: npm run house:assets");
} else writeFileSync(file, text);
