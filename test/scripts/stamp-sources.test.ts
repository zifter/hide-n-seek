// Per-map stamp source binding (add-map-choice 3.2): manifests from the import graph, the generated
// STAMP_SOURCE_HASH module, and the bot contract's check of `stamp.sources` with contract, level and
// physics.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { MOVE } from "../../src/shared/constants";
import { stampMatches } from "../../src/shared/level/hash";
import { LEVELS } from "../../src/shared/level/levels";
import { STAMP_SOURCE_HASH } from "../../src/shared/level/stamp-sources.gen";
import { allSourceHashes, generatedModule, GENERATED, MAP_MODULES, manifest, ROOT, sourceHash } from "../../scripts/stamp-sources.mjs";

const read = (rel: string) => readFileSync(ROOT + rel, "utf8").replace(/\r\n/g, "\n");
/** Reads the sources with one file edited (a comment appended). */
const edited = (file: string) => (rel: string) => (rel === file ? read(rel) + "\n// edited\n" : read(rel));
const changed = (r: (rel: string) => string) => Object.keys(MAP_MODULES).filter((id) => sourceHash(id, r) !== STAMP_SOURCE_HASH[id]);

const moveSaved = { ...MOVE };
afterEach(() => Object.assign(MOVE, moveSaved));

describe("stamp source manifests (add-map-choice 3.2)", () => {
  it("every registered level has a module, and the generated module is current", () => {
    expect(Object.keys(MAP_MODULES).sort()).toEqual(Object.keys(LEVELS).sort());
    expect(read(GENERATED)).toBe(generatedModule(allSourceHashes()));
  });

  it("a manifest is the shared graph (with disguise.ts) plus the map's own graph, without type-only imports", () => {
    const house = manifest("grandma-house");
    for (const f of ["src/shared/level/validate.ts", "src/shared/level/compile.ts", "src/shared/physics.ts", "src/shared/level/walk.ts", "src/shared/disguise.ts", "src/shared/los.ts", "src/shared/cheese.ts", "src/shared/constants.ts"]) expect(house).toContain(f);
    expect(house).toContain("src/shared/level/house.ts");
    expect(house).not.toContain("src/shared/level/kitchen-pilot.ts");
    expect(manifest("kitchen-pilot")).toContain("src/shared/level/kitchen-pilot.ts");
    expect(house).not.toContain("src/shared/state.ts"); // imported for types only
  });

  it("unchanged stamps pass the Worker's check", async () => {
    for (const [id, l] of Object.entries(LEVELS)) expect(await stampMatches(l.def, l.stamp, STAMP_SOURCE_HASH[id]), id).toEqual({ ok: true });
  });

  it("a constants-only change fails on physics", async () => {
    (MOVE as { walkSpeed: number }).walkSpeed = MOVE.walkSpeed + 0.01;
    for (const [id, l] of Object.entries(LEVELS)) expect(await stampMatches(l.def, l.stamp, STAMP_SOURCE_HASH[id])).toEqual({ ok: false, reason: "physics hash differs from the stamp" });
  });

  it("a shared source change fails every map; an edit to one map's module fails only that map; a type-only dependency fails none", async () => {
    expect(changed(read)).toEqual([]);
    expect(changed(edited("src/shared/los.ts"))).toEqual(["grandma-house", "kitchen-pilot"]);
    expect(changed(edited("src/shared/disguise.ts"))).toEqual(["grandma-house", "kitchen-pilot"]);
    expect(changed(edited("src/shared/level/house.ts"))).toEqual(["grandma-house"]);
    expect(changed(edited("src/shared/level/kitchen-pilot.ts"))).toEqual(["kitchen-pilot"]);
    expect(changed(edited("src/shared/state.ts"))).toEqual([]);
    // The Worker refuses a stamp made on other sources.
    const l = LEVELS["grandma-house"]!;
    expect(await stampMatches(l.def, l.stamp, sourceHash("grandma-house", edited("src/shared/los.ts")))).toEqual({ ok: false, reason: "sources hash differs from the stamp" });
    expect(await stampMatches(l.def, l.stamp, undefined)).toEqual({ ok: false, reason: "sources hash differs from the stamp" });
  });
});
