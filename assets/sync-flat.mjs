// Snapshot the placement contract for workbench builds from the current game map.
import { build } from "esbuild";
import { writeFile } from "node:fs/promises";
const result = await build({
  entryPoints: [process.argv[2] ?? "../src/shared/maps/flat.ts"],
  bundle: true,
  format: "esm",
  write: false,
});
const { FLAT } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const { placements, boxes } = FLAT;
const list = (rows) => rows.map((r) => "    " + JSON.stringify(r)).join(",\n");
await writeFile(
  "src/flat.json",
  '{\n  "placements": [\n' +
    list(placements) +
    '\n  ],\n  "boxes": [\n' +
    list(boxes) +
    "\n  ]\n}\n",
);
const assets = {};
for (const { asset, class: kind } of placements) {
  const directory = { roomkit: "room", large: "furniture", small: "prop" }[
    kind
  ];
  assets[asset] = {
    file: asset.replace("flat/", directory + "/") + ".glb",
    ...(kind === "roomkit"
      ? { lightmap: asset.replace("flat/", "room/") + "-light.webp" }
      : { lodDistance: kind === "small" ? 4 : 6 }),
  };
}
await writeFile(
  "flat-candidates.json",
  JSON.stringify({ assets }, null, 2) + "\n",
);
