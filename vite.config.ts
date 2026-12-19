import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
// @ts-expect-error plain ESM helper without type declarations
import { originsToHosts, readDevVars } from "./scripts/dev-vars.mjs";

// Development origins come from the git-ignored .dev.vars (design D14). Vite needs hostnames,
// the Worker compares full origins.
const devVars = readDevVars(resolve(import.meta.dirname, ".dev.vars")) as Record<string, string>;
const allowedHosts = ["localhost", "127.0.0.1", ...originsToHosts(devVars.DEV_ORIGINS)];

export default defineConfig({
  plugins: [cloudflare()],
  server: {
    allowedHosts,
  },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // The whole interface ships as its own chunk so CI can hold it to its own budget
        // (redesign-game-ui D14, `ui` category in size-budget.json).
        codeSplitting: { groups: [{ name: "ui", test: /src[\\/]client[\\/]ui[\\/]/ }] },
      },
    },
  },
});
