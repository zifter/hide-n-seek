// Token contrast (redesign-game-ui 1.1, D13): every text/background pair the interface uses.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../../src/client/ui/styles/tokens.css", import.meta.url), "utf8");
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`token --${name} missing`);
  return m[1]!;
};
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

/** [text, background, minimum]: 4.5 for body text (interface v3 palette). */
const PAIRS: [string, string, number][] = [
  ["paper", "ink-900", 4.5],
  ["paper", "ink-800", 4.5],
  ["paper", "ink-700", 4.5],
  ["paper-2", "ink-900", 4.5],
  ["paper-2", "ink-800", 4.5],
  ["paper-2", "ink-700", 4.5],
  ["paper-3", "ink-900", 4.5],
  ["paper-3", "ink-800", 4.5],
  ["ink-900", "cheese", 4.5],
  ["ink-900", "paper", 4.5],
  ["ink-900", "brick", 4.5],
  ["cheese", "ink-900", 4.5],
  ["ginger", "ink-900", 4.5],
  ["brick", "ink-900", 4.5],
  ["brick", "ink-800", 4.5],
];

describe("design tokens (redesign-game-ui D1, D13)", () => {
  it.each(PAIRS)("%s on %s reaches %s:1", (fg, bg, min) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });

  it("one typeface: Geologica faces only in tokens, Latin and Cyrillic subsets, swap", () => {
    const faces = css.match(/@font-face\s*{[^}]*}/g) ?? [];
    expect(faces).toHaveLength(2);
    for (const f of faces) {
      expect(f).toContain('"Geologica"');
      expect(f).toContain("font-display: swap");
      expect(f).toMatch(/url\("\.\.\/fonts\/geologica-(latin|cyrillic)\.woff2"\)/);
    }
    for (const f of ["base.css", "hud.css", "screens.css"]) expect(readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8")).not.toMatch(/@font-face|url\(/);
  });

  it("no theme leftovers: no skew, no pill corners, uppercase only in the room code cells", () => {
    for (const f of ["base.css", "hud.css", "screens.css"]) {
      const src = readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8");
      expect(src, f).not.toMatch(/skew\(|border-radius:\s*999px/);
      expect((src.match(/text-transform:\s*uppercase/g) ?? []).length, f).toBe(f === "screens.css" ? 1 : 0);
    }
  });

  it("keeps colors in tokens: component styles use no raw hex colors", () => {
    for (const f of ["base.css", "hud.css", "screens.css"]) {
      const src = readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8");
      expect(src.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).toEqual([]);
    }
  });
});

describe("round cost (redesign-game-ui D5)", () => {
  it("no backdrop-filter anywhere: plates and tiles use translucent fills", () => {
    for (const f of ["base.css", "hud.css", "screens.css"]) expect(readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8"), f).not.toMatch(/backdrop-filter/);
  });
});
