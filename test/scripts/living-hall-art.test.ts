// The living room and hall set (living-hall-art) against the collision of the redesigned layout:
// every instance of the two zones is placed from the built pack exactly as the client places it,
// then the level art checks run (bounds within 5 cm of the colliders, decor below the step or on
// a wall, no false openings at mouse height). Also the catalog coverage and the disguise variants.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Manifest } from "../../scripts/assets/build";
import { checkLevelArt, levelArtScene } from "../../scripts/assets/check-level";
import { LIVING_HALL_DECOR } from "../../src/shared/art/decor";
import { PROP_SIZE, type PropKind } from "../../src/shared/constants";
import type { LevelDef } from "../../src/shared/level/types";

const ROOT = new URL("../../", import.meta.url).pathname;

/** The layout of `redesign-house-level` (active or archived). */
function layoutPath(): string {
  const active = ROOT + "openspec/changes/redesign-house-level/layout/level-layout.json";
  if (existsSync(active)) return active;
  const archive = ROOT + "openspec/changes/archive/";
  for (const d of existsSync(archive) ? readdirSync(archive) : []) {
    const f = `${archive}${d}/layout/level-layout.json`;
    if (d.endsWith("redesign-house-level") && existsSync(f)) return f;
  }
  throw new Error("level-layout.json of redesign-house-level not found");
}

interface Layout extends Omit<LevelDef, "props"> {
  props: { zone: string; kind: PropKind; artId: string; variants: string[] }[];
}

const ZONES = ["living", "hall"];
const layout = JSON.parse(readFileSync(layoutPath(), "utf8")) as Layout;
const manifest = JSON.parse(readFileSync(ROOT + "public/assets/manifest.json", "utf8")) as Manifest;

/**
 * A level of just the living room and the hall: their zones, instances, stairs, windows, hide and
 * spawn spots, and the navigation between their nodes (52 moves). Doors and gaps to zones outside
 * the fixture stay walls, so the collision and the drawn art agree about them.
 */
function livingHall(): LevelDef {
  const zones = layout.zones.filter((z) => ZONES.includes(z.id)).map((z) => ({ ...z, neighbours: z.neighbours.filter((n) => ZONES.includes(n)) }));
  const onZoneWall = (o: LevelDef["openings"][number]) =>
    zones.some((z) => (o.wall === "x" ? (o.at === z.rect[0] || o.at === z.rect[2]) && o.span![1] > z.rect[1] && o.span![0] < z.rect[3] : (o.at === z.rect[1] || o.at === z.rect[3]) && o.span![1] > z.rect[0] && o.span![0] < z.rect[2]));
  const inZone = (x: number, z: number) => zones.some((zz) => x >= zz.rect[0] && x <= zz.rect[2] && z >= zz.rect[1] && z <= zz.rect[3]);
  const nodes = layout.nav.nodes.filter((n) => ZONES.includes(n.zone));
  const ids = new Set(nodes.map((n) => n.id));
  return {
    id: "living-hall-art",
    version: 1,
    formatVersion: 1,
    floors: layout.floors,
    tiers: layout.tiers,
    zones,
    instances: layout.instances.filter((i) => ZONES.includes(i.zone)),
    openings: layout.openings.filter((o) => o.kind === "window" && o.floor === "ground" && o.span && onZoneWall(o)),
    stairs: layout.stairs.filter((st) => st.floor === "ground" && inZone((st.rect[0] + st.rect[2]) / 2, (st.rect[1] + st.rect[3]) / 2)),
    props: [],
    lamps: [],
    spots: layout.spots.filter((sp) => ZONES.includes(sp.zone)),
    nav: { nodes, moves: layout.nav.moves.filter((m) => ids.has(m.from) && ids.has(m.to)) },
  };
}

describe("living room and hall art (living-hall-art)", () => {
  it("the catalog has art for every living room and hall instance and lamp", () => {
    const missing = [...layout.instances.filter((i) => ZONES.includes(i.zone)).map((i) => i.artId), ...layout.lamps.filter((l) => ZONES.includes(l.zone)).map((l) => l.artId)].filter((a) => !manifest.items[a]);
    expect(missing).toEqual([]);
    for (const d of LIVING_HALL_DECOR) expect(manifest.items[d.artId]?.variants[d.variant], d.id).toBeDefined();
  });

  it("matches the layout's collision at every quality: bounds, decor, gaps on every move, false openings, sightlines", async () => {
    const def = livingHall();
    const scene = await levelArtScene(def, LIVING_HALL_DECOR);
    // Behaviour first: the checks themselves must come back clean.
    const { issues, sight } = checkLevelArt(scene, ["low", "medium", "high"]);
    expect(issues).toEqual([]);
    for (const q of ["low", "medium", "high"]) expect(sight[q]!.segments).toBeGreaterThan(1000);
    // Then that the fixture really covers navigation, hide spots, windows and the drawn walls.
    expect(def.nav.moves.length).toBeGreaterThan(40);
    expect(def.spots.filter((sp) => sp.kind === "hide").length).toBe(10);
    expect(def.openings.length).toBe(3);
    expect(scene.items.filter((i) => i.kind === "solid" || i.kind === "decor").length).toBe(def.instances.length + LIVING_HALL_DECOR.length);
    expect(scene.items.some((i) => i.kind === "arch")).toBe(true);
  });

  it("a soft decor item on a hide spot's sightlines fails the check (a clock moved onto the mantel spot)", async () => {
    const decor = LIVING_HALL_DECOR.map((d) => (d.id === "lr-clock" ? { ...d, rect: [2.65, -7.92, 2.95, -7.8] as [number, number, number, number] } : d));
    const { issues } = checkLevelArt(await levelArtScene(livingHall(), decor), ["medium"]);
    expect(issues.some((i) => i.message.includes("lr-clock"))).toBe(true);
  });

  it("a deliberately wrong model fails the check (a sofa back stretched over the seat box)", async () => {
    const def = livingHall();
    const back = def.instances.find((i) => i.id === "lr-sofa-back")!;
    // Collider shrunk to half height: the art (fitted to the old box) now pokes out of it.
    const scene = await levelArtScene(def, []);
    const art = scene.items.find((i) => i.id === back.id)!;
    art.colliders = art.colliders!.map((c) => ({ ...c, max: [c.max[0], c.min[1] + 0.25, c.max[2]] }));
    expect(checkLevelArt(scene, ["medium"]).issues.some((i) => i.check === "bounds" && i.message.startsWith("lr-sofa-back"))).toBe(true);
  });

  it("every disguise prop in the layout has its variants, each the exact prop size", () => {
    for (const p of layout.props) for (const v of p.variants) expect(manifest.items[p.artId]?.variants[v], `${p.artId}:${v}`).toBeDefined();
    // The new variants: book b and c, cactus c, slipper c, generated at the PROP_SIZE box.
    for (const [kind, v] of [
      ["book", "b"],
      ["book", "c"],
      ["cactus", "c"],
      ["slipper", "c"],
    ] as const) {
      const part = manifest.items[`prop/${kind}`]!.variants[v]!.parts[0]!;
      const b = manifest.parts[part]!.bounds;
      const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
      PROP_SIZE[kind].forEach((s, k) => expect(Math.abs(size[k]! - s), `${part} axis ${k}`).toBeLessThanOrEqual(0.01));
    }
  });

  it("stays within the per-item triangle budget (furniture under 1.5k, props under 600)", () => {
    const gen = Object.entries(manifest.parts).filter(([k]) => k.startsWith("gen:"));
    for (const [name, part] of gen) {
      const prop = ["gen:book_b", "gen:book_c", "gen:succulent", "gen:slipper_c"].includes(name);
      expect(part.triangles, name).toBeLessThanOrEqual(prop ? 600 : 1500);
    }
  });
});
