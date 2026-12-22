import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { clientSize } from "./scripts/client-size";
// @ts-expect-error plain ESM helper without type declarations
import { originsToHosts, readDevVars } from "./scripts/dev-vars.mjs";

// Development origins come from the git-ignored .dev.vars. Vite needs hostnames, the Worker
// compares full origins.
const devVars = readDevVars(resolve(import.meta.dirname, ".dev.vars")) as Record<string, string>;
const allowedHosts = ["localhost", "127.0.0.1", ...originsToHosts(devVars.DEV_ORIGINS)];

export default defineConfig(({ command }) => ({
  // The grey-box house on a development server only (src/shared/maps/active.ts).
  define: { __DEV_MAP__: JSON.stringify(command === "serve" ? (process.env.DEV_MAP ?? devVars.DEV_MAP ?? "") : "") },
  plugins: [cloudflare(), clientSize()],
  server: { allowedHosts },
  // Only the game entry; archived OpenSpec prototypes hold html files that import three.js.
  optimizeDeps: { entries: ["index.html"] },
  // Hashed bundles live under /build/ (cached for good); /assets/ holds the GLBs and their manifest,
  // which keep their names and must be revalidated after a deploy.
  build: { sourcemap: true, chunkSizeWarningLimit: 2000, assetsDir: "build" },
}));
