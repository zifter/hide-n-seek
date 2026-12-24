import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { clientSize } from "./scripts/client-size";
import { packModels } from "./scripts/pack-models";
import { sceneCodeInline } from "./scripts/scene-code-inline";
// @ts-expect-error plain ESM helper without type declarations
import { originsToHosts, readDevVars } from "./scripts/dev-vars.mjs";

// Development origins come from the git-ignored .dev.vars. Vite needs hostnames, the Worker
// compares full origins.
const devVars = readDevVars(resolve(import.meta.dirname, ".dev.vars")) as Record<string, string>;
const allowedHosts = ["localhost", "127.0.0.1", ...originsToHosts(devVars.DEV_ORIGINS)];

export default defineConfig(({ command }) => ({
  // One map for every round on a development server (src/shared/maps/active.ts), and evening rounds and the
  // shop before they are in the live game (src/shared/lights-switch.ts, economy-switch.ts).
  define: {
    __DEV_MAP__: JSON.stringify(command === "serve" ? (process.env.DEV_MAP ?? devVars.DEV_MAP ?? "") : ""),
    __DEV_PRANKS__: JSON.stringify(command === "serve" ? (process.env.DEV_PRANKS ?? devVars.DEV_PRANKS ?? "") : ""),
    __DEV_CAGE__: JSON.stringify(command === "serve" ? (process.env.DEV_CAGE ?? devVars.DEV_CAGE ?? "") : ""),
    __DEV_ECHO__: JSON.stringify(command === "serve" ? (process.env.DEV_ECHO ?? devVars.DEV_ECHO ?? "") : ""),
    __DEV_INFECTION__: JSON.stringify(command === "serve" ? (process.env.DEV_INFECTION ?? devVars.DEV_INFECTION ?? "") : ""),
    __DEV_NETGUN__: JSON.stringify(command === "serve" ? (process.env.DEV_NETGUN ?? devVars.DEV_NETGUN ?? "") : ""),
    __DEV_FINALE__: JSON.stringify(command === "serve" ? (process.env.DEV_FINALE ?? devVars.DEV_FINALE ?? "") : ""),
    __DEV_LIGHT__: JSON.stringify(command === "serve" ? (process.env.DEV_LIGHT ?? devVars.DEV_LIGHT ?? "") : ""),
    __DEV_SHOP__: JSON.stringify(command === "serve" ? (process.env.DEV_SHOP ?? devVars.DEV_SHOP ?? "") : ""),
  },
  plugins: [cloudflare(), sceneCodeInline(resolve(import.meta.dirname, "src/client/scene/scene-code.ts")), packModels(resolve(import.meta.dirname, "public")), clientSize()],
  server: { allowedHosts },
  // Only the game entry; archived OpenSpec prototypes hold html files that import three.js.
  optimizeDeps: { entries: ["index.html"] },
  // Hashed bundles live under /build/ (cached for good); /assets/ holds the GLBs and their manifest,
  // which keep their names and must be revalidated after a deploy.
  build: { sourcemap: true, chunkSizeWarningLimit: 3000, assetsDir: "build" },
  // A first visit after a deploy waits for the slowest of its files, so there are few of them: the
  // interface, and one part with the engine, its shaders and the game (improve-rendering D10).
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              // The preload helper goes with the interface: in the game part it would make the menus wait for it.
              groups: [
                { name: "shell", test: /preload-helper|\/src\/(shared\/(?!maps)|client\/(ui\/(?!stats)|net|input|settings|scene\/(quality|poster|downloads)))/, priority: 2 },
                { name: "game", test: /\/src\/(shared\/maps|client\/(game|scene|ui\/stats))/, priority: 1 },
              ],
            },
          },
        },
      },
    },
  },
}));
