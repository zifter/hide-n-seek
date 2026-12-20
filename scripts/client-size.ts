// Gzipped size of the built client (rebuild-on-babylon task 1.3): every JS, CSS, HTML and font file
// Vite writes for the browser, index.html included (measured after the HTML is emitted). Public files (GLB assets) are counted by the asset budget check instead.
import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

/** The limit for the client code, gzipped (design risk "Babylon core size on phones"). */
export const CLIENT_GZIP_LIMIT = 2 * 1024 * 1024;

export interface SizeLine {
  file: string;
  gzip: number;
}

/** Gzipped sizes of the given files, largest first, and their total. */
export function gzipSizes(files: Record<string, string | Uint8Array>): { lines: SizeLine[]; total: number } {
  const lines = Object.entries(files)
    .filter(([name]) => /\.(js|css|html|woff2)$/.test(name))
    .map(([file, src]) => ({ file, gzip: gzipSync(typeof src === "string" ? Buffer.from(src) : src, { level: 9 }).length }))
    .sort((a, b) => b.gzip - a.gzip);
  return { lines, total: lines.reduce((s, l) => s + l.gzip, 0) };
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

/** Prints the gzipped client size after the client build and fails the build over the limit. */
export function clientSize(limit = CLIENT_GZIP_LIMIT): Plugin {
  return {
    name: "nooks-client-size",
    apply: "build",
    applyToEnvironment: (env) => env.name === "client",
    writeBundle(_opts, bundle) {
      const files: Record<string, string | Uint8Array> = {};
      for (const [name, out] of Object.entries(bundle)) files[name] = out.type === "chunk" ? out.code : out.source;
      const { lines, total } = gzipSizes(files);
      const top = lines.slice(0, 6).map((l) => `  ${kb(l.gzip).padStart(10)}  ${l.file}`);
      console.log(`\nClient size, gzipped: ${kb(total)} of ${kb(limit)}\n${top.join("\n")}\n`);
      if (total > limit) this.error(`The client is ${kb(total)} gzipped, over the ${kb(limit)} limit`);
    },
  };
}
