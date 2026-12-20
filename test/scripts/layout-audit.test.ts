// Regression for the layout audit (Astra, PR #14): a high spot is caught only from perches the seeker
// can reach (hops of at most 0.5 m), and the exact hide position is always tested.
import { describe, expect, it } from "vitest";
import { auditLayout } from "../../scripts/layout-audit";
import type { LevelDef } from "../../src/shared/level/types";
import { baseLevel, block } from "../shared/level/fixtures";

/** A 1.0 m shelf top with a hide spot, and a ladder beside it of the given height. */
function shelfRoom(ladder: number): Parameters<typeof auditLayout>[0] {
  const def: LevelDef = baseLevel();
  def.instances.push(block("shelf", [1, 1, 1.5, 3], [0, 1.0]), block("ladder", [1.6, 1.8, 2.05, 2.25], [0, ladder]));
  const h = def.spots.find((s) => s.id === "h1")!;
  h.pos = [1.25, 1.0, 2];
  h.tags = ["high"];
  def.nav.nodes.find((n) => n.id === "n_h1")!.pos = [1.25, 1.0, 2];
  def.nav.moves = def.nav.moves.filter((m) => m.from !== "n_h1" && m.to !== "n_h1");
  return def;
}

describe("layout audit (redesign-house-level D16)", () => {
  it("does not count a perch the seeker cannot climb: a 0.75 m ladder leaves the 1.0 m shelf top uncaught (the net reaches 1.0 m above the feet)", () => {
    const r = auditLayout(shelfRoom(0.75)).find((x) => x.id === "h1")!;
    expect(r.fits).toBe(true);
    expect(r.uncaught).toBeGreaterThan(0);
  });

  it("catches the shelf top, the exact hide position included, from a 0.5 m ladder the seeker hops onto", () => {
    const r = auditLayout(shelfRoom(0.5)).find((x) => x.id === "h1")!;
    expect(r.samples).toBeGreaterThan(1);
    expect(r.uncaught).toBe(0);
  });

  it("tests the exact hide position: with no samples around it, the exact spot alone is audited and fails", () => {
    // Radius 0: no free-space sample is near enough, so only the exact hide position is tested.
    const r = auditLayout(shelfRoom(0.75), [], [], [], 0).find((x) => x.id === "h1")!;
    expect(r.samples).toBe(1);
    expect(r.uncaught).toBe(1);
    expect(r.example).toEqual([1.25, 1.0, 2]);
    const ok = auditLayout(shelfRoom(0.5), [], [], [], 0).find((x) => x.id === "h1")!;
    expect(ok.samples).toBe(1);
    expect(ok.uncaught).toBe(0);
  });
});
