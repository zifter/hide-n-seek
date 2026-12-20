import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("static asset caching (spec game-hosting, cache-friendly static assets)", () => {
  const headers = readFileSync("public/_headers", "utf8");
  const rule = (path: string) => headers.split(/\n(?=\/)/).find((b) => b.startsWith(`${path}\n`)) ?? "";
  it("caches hashed bundles for good and revalidates the GLBs, their manifest and the HTML", () => {
    expect(rule("/build/*")).toContain("immutable");
    expect(rule("/assets/*")).toContain("no-cache");
    expect(rule("/")).toContain("no-cache");
  });
  it("Vite writes the hashed bundles under /build/", () => {
    expect(readFileSync("vite.config.ts", "utf8")).toMatch(/assetsDir: "build"/);
  });
});
