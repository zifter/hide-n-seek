import { describe, expect, it } from "vitest";
import { gzipSizes } from "../../scripts/client-size";

describe("client size report", () => {
  it("counts code, styles, html and fonts, not maps or models", () => {
    const big = "x".repeat(10_000);
    const { lines, total } = gzipSizes({ "a.js": big, "b.css": "body{}", "c.js.map": big, "m.glb": new Uint8Array(100), "f.woff2": new Uint8Array(50) });
    expect(lines.map((l) => l.file).sort()).toEqual(["a.js", "b.css", "f.woff2"]);
    expect(total).toBe(lines.reduce((s, l) => s + l.gzip, 0));
  });
});
