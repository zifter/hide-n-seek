// Puts a gzipped copy beside every model in the build (improve-rendering D17). Cloudflare compresses text on
// its way, not GLB files, and theirs is a third of the size. The plain files stay for browsers that cannot unpack.
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

export function packModels(publicDir: string): Plugin {
  return {
    name: "nooks-pack-models",
    apply: "build",
    applyToEnvironment: (env) => env.name === "client",
    generateBundle() {
      for (const file of readdirSync(join(publicDir, "assets"), { recursive: true, encoding: "utf8" })) {
        if (!file.endsWith(".glb")) continue;
        this.emitFile({ type: "asset", fileName: `assets/${file.split(sep).join("/")}.gz`, source: gzipSync(readFileSync(join(publicDir, "assets", file)), { level: 9 }) });
      }
    },
  };
}
