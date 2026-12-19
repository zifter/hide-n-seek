import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "shared",
          environment: "node",
          include: ["test/shared/**/*.test.ts", "test/client/**/*.test.ts", "test/scripts/**/*.test.ts", "test/engine/**/*.test.ts"],
        },
      },
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: { DEV: "1", DEV_ORIGINS: "http://localhost:5173", BOTS_ENABLED: "1", DEV_TOOLS: "1" },
              ratelimits: { CREATE_LIMITER: { namespace_id: "1001", simple: { limit: 10_000, period: 60 } } },
            },
          }),
        ],
        test: {
          name: "worker",
          include: ["test/worker/**/*.test.ts"],
        },
      },
    ],
  },
});
