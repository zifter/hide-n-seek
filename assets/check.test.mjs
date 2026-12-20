import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { check } from "../scripts/check-assets.mjs";
const original = readFileSync(
  new URL("../public/assets/character/cat.glb", import.meta.url),
);
function modified(edit) {
  const bytes = Buffer.from(original);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  edit(doc);
  bytes.write(JSON.stringify(doc).padEnd(end - 20), 20);
  return bytes;
}
test("rejects a character over budget", () => {
  const bytes = modified((d) => {
    d.accessors[d.meshes[0].primitives[0].indices].count = 60000;
  });
  expect(() => check(bytes, "character", "cat", () => true)).toThrow(/LOD0/);
});
test("requires a reduced mesh", () => {
  const bytes = modified((d) => d.meshes.pop());
  expect(() => check(bytes, "character", "cat", () => true)).toThrow(/LOD1/);
});
test("requires the action reference", () => {
  expect(() =>
    check(
      original,
      "character",
      "cat",
      (path) => !path.endsWith("action.webp"),
    ),
  ).toThrow(/action.webp/);
});
