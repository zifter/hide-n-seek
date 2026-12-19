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

/** [text, background, minimum]: 4.5 for body text, 3 only for bold text of 18 px or more. */
const PAIRS: [string, string, number][] = [
  ["stage", "white", 4.5],
  ["white", "stage", 4.5],
  ["stage", "lemon", 4.5],
  ["stage", "cyan", 4.5],
  ["stage", "orange", 4.5],
  ["stage", "ghost", 4.5],
  ["stage", "magenta", 4.5],
  ["stage", "panel-2", 4.5],
  ["ink-soft", "white", 4.5],
  ["ink-soft", "panel-2", 4.5],
  ["lemon", "stage", 4.5],
  ["cyan", "stage", 4.5],
  ["white", "magenta", 3],
];

describe("design tokens (redesign-game-ui D1, D13)", () => {
  it.each(PAIRS)("%s on %s reaches %s:1", (fg, bg, min) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });

  it("ships no font files and no @font-face", () => {
    for (const f of ["tokens.css", "base.css", "hud.css", "show.css", "screens.css"]) expect(readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8")).not.toMatch(/@font-face|url\(/);
  });

  it("keeps colors in tokens: component styles use no raw hex colors", () => {
    for (const f of ["base.css", "hud.css", "show.css", "screens.css"]) {
      const src = readFileSync(new URL(`../../../src/client/ui/styles/${f}`, import.meta.url), "utf8");
      expect(src.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).toEqual([]);
    }
  });
});
