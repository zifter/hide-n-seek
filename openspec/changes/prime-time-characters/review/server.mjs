import { execFileSync } from "node:child_process";
import { createServer } from "vite";
const server = await createServer({
  configFile: false,
  server: { hmr: false, port: 5208, host: "127.0.0.1", strictPort: true },
  plugins: [
    {
      name: "pinned-character-baseline",
      resolveId(id) {
        if (id === "/src/client/art/baseline.ts" || id === "/src/client/game/baseline-net.ts") return process.cwd() + id;
      },
      load(id) {
        if (id.endsWith("/src/client/art/baseline.ts"))
          return execFileSync("git", ["show", "a2cf39e:src/client/art/characters.ts"], { encoding: "utf8" }).replaceAll(
            '"../game/net"',
            '"/src/client/game/baseline-net.ts"',
          );
        if (id.endsWith("/src/client/game/baseline-net.ts")) return execFileSync("git", ["show", "a2cf39e:src/client/game/net.ts"], { encoding: "utf8" });
      },
    },
  ],
});
await server.listen();
