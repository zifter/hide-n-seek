import { describe, expect, it } from "vitest";
import { boxTris, checkLevelArt, item, kitchenArtScene, type ArtItem, type ArtScene } from "../../scripts/assets/check-level";
import { compileLevel, instanceBoxes } from "../../src/shared/level/compile";
import type { LevelDef } from "../../src/shared/level/types";
import { baseLevel, block } from "../shared/level/fixtures";

/** Art that matches the collision exactly: one box per collider of every solid instance. */
function scene(def: LevelDef, extra: ArtItem[] = [], skip: string[] = []): ArtScene {
  const map = compileLevel(def, "S");
  const items: ArtItem[] = [];
  for (const inst of def.instances) {
    if (skip.includes(inst.id) || !inst.solid) continue;
    const boxes = instanceBoxes(inst, 0, def.zones.find((z) => z.id === inst.zone)!.rect);
    items.push(item(inst.id, "solid", inst.zone, Float32Array.from(boxes.flatMap((b) => [...boxTris(b)])), { colliders: boxes }));
  }
  return { def, map, items: [...items, ...extra] };
}

const checks = (s: ArtScene) => [...new Set(checkLevelArt(s, ["medium"]).issues.map((i) => i.check))];

describe("assets:check-level, art against collision (rich-house-art 1.5)", () => {
  it("passes when the art matches the collision", () => {
    const def = baseLevel();
    def.instances.push(block("crate", [2, 2, 3, 3], [0, 0.6]));
    expect(checkLevelArt(scene(def), ["medium"]).issues).toEqual([]);
  });

  it("fails on art blocking a crouch move", () => {
    const def = baseLevel();
    for (const m of def.nav.moves) if ((m.from === "n_h" && m.to === "n_h1") || (m.from === "n_h1" && m.to === "n_h")) m.move = "crouch";
    const rubble = item("rubble", "decor", "room", boxTris({ min: [6.3, 0, 2.3], max: [6.7, 0.25, 2.7] }));
    expect(checkLevelArt(scene(def, [rubble]), ["medium"]).issues.some((i) => i.check === "gaps" && /crouch n_h -> n_h1.*rubble/.test(i.message))).toBe(true);
  });

  it("fails on a solid item without colliders", () => {
    const def = baseLevel();
    def.instances.push(block("crate", [2, 2, 3, 3], [0, 0.6]));
    const s = scene(def, [], ["crate"]);
    s.items.push(item("crate", "solid", "room", boxTris({ min: [2, 0, 2], max: [3, 0.6, 3] }), { colliders: [] }));
    expect(checkLevelArt(s, ["medium"]).issues.map((i) => i.message)).toContain("crate: solid art without colliders");
  });

  it("fails on art inside the enclosing box but away from the colliders (books between the shelves)", () => {
    const def = baseLevel();
    def.instances.push(block("shelf", [2, 2, 3.8, 2.5], [0, 2.0], "shelves"));
    const s = scene(def, [], ["shelf"]);
    const inst = def.instances.find((i) => i.id === "shelf")!;
    const boxes = instanceBoxes(inst, 0, def.zones[0]!.rect);
    // The collider art plus a block of books 20 cm in front of the back panel, mid-way between boards.
    const books = boxTris({ min: [2.4, 0.5, 2.25], max: [2.6, 0.7, 2.3] });
    s.items.push(item("shelf", "solid", "room", Float32Array.from([...boxes.flatMap((b) => [...boxTris(b)]), ...books]), { colliders: boxes }));
    expect(checkLevelArt(s, ["medium"]).issues.some((i) => i.check === "bounds" && /^shelf: art vertex .* cm from the nearest collider/.test(i.message))).toBe(true);
  });

  it("fails on a false opening (a collider side without art)", () => {
    const def = baseLevel();
    def.instances.push(block("crate", [2, 2, 3, 3], [0, 0.6]));
    const s = scene(def, [], ["crate"]);
    s.items.push(item("crate", "solid", "room", boxTris({ min: [2, 0, 2], max: [2.85, 0.6, 3] }), { colliders: instanceBoxes(def.instances.at(-1)!, 0, def.zones[0]!.rect) }));
    expect(checks(s)).toContain("falseGaps");
  });

  /** A partition (collision) whose art has a window hole between the hide spot and the seeker side. */
  function windowed(sill: number): ArtScene {
    const def = baseLevel();
    def.instances.push(block("partition", [4.5, 0.1, 4.7, 7.9], [0, 2.8]));
    def.openings.push({ id: "w", kind: "window", floor: "ground", wall: "x", at: 4.6, span: [3, 5], sill, top: 1.6 });
    def.spots.find((x) => x.id === "h1")!.pos = [3.5, 0, 4];
    def.nav.nodes.find((n) => n.id === "n_h1")!.pos = [3.5, 0, 4];
    for (const m of def.nav.moves) if (m.from === "n_h1" || m.to === "n_h1") m.bodies = ["mouse"];
    const s = scene(def, [], ["partition"]);
    const col = instanceBoxes(def.instances.at(-1)!, 0, def.zones[0]!.rect);
    const art = [boxTris({ min: [4.5, 0, 0.1], max: [4.7, 2.8, 3] }), boxTris({ min: [4.5, 0, 5], max: [4.7, 2.8, 7.9] }), boxTris({ min: [4.5, 0, 3], max: [4.7, 0.05, 5] }), boxTris({ min: [4.5, 1.6, 3], max: [4.7, 2.8, 5] })];
    s.items.push(item("partition", "solid", "room", Float32Array.from(art.flatMap((t) => [...t])), { colliders: col }));
    return s;
  }

  it("skips sightlines through a window, and fails when the window is wrongly declared", () => {
    const ok = checkLevelArt(windowed(0.05), ["medium"]);
    expect(ok.sight.medium!.skippedWindow).toBeGreaterThan(0);
    expect(ok.issues.filter((i) => i.check === "sightlines")).toEqual([]);
    expect(checks(windowed(1.2))).toContain("sightlines");
  });

  it("fails on a catchable-but-invisible spot (art cover without collision)", () => {
    const def = baseLevel();
    const shell = [boxTris({ min: [6.55, 0, 3.55], max: [7.45, 0.29, 3.6] }), boxTris({ min: [6.55, 0, 4.4], max: [7.45, 0.29, 4.45] }), boxTris({ min: [6.55, 0, 3.55], max: [6.6, 0.29, 4.45] }), boxTris({ min: [7.4, 0, 3.55], max: [7.45, 0.29, 4.45] }), boxTris({ min: [6.55, 0.27, 3.55], max: [7.45, 0.29, 4.45] })];
    const screen = item("screen", "decor", "room", Float32Array.from(shell.flatMap((t) => [...t])));
    expect(checkLevelArt(scene(def, [screen]), ["medium"]).issues.some((i) => i.check === "sightlines" && i.message.includes("h1"))).toBe(true);
  });

  it("fails when a hide spot in line of sight lies in a zone that is not drawn (zone culling)", () => {
    const def = baseLevel();
    def.zones.push({ ...def.zones[0]!, id: "annex", rect: [8, 0, 14, 8], bounds: [{ min: [8, 0, 0], max: [14, 3, 8] }], neighbours: [] });
    def.openings.push({ id: "arch", kind: "arch", floor: "ground", wall: "x", at: 8, span: [2, 6] });
    def.nav.nodes.push({ id: "n_far", pos: [11, 0, 4], zone: "annex" });
    def.nav.moves.push({ from: "n_h1", to: "n_far", move: "walk", bodies: ["mouse", "seeker"], carrierOk: true }, { from: "n_far", to: "n_h1", move: "walk", bodies: ["mouse", "seeker"], carrierOk: true });
    const s = scene(def, [item("annex-crate", "solid", "annex", boxTris({ min: [12, 0, 6], max: [13, 0.5, 7] }), { colliders: [] })]);
    s.items = s.items.filter((i) => i.id !== "annex-crate");
    expect(checkLevelArt(s, ["medium"]).issues.some((i) => i.check === "drawn" && /h1 is in line of sight from n_far/.test(i.message))).toBe(true);
  });

  it("fails on a LOD that opens a sightline the full model closes", () => {
    const def = baseLevel();
    def.instances.push(block("post", [6.8, 2.7, 7.2, 3.1], [0, 1.2]));
    const s = scene(def);
    const post = s.items.find((i) => i.id === "post")!;
    post.lods = [{ from: 0.5, tris: new Float32Array(0) }];
    expect(checkLevelArt(s, ["medium"]).issues.some((i) => i.check === "drawn" && /post: the LOD from 0.5 m opens a sightline/.test(i.message))).toBe(true);
  });

  it("fails on distance-culled cover (cover that is decor-only)", () => {
    const def = baseLevel();
    def.instances.push({ ...block("sack", [6.6, 4.4, 7.4, 4.8], [0, 0.25]), solid: false, colliders: [] });
    def.spots.find((x) => x.id === "h1")!.cover = ["sack"];
    const s = scene(def, [item("sack", "decor", "room", boxTris({ min: [6.6, 0, 4.4], max: [7.4, 0.25, 4.8] }))]);
    expect(checkLevelArt(s, ["medium"]).issues.some((i) => i.check === "drawn" && /sack: cover item is decor-only and is culled/.test(i.message))).toBe(true);
  });

  it("passes on the shipped kitchen", async () => {
    const r = checkLevelArt(await kitchenArtScene());
    expect(r.issues).toEqual([]);
    for (const q of ["low", "medium", "high"]) expect(r.sight[q]!.mismatches / r.sight[q]!.segments).toBeLessThanOrEqual(0.02);
  });
});
