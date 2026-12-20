// `npm run level:docs`: generated documents of the shipped house level, kept in sync with the
// LevelDef (redesign-house-level 4.1):
// - `openspec/changes/redesign-house-level/art-needs.md`: the art needs list per room for the 3D
//   artist (every artId with its sizes, collider shape and whether the art catalog,
//   `assets/catalog.json`, has it; items without art render as gray-box placeholder boxes);
// - `openspec/changes/redesign-house-level/maps/rooms/<zone>.svg`: a top-down map per room with
//   furniture by height, hide spots by quality, cheese, holes, spawns, nav moves and doors.
// `--check` fails when a committed file differs from what the data generates (CI).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PROP_SIZE } from "../src/shared/constants";
import { compileLevel } from "../src/shared/level/compile";
import { GRANDMA_HOUSE } from "../src/shared/level/house";
import { HALT } from "../src/shared/level/halt";
import { LEVELS } from "../src/shared/level/levels";
import type { InstanceDef, LevelDef, ZoneDef } from "../src/shared/level/types";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CHANGE = "openspec/changes/redesign-house-level/";

interface Catalog {
  items: Record<string, { variants: Record<string, unknown> }>;
}

const f2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, "") || "0";
const size = (i: InstanceDef) => `${f2(i.rect[2] - i.rect[0])} × ${f2(i.y[1] - i.y[0])} × ${f2(i.rect[3] - i.rect[1])}`;

const SHAPE_NOTE: Record<InstanceDef["shape"], string> = {
  block: "solid box: the art fills it (±5 cm)",
  table: "top 4-5 cm and four corner legs 4-7 cm; open underneath (mice hide there and the net sees under it)",
  raised: "one box from its bottom height; open below it",
  shelves: "back panel on the wall side, two side panels and shelf boards at the listed heights; open front",
  steps: "stepped levels rising along the listed axis",
  hang: "hangs from its bottom height; open below it",
  bush: "solid box",
};

/** Colliders changed against layout v1 (the art set of `living-hall-art` was built on v1). */
export const CHANGED_SINCE_LAYOUT: Record<string, string> = {
  "lr-rocker": "now a 0.45 m seat on legs (table shape), 0.7 m deep; the back is the new `lr-rocker-back`",
  "lr-rocker-back": "new: the rocker's back, 0.45-1.0 m on its north side",
  "lr-armchair": "now the seat only (0.65 m wide); the back is the new `lr-armchair-back`",
  "lr-armchair-back": "new: the armchair's back to 0.95 m on its east side",
  "lr-sofa-leg-1": "new: sofa leg colliders for `living/sofa-legs`",
  "lr-sofa-leg-2": "new: sofa leg colliders for `living/sofa-legs`",
  "lr-sofa-leg-3": "new: sofa leg colliders for `living/sofa-legs`",
  "lr-sofa-leg-4": "new: sofa leg colliders for `living/sofa-legs`",
  "lr-bookcase": "shelves at 0.3 / 0.8 / 1.2 (were 0.4 / 0.8 / 1.2)",
  "lr-stepstool": "0.45 m square and 0.45 m high (was 0.4 m square, 0.6 m high)",
  "lr-radio": "a radiogram to the east wall, 1.7 m long (was 1.0 m)",
  "dr-trolley": "0.4 m deep against the wall (was 0.6 m), top 0.8 m (was 0.7 m); lower tray still 0.35 m",
  "dr-pouffe": "new: a pouffe, the step to the sideboard",
  "p-shelves-w": "shelves at 0.45 / 0.95 and top 2.2 m (were 0.45 / 0.9 / 1.35, top 2.5 m)",
  "p-ladder": "0.45 m square and 0.5 m high (was 0.4 m square, 0.75 m high)",
  "c-jam": "shelves at 0.28 / 0.8 (were 0.45 / 0.9)",
  "h-rail-cellar": "new: a rail across the foot end of the cellar stairwell",
  "c-wine": "2.3 m high, to just under the cellar ceiling (was 1.6 m)",
  "c-sacks": "0.4 m deep (was 0.6 m)",
  "p-sacks": "0.2 m further east, x -9.0..-8.1 (was -9.2..-8.3)",
  "u-rail-main-s": "new: a rail across the south end of the stairwell on the landing",
  "br-vstool": "0.45 m square (was 0.4 m)",
  "br-hatboxes": "steps 0.29 / 0.58 / 0.87 (were 0.3 / 0.6 / 0.9)",
  "sp-dollhouse": "floors at 0.3 / 0.8 (were 0.4 / 0.8)",
  "ba-tub": "0.5 m high (was 0.6 m)",
  "ba-cabinet": "0.75 x 0.6 m open to the south, shelves 0.3 / 0.9 (was 0.5 x 0.75 m open to the east, 0.45 / 0.9)",
  "ba-stool": "0.45 m square (was 0.4 m)",
  "sw-chair": "0.45 m square (was 0.4 m)",
  "sw-yarn-1": "0.29 m (was 0.3 m)",
  "sw-yarn-2": "0.29 m (was 0.3 m)",
  "sw-bookcase": "shelves 0.3 / 0.8 (were 0.4 / 0.8)",
  "at-suitcases": "steps 0.29 / 0.58 / 0.87 (were 0.3 / 0.6 / 0.9)",
  "at-books": "0.29 m (was 0.3 m)",
  "s-shelves": "shelves 0.3 / 0.8 / 1.3 (were 0.45 / 0.9 / 1.35)",
  "s-pots": "steps 0.29 / 0.58 / 0.87 (were 0.3 / 0.6 / 0.9), 0.4 m further south",
  "g-hedge-1": "1.8 m high (was 1.2 m)",
  "g-hedge-2": "1.8 m high (was 1.2 m)",
  "g-bench": "1 m further west, x -13..-11 (was -12..-10)",
  "g-barrel": "1 m further west, x -11.6..-10.8 (was -10.6..-9.8)",
  "at-knee-s": "new: a knee board along the south eave beyond z 5.5",
  "g-bulk-w": "new: bulkhead cheek walls, 0.6 m above the lawn and down to the cellar",
  "g-bulk-e": "new: bulkhead cheek walls, 0.6 m above the lawn and down to the cellar",
  "sp-stool": "new: a footstool beside the pram, the seeker's perch for its top",
  "sp-toybox": "in front of the dollhouse, x 0.6..1.05, z 4.3..4.75 (was beside it, x 1.7..2.1)",
  "sp-pram": "by the east wall south of the bed, x 3..3.8, z 4.8..5.9 (was x -0.8..0, z 2.8..4)",
  "dr-chair-1": "0.45 m square (was 0.40 m)",
};
for (const k of [2, 3, 4, 5, 6]) CHANGED_SINCE_LAYOUT[`dr-chair-${k}`] = CHANGED_SINCE_LAYOUT["dr-chair-1"]!;

const HOUSE_HEADER = (def: LevelDef): string[] => [
    "# Art needs: the house, every tier (generated by `npm run level:docs`)",
    "",
    `Level \`${def.id}\` (\`src/shared/level/house.ts\`): what each room needs from the art, with the`,
    "collider sizes the art must match (D11: silhouettes within ±5 cm of the colliders, nothing that",
    "looks solid without a collider, nothing invisible that blocks). Sizes are width (x) × height ×",
    "depth (z) in metres; heights are above the floor. \"In catalog\" is `assets/catalog.json`; until an",
    "item is there the game draws its collider boxes as gray-box placeholders (the level is gray-box",
    "only: `LEVELS[\"grandma-house\"].dressed` is false).",
    "",
    "## Notes for the dressing (review of PR #14)",
    "",
    "- `living/sofa-legs` is one mesh with all four legs, but each of the four leg colliders (`lr-sofa-leg-1` to `-4`) references it: placed per instance it would draw 16 legs. Place it once over the sofa footprint, or add a single-leg variant for the per-leg instances.",
    "- `living/rocker-back` and `living/armchair-back` are not in the catalog yet: the rocker and the armchair art must be split into a seat and a back to match the new seat and back colliders (or the backs added as new items).",
    "",
];

/** The halt's art needs (add-halt-s-tier D8): tier S first, the night look, then later tiers. */
const HALT_HEADER = (def: LevelDef): string[] => [
  "# Art needs: the Branch-Line Halt, tier S (generated by `npm run level:docs`)",
  "",
  `Level \`${def.id}\` (\`src/shared/level/halt.ts\`): what each room of tier S needs from the art, with`,
  "the collider sizes the art must match (silhouettes within ±5 cm of the colliders, nothing that looks",
  "solid without a collider, nothing invisible that blocks). Sizes are width (x) × height × depth (z) in",
  "metres; heights are above the floor. \"In catalog\" is `assets/catalog.json`; until an item is there",
  LEVELS.halt?.dressed
    ? "the game draws its collider boxes (the halt is dressed: `LEVELS.halt.dressed` is true, add-halt-art)."
    : "the game draws its collider boxes (the halt is gray-box: `LEVELS.halt.dressed` is false).",
  "",
  "## Brief for the 3D artist (add-halt-s-tier D8)",
  "",
  "- **Setting.** A small country railway halt at night, seen at mouse scale: brick and plaster, cast",
  "  iron, enamel signs, worn wood. Original design: no layout, landmark or look from any game.",
  "- **Light and moods.** Cool moonlight on the platform (`moonlight`), a warm stove glow in the waiting",
  "  hall (`stove-glow`), a desk lamp in the ticket office, warm lamps in the café, steam-warm in the",
  "  kitchen, a cold work light in the staff corridor. Baked lighting, one point light per room at most,",
  "  blob shadows; budgets in design D9 (the halt pack within 1.5 MB, 30 fps on the reference phones).",
  "- **Landmarks** the player navigates by: the iron stove (hall), the glass counter (café), the luggage",
  "  trolley (platform) and the parcel belt (corridor).",
  "- **The belt** (`halt/belt`) is a static box whose surface moves west at 0.8 m/s: scroll its UV at",
  "  that speed and mark the direction (arrows or slats). Its walkways stay clear.",
  "- **Structure kit** (not instances): brick and plaster walls 3 m high with doors 1 m wide and 2.1 m",
  "  high; the platform canopy over the platform; the platform edge fence on its north side; the",
  "  ticket hatch (a mouse gap, 0.4 m wide and 0.45 m high, in the ticket office wall behind the desk)",
  "  and the kitchen pass gap; floor and ceiling at 0 and 3 m.",
  "- **Order.** Tier S below is the first delivery. The roadmap for tiers M, L and LG (track bed,",
  "  luggage and parcels rooms, the stationmaster's flat, the goods yard) and their mechanisms is in",
  "  design D2 and D8; their lists follow with each tier's blockout.",
  "",
];

export function artNeeds(def: LevelDef, catalog: Catalog, header: (def: LevelDef) => string[] = HOUSE_HEADER): string {
  const lines: string[] = header(def);
  const has = (artId: string, variant: string) => !!catalog.items[artId]?.variants[variant];
  for (const z of def.zones) {
    const insts = def.instances.filter((i) => i.zone === z.id);
    const byArt = new Map<string, InstanceDef[]>();
    for (const i of insts) (byArt.get(i.artId) ?? byArt.set(i.artId, []).get(i.artId)!).push(i);
    lines.push(`## ${z.name.en} (${z.id}, mood \`${z.mood}\`)`, "");
    lines.push("| artId | Variant | Count | Size (w × h × d) | Shape | Collider the art must match | In catalog | Instances | Changed since layout v1 |", "|---|---|---|---|---|---|---|---|---|");
    for (const [artId, list] of [...byArt].sort((a, b) => a[0].localeCompare(b[0]))) {
      const sizes = [...new Set(list.map(size))];
      const i0 = list[0]!;
      const shapeNote = SHAPE_NOTE[i0.shape] + (i0.levels ? `; levels ${i0.levels.map(f2).join(" / ")}` : "") + (i0.ascend ? `; rises toward ${i0.ascend}` : "") + (i0.y[0] > 0 ? `; bottom at ${f2(i0.y[0])}` : "");
      const slice = artId.startsWith("slice/");
      lines.push(`| \`${artId}\` | ${[...new Set(list.map((i) => i.variant))].join(", ")} | ${list.length} | ${sizes.join("; ")} | ${i0.shape} | ${slice ? "*slice*: " : ""}${shapeNote} | ${slice ? "not needed" : list.every((i) => has(i.artId, i.variant)) ? "yes" : "**no**"} | ${list.map((i) => i.id).join(", ")} | ${[...new Set(list.map((i) => CHANGED_SINCE_LAYOUT[i.id]).filter(Boolean))].map((t) => `**${t}**`).join("; ") || "-"} |`);
    }
    const props = def.props.filter((p) => p.zone === z.id);
    if (props.length) {
      const kinds = new Map<string, string[]>();
      for (const p of props) (kinds.get(`${p.artId}|${p.variant}`) ?? kinds.set(`${p.artId}|${p.variant}`, []).get(`${p.artId}|${p.variant}`)!).push(p.id);
      lines.push("", "Disguise props (art D7: identical to the disguise models):", "");
      for (const [k, ids] of [...kinds].sort()) {
        const [artId, variant] = k.split("|") as [string, string];
        const kind = artId.slice(5) as keyof typeof PROP_SIZE;
        lines.push(`- \`${artId}\` variant ${variant} × ${ids.length} (${PROP_SIZE[kind].map(f2).join(" × ")} m)${has(artId, variant) ? "" : " — **variant not in the catalog**"}`);
      }
    }
    const lamps = def.lamps.filter((l) => l.zone === z.id);
    for (const l of lamps) lines.push(`- Lamp \`${l.artId}\` at (${l.pos.map(f2).join(", ")})${catalog.items[l.artId] ? "" : " — **not in the catalog**"}`);
    const wins = def.openings.filter((o) => o.kind === "window" && o.span && o.at !== undefined && edgeOf(z, o.wall!, o.at!));
    for (const w of wins) lines.push(`- Window \`${w.id}\`: wall ${w.wall} = ${f2(w.at!)}, span ${w.span!.map(f2).join("..")}, sill ${f2(w.sill ?? 0)}, top ${f2(w.top ?? 0)} (art opening; the collision stays solid)`);
    lines.push("");
  }
  return lines.join("\n");
}

function edgeOf(z: ZoneDef, wall: "x" | "z", at: number): boolean {
  return wall === "x" ? at === z.rect[0] || at === z.rect[2] : at === z.rect[1] || at === z.rect[3];
}

// ---- Room maps -----------------------------------------------------------------------------------

const PX = 60;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const heightFill = (h: number) => (h <= 0.31 ? "#e9dfc9" : h <= 0.5 ? "#d9c7a0" : h <= 0.95 ? "#c2a46c" : h <= 1.5 ? "#9c7a43" : "#6b5230");

export function roomMap(def: LevelDef, zoneId: string): string {
  const z = def.zones.find((zz) => zz.id === zoneId)!;
  // The first tier that opens the room (the upper floor is closed in tier S).
  const tier = def.tiers.find((t) => t.opens.includes(z.tier))?.id ?? "S";
  const map = compileLevel(def, tier);
  const pad = 1.2;
  const [x0, z0, x1, z1] = [z.rect[0] - pad, z.rect[1] - pad, z.rect[2] + pad, z.rect[3] + pad];
  const fl = def.floors.find((f) => f.id === z.floor)!;
  const fy = fl.y;
  const sameFloor = def.zones.filter((zz) => zz.floor === z.floor);
  const W = (x1 - x0) * PX;
  const H = (z1 - z0) * PX + 170;
  const sx = (x: number) => ((x - x0) * PX).toFixed(1);
  const sz = (zz: number) => ((zz - z0) * PX).toFixed(1);
  const inView = (a: number, b: number, c: number, d: number) => c > x0 && a < x1 && d > z0 && b < z1;
  const o: string[] = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(0)}" height="${H.toFixed(0)}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" font-family="sans-serif">`);
  o.push(`<rect width="100%" height="100%" fill="#fbf8f1"/>`);
  o.push(`<defs><clipPath id="room"><rect x="0" y="0" width="${W.toFixed(0)}" height="${((z1 - z0) * PX).toFixed(0)}"/></clipPath></defs><g clip-path="url(#room)">`);
  // Neighbouring rooms dimmed, this room highlighted.
  for (const zz of sameFloor) {
    const [a, b, c, d] = zz.rect;
    if (!inView(a, b, c, d)) continue;
    o.push(`<rect x="${sx(a)}" y="${sz(b)}" width="${((c - a) * PX).toFixed(1)}" height="${((d - b) * PX).toFixed(1)}" fill="${zz.id === z.id ? "#fff6e0" : "#eeeeee"}"/>`);
    if (zz.id !== z.id) o.push(`<text x="${(Number(sx((Math.max(a, x0) + Math.min(c, x1)) / 2))).toFixed(1)}" y="${(Number(sz((Math.max(b, z0) + Math.min(d, z1)) / 2))).toFixed(1)}" font-size="12" fill="#999" text-anchor="middle">${esc(zz.name.en)}</text>`);
  }
  // Compiled boxes seen from above: walls, closed doors, furniture by top height.
  const boxes = map.boxes
    .filter((b) => b.tag !== "floor" && b.tag !== "ceiling" && b.min[1] < fy + fl.ceiling - 0.01 && b.max[1] > fy + 0.01 && inView(b.min[0], b.min[2], b.max[0], b.max[2]))
    .sort((a, b) => a.max[1] - b.max[1]);
  for (const b of boxes) {
    const fill = b.tag === "wall" ? "#3b3b3b" : b.tag === "door" ? "#b5651d" : heightFill(b.max[1] - fy);
    const op = (b.tag === "furniture" || b.tag === "stairs") && b.min[1] > fy + 0.3 ? ' fill-opacity="0.55"' : "";
    o.push(`<rect x="${sx(b.min[0])}" y="${sz(b.min[2])}" width="${((b.max[0] - b.min[0]) * PX).toFixed(1)}" height="${((b.max[2] - b.min[2]) * PX).toFixed(1)}" fill="${fill}"${op} stroke="#5c4a2e" stroke-width="0.5"/>`);
  }
  // Furniture labels with the top height.
  for (const i of def.instances.filter((ii) => ii.zone === z.id)) {
    const cx = (i.rect[0] + i.rect[2]) / 2;
    const cz = (i.rect[1] + i.rect[3]) / 2;
    if (i.rect[2] - i.rect[0] < 0.2 && i.rect[3] - i.rect[1] < 0.2) continue;
    o.push(`<text x="${sx(cx)}" y="${sz(cz)}" font-size="9" text-anchor="middle" fill="#222">${esc((i.label ?? i.id).replace(/^Slice: /, ""))} ${f2(i.y[1])}</text>`);
  }
  // Openings: mouse gaps and arches.
  for (const op of def.openings.filter((oo) => oo.wall && oo.span && (oo.kind === "mouseGap" || oo.kind === "arch" || oo.kind === "window"))) {
    const [a, b] = op.span!;
    const at = op.at!;
    const [ax, az, bx, bz] = op.wall === "x" ? [at, a, at, b] : [a, at, b, at];
    if (!inView(Math.min(ax, bx) - 0.1, Math.min(az, bz) - 0.1, Math.max(ax, bx) + 0.1, Math.max(az, bz) + 0.1)) continue;
    const col = op.kind === "mouseGap" ? "#e03131" : op.kind === "arch" ? "#ffffff" : "#74c0fc";
    o.push(`<line x1="${sx(ax)}" y1="${sz(az)}" x2="${sx(bx)}" y2="${sz(bz)}" stroke="${col}" stroke-width="${op.kind === "window" ? 4 : 7}"${op.gate ? ' stroke-dasharray="4 3"' : ""}/>`);
  }
  // Nav moves (mouse-only dashed) and nodes.
  const nodes = new Map(def.nav.nodes.map((n) => [n.id, n]));
  const drawn = new Set<string>();
  for (const m of def.nav.moves) {
    const a = nodes.get(m.from)!;
    const b = nodes.get(m.to)!;
    if (a.zone !== z.id && b.zone !== z.id) continue;
    if (Math.abs(a.pos[1] - b.pos[1]) > 1.5 && a.zone !== b.zone && (a.zone !== z.id || b.zone !== z.id)) continue;
    const key = [m.from, m.to].sort().join("|");
    if (drawn.has(key)) continue;
    drawn.add(key);
    const mouseOnly = !m.bodies.includes("seeker");
    const col = m.move === "jump" || m.move === "drop" ? "#7048e8" : mouseOnly ? "#0c8599" : "#2b8a3e";
    o.push(`<line x1="${sx(a.pos[0])}" y1="${sz(a.pos[2])}" x2="${sx(b.pos[0])}" y2="${sz(b.pos[2])}" stroke="${col}" stroke-width="1.5" opacity="0.8"${mouseOnly ? ' stroke-dasharray="4 3"' : ""}/>`);
  }
  for (const n of def.nav.nodes.filter((nn) => nn.zone === z.id && !nn.id.startsWith("s:"))) o.push(`<circle cx="${sx(n.pos[0])}" cy="${sz(n.pos[2])}" r="2.5" fill="#2b8a3e"/>`);
  // Spots.
  const qCol = { obvious: "#f08c00", clever: "#1971c2", risky: "#c2255c" } as const;
  for (const s of def.spots.filter((ss) => ss.zone === z.id)) {
    const [x, , zz] = s.pos;
    if (s.kind === "hide") {
      o.push(`<circle cx="${sx(x)}" cy="${sz(zz)}" r="8" fill="${qCol[s.quality!]}" stroke="#fff" stroke-width="1.5"/><text x="${(Number(sx(x)) + 10).toFixed(1)}" y="${(Number(sz(zz)) - 6).toFixed(1)}" font-size="10" font-weight="bold" fill="${qCol[s.quality!]}">${esc(s.id.replace(/^h-/, ""))} ${f2(s.pos[1] - fy)}</text>`);
    } else if (s.kind === "cheese") {
      o.push(`<polygon points="${sx(x - 0.15)},${sz(zz + 0.12)} ${sx(x + 0.15)},${sz(zz + 0.12)} ${sx(x)},${sz(zz - 0.15)}" fill="#fcc419" stroke="#5c4a2e"/><text x="${(Number(sx(x)) + 10).toFixed(1)}" y="${(Number(sz(zz)) + 14).toFixed(1)}" font-size="10" fill="#8f6b00">${esc(s.id)} ${f2(s.pos[1] - fy)}</text>`);
    } else if (s.kind === "hole") {
      o.push(`<circle cx="${sx(x)}" cy="${sz(zz)}" r="9" fill="#212529"/><circle cx="${sx(x)}" cy="${sz(zz)}" r="${(0.5 * PX).toFixed(1)}" fill="none" stroke="#fcc419" stroke-dasharray="3 3"/><text x="${(Number(sx(x)) - 12).toFixed(1)}" y="${(Number(sz(zz)) - 12).toFixed(1)}" font-size="10" font-weight="bold" text-anchor="end">MOUSE HOLE</text>`);
    } else if (s.kind === "hiderSpawn") {
      o.push(`<rect x="${(Number(sx(x)) - 5).toFixed(1)}" y="${(Number(sz(zz)) - 5).toFixed(1)}" width="10" height="10" fill="#37b24d" stroke="#fff"/>`);
    } else if (s.kind === "seekerSpawn") {
      o.push(`<circle cx="${sx(x)}" cy="${sz(zz)}" r="9" fill="#c92a2a"/><circle cx="${sx(x)}" cy="${sz(zz)}" r="${(6 * PX).toFixed(1)}" fill="none" stroke="#c92a2a" stroke-dasharray="2 4" opacity="0.6"/><text x="${(Number(sx(x)) + 12).toFixed(1)}" y="${(Number(sz(zz)) + 4).toFixed(1)}" font-size="10" fill="#c92a2a" font-weight="bold">SEEKER (6 m: no props)</text>`);
    }
  }
  for (const p of def.props.filter((pp) => pp.zone === z.id)) o.push(`<circle cx="${sx(p.pos[0])}" cy="${sz(p.pos[2])}" r="3.5" fill="#ae3ec9" stroke="#fff" stroke-width="0.8"><title>${esc(`${p.id} (${p.kind} ${p.variant}) at ${f2(p.pos[1])}`)}</title></circle>`);
  for (const l of def.lamps.filter((ll) => ll.zone === z.id)) o.push(`<text x="${sx(l.pos[0])}" y="${(Number(sz(l.pos[2])) + 4).toFixed(1)}" font-size="14" text-anchor="middle" fill="#e8590c">✦</text>`);
  o.push("</g>");
  // Scale bar, title and legend.
  const ly = (z1 - z0) * PX + 18;
  o.push(`<line x1="10" y1="${ly}" x2="${10 + PX}" y2="${ly}" stroke="#000" stroke-width="2"/><text x="${14 + PX}" y="${ly + 4}" font-size="10">1 m</text>`);
  o.push(`<text x="10" y="${ly + 24}" font-size="15" font-weight="bold">${esc(`${z.name.en} / ${z.name.ru}`)} — ${esc(def.id)}, tier ${tier}, floor ${esc(z.floor)} (y ${fy}), x ${z.rect[0]}..${z.rect[2]}, z ${z.rect[1]}..${z.rect[3]} (north is up)</text>`);
  const legend: [string, string][] = [
    ["#f08c00", "obvious hide"],
    ["#1971c2", "clever hide"],
    ["#c2255c", "risky hide"],
    ["#fcc419", "cheese spot"],
    ["#37b24d", "hider spawn"],
    ["#ae3ec9", "disguise prop"],
    ["#2b8a3e", "walk (both)"],
    ["#0c8599", "mouse only (dashed)"],
    ["#7048e8", "jump / drop"],
    ["#e03131", "mouse gap"],
    ["#b5651d", "closed door"],
  ];
  legend.forEach(([c, t], k) => {
    const lx = 10 + (k % 4) * 160;
    const yy = ly + 46 + Math.floor(k / 4) * 18;
    o.push(`<rect x="${lx}" y="${yy - 9}" width="12" height="12" fill="${c}"/><text x="${lx + 16}" y="${yy + 1}" font-size="11">${t}</text>`);
  });
  const hy = ly + 46 + 3 * 18;
  [0.3, 0.5, 0.95, 1.5, 2.8].forEach((h, k) => {
    const lx = 10 + k * 125;
    o.push(`<rect x="${lx}" y="${hy - 9}" width="12" height="12" fill="${heightFill(h)}" stroke="#5c4a2e" stroke-width="0.5"/><text x="${lx + 16}" y="${hy + 1}" font-size="11">top ≤ ${h} m</text>`);
  });
  o.push(`<text x="10" y="${hy + 22}" font-size="10" fill="#555">Gray walls and doors from the compiled map of the first tier that opens the room; faded boxes are raised (open below). Numbers are top heights in metres.</text>`);
  o.push("</svg>");
  return o.join("\n") + "\n";
}

function main(): void {
  const check = process.argv.includes("--check");
  const catalog = JSON.parse(readFileSync(ROOT + "assets/catalog.json", "utf8")) as Catalog;
  const files: [string, string][] = [[CHANGE + "art-needs.md", artNeeds(GRANDMA_HOUSE, catalog)]];
  for (const z of GRANDMA_HOUSE.zones) files.push([`${CHANGE}maps/rooms/${z.id}.svg`, roomMap(GRANDMA_HOUSE, z.id)]);
  const HALT_CHANGE = "openspec/changes/add-halt-s-tier/";
  files.push([HALT_CHANGE + "art-needs.md", artNeeds(HALT, catalog, HALT_HEADER)]);
  for (const z of HALT.zones) files.push([`${HALT_CHANGE}maps/rooms/${z.id}.svg`, roomMap(HALT, z.id)]);
  let stale = 0;
  for (const [rel, text] of files) {
    if (check) {
      if (!existsSync(ROOT + rel) || readFileSync(ROOT + rel, "utf8") !== text) {
        console.error(`stale: ${rel}`);
        stale++;
      }
      continue;
    }
    mkdirSync(ROOT + rel.slice(0, rel.lastIndexOf("/")), { recursive: true });
    writeFileSync(ROOT + rel, text);
    console.log(`wrote ${rel}`);
  }
  if (stale) {
    console.error(`${stale} generated level document(s) are stale: run \`npm run level:docs\` and commit`);
    process.exit(1);
  }
  if (check) console.log(`level docs up to date (${files.length} files)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
