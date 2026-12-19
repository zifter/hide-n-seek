import { describe, expect, it } from "vitest";
import { dedupeName, hasRoomFor, isValidColor, sanitizeName, takenColors } from "../../src/shared/identity";

describe("names", () => {
  it("trims, removes control characters and caps at 16", () => {
    expect(sanitizeName("  Masha  ")).toBe("Masha");
    expect(sanitizeName("Ma\u0000sha\u0007")).toBe("Masha");
    expect(sanitizeName("a\tb\nc")).toBe("a b c");
    expect(sanitizeName("x".repeat(30))).toHaveLength(16);
    expect(sanitizeName("Ёжик в тумане и ещё")).toBe("Ёжик в тумане и");
    expect(sanitizeName("   ")).toBe("");
  });

  it("dedupes case-insensitively with a number", () => {
    expect(dedupeName("Masha", ["masha"])).toBe("Masha 2");
    expect(dedupeName("Masha", ["masha", "Masha 2"])).toBe("Masha 3");
    expect(dedupeName("Petya", ["masha"])).toBe("Petya");
    const long = "abcdefghijklmnop";
    const d = dedupeName(long, [long]);
    expect([...d].length).toBeLessThanOrEqual(16);
    expect(d.endsWith(" 2")).toBe(true);
  });
});

describe("colors and capacity", () => {
  it("computes taken colors", () => {
    expect(takenColors([{ color: 3 }, { color: 1 }, { color: 3 }])).toEqual([1, 3]);
    expect(isValidColor(0)).toBe(true);
    expect(isValidColor(99)).toBe(false);
    expect(isValidColor(1.5)).toBe(false);
  });

  it("keeps one place for the creator while the ticket is live", () => {
    // 9 non-ticket joins fit, the 10th is rejected while the ticket is live.
    for (let n = 0; n < 9; n++) expect(hasRoomFor(n, true, false)).toBe(true);
    expect(hasRoomFor(9, true, false)).toBe(false);
    expect(hasRoomFor(9, true, true)).toBe(true);
    expect(hasRoomFor(9, false, false)).toBe(true);
    expect(hasRoomFor(10, false, false)).toBe(false);
  });
});
