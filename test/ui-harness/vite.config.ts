// Serves the UI harness for browser tests (redesign-game-ui 1.8). No Worker, no game build.
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: resolve(import.meta.dirname),
  server: { port: 5399, strictPort: true },
  logLevel: "warn",
});
