// The Branch-Line Halt, tier S, dressed (add-halt-art): every instance and lamp has art, and the
// level art checks pass on the real level (bounds against the union of colliders, decor rules,
// gaps on every nav move, false openings, sightlines at Low, Medium and High).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Manifest } from "../../scripts/assets/build";
import { checkLevelArt, levelArtScene } from "../../scripts/assets/check-level";
import { HALT_DECOR, decorFor } from "../../src/shared/art/decor";
import { HALT } from "../../src/shared/level/halt";
import { LEVELS } from "../../src/shared/level/levels";

const manifest = JSON.parse(readFileSync(new URL("../../public/assets/manifest.json", import.meta.url), "utf8")) as Manifest;

describe("halt tier S art (add-halt-art)", () => {
  it("has art for every instance, prop variant and lamp, and is registered as dressed", () => {
    const missing = HALT.instances.filter((i) => !manifest.items[i.artId]?.variants[i.variant]).map((i) => `${i.id}:${i.artId}`);
    expect(missing).toEqual([]);
    for (const p of HALT.props) expect(manifest.items[p.artId]?.variants[p.variant], p.id).toBeDefined();
    for (const l of HALT.lamps) expect(manifest.items[l.artId], l.id).toBeDefined();
    for (const d of HALT_DECOR) expect(manifest.items[d.artId]?.variants[d.variant], d.id).toBeDefined();
    expect(LEVELS.halt!.dressed).toBe(true);
  });

  it("decor is scoped by level (the house and the halt both have a hall and a kitchen)", () => {
    expect(decorFor("halt")).toBe(HALT_DECOR);
    expect(decorFor("grandma-house").some((d) => HALT_DECOR.includes(d))).toBe(false);
  });

  it("passes the level art checks on the real level at Low, Medium and High", async () => {
    const scene = await levelArtScene(HALT, HALT_DECOR);
    const { issues, sight } = checkLevelArt(scene, ["low", "medium", "high"]);
    expect(issues).toEqual([]);
    for (const q of ["low", "medium", "high"]) expect(sight[q]!.segments).toBeGreaterThan(1000);
    expect(HALT.nav.moves.length).toBeGreaterThan(50);
  }, 120_000);
});
