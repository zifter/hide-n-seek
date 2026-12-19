// Browser tests of the interface on the UI harness (redesign-game-ui 1.8, D15).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/ui",
  timeout: 30_000,
  fullyParallel: true,
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:5399/" },
  webServer: { command: "npx vite --config test/ui-harness/vite.config.ts", url: "http://localhost:5399/", reuseExistingServer: !process.env.CI, timeout: 60_000 },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
