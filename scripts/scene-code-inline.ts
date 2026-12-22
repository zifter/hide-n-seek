// Babylon.js asks for its shaders and loaders with `import()` when they are first needed. The ones that
// every visit needs are listed in src/client/scene/scene-code.ts and are part of the game file, but each
// `import()` would still be a tiny request of its own, one after another (improve-rendering D10). This
// build step answers those imports from the game file.
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import type { Plugin } from "vite";

/** "…/node_modules/@babylonjs/core/Shaders/pbr.vertex.js" and the like to "core/Shaders/pbr.vertex". */
const name = (path: string) => /@babylonjs\/(.+?)(\.js)?$/.exec(path)?.[1] ?? null;

/** The Babylon modules that scene-code.ts imports. */
export function listed(sceneCode: string): Set<string> {
  return new Set([...sceneCode.matchAll(/^import "(@babylonjs\/[^"]+)";$/gm)].map((m) => name(m[1]!)!));
}

/** Rewrites `import("x")` of a listed module; null if there is nothing to rewrite. */
export function inlineImports(code: string, id: string, modules: ReadonlySet<string>): string | null {
  const heads: string[] = [];
  const out = code.replace(/\bimport\("([^"]+)"\)/g, (whole, spec: string) => {
    const target = name(spec.startsWith(".") ? posix.join(posix.dirname(id), spec) : spec);
    if (!target || !modules.has(target)) return whole;
    const v = `__sceneCode${heads.length}`;
    heads.push(`import * as ${v} from "${spec}";`);
    return `Promise.resolve().then(() => ${v})`;
  });
  // On the first line, so that source maps keep their lines.
  return heads.length ? heads.join("") + out : null;
}

export function sceneCodeInline(file: string): Plugin {
  let modules = new Set<string>();
  return {
    name: "nooks-scene-code-inline",
    apply: "build",
    applyToEnvironment: (env) => env.name === "client",
    buildStart() {
      modules = listed(readFileSync(file, "utf8"));
    },
    transform(code, id) {
      if (!id.includes("/@babylonjs/")) return null;
      const out = inlineImports(code, id.split("?")[0]!, modules);
      return out === null ? null : { code: out, map: null };
    },
  };
}
