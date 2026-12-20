import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { execSync } from "node:child_process";
import { defineConfig } from "vite";
// @ts-expect-error plain ESM helper without type declarations
import { originsToHosts, readDevVars } from "./scripts/dev-vars.mjs";

// Development origins come from the git-ignored .dev.vars (design D14). Vite needs hostnames,
// the Worker compares full origins.
const devVars = readDevVars(resolve(import.meta.dirname, ".dev.vars")) as Record<string, string>;
const allowedHosts = ["localhost", "127.0.0.1", ...originsToHosts(devVars.DEV_ORIGINS)];

/** The build id (build-version-refresh): the deploy's git sha, short. */
function buildId(): string {
  const env = process.env.BUILD_SHA ?? process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}

export default defineConfig({
  plugins: [cloudflare()],
  define: { __BUILD__: JSON.stringify(buildId()) },
  server: {
    allowedHosts,
  },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 800,
  },
});
