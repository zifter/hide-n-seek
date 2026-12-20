import { describe, expect, it } from "vitest";
import { parseTiers } from "../../scripts/level-check";

describe("level:check --tiers (review of PR #17)", () => {
  it("validates the given tiers, every tier by default", () => {
    expect(parseTiers(undefined, false)).toEqual(["S", "M", "L", "LG"]);
    expect(parseTiers("M,L,LG", false)).toEqual(["M", "L", "LG"]);
    expect(parseTiers("S", false)).toEqual(["S"]);
  });

  it("rejects unknown and repeated tiers", () => {
    expect(() => parseTiers("S,X", false)).toThrow(/unknown tier X/);
    expect(() => parseTiers("S,S", false)).toThrow(/twice/);
  });

  it("stamps only after a run of exactly the four tiers", () => {
    expect(() => parseTiers("S,S,S,S", true)).toThrow();
    expect(() => parseTiers("S,M,L", true)).toThrow(/every tier/);
    expect(parseTiers("LG,L,M,S", true)).toEqual(["LG", "L", "M", "S"]);
    expect(parseTiers(undefined, true)).toEqual(["S", "M", "L", "LG"]);
  });
});
