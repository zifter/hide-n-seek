import { env, SELF } from "cloudflare:test";
import worker from "../../src/worker/index";
import { describe, expect, it } from "vitest";

describe("Worker routing", () => {
  it("reports bots in features", async () => {
    const res = await SELF.fetch("https://nooks.zifter.dev/api/features");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ bots: true });
  });

  it("returns 404 for unknown paths", async () => {
    const res = await SELF.fetch("https://nooks.zifter.dev/wp-admin");
    expect(res.status).toBe(404);
  });

  it("lets nobody keep a 404 for a file of a build that is still being rolled out", async () => {
    for (const path of ["/build/index-abc.js", "/assets/room/floor.glb"]) {
      const res = await SELF.fetch(`https://nooks.zifter.dev${path}`);
      expect(res.status).toBe(404);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("serves the client entry for a room deep link", async () => {
    // The test runtime has no built client, so the assets binding is a stand-in that echoes the path.
    const ASSETS = { fetch: async (r: Request) => new Response(new URL(r.url).pathname, { headers: { "Cache-Control": "max-age=60" } }) } as unknown as Fetcher;
    const res = await worker.fetch(new Request("https://nooks.zifter.dev/abcd"), { ...env, ASSETS });
    expect(await res.text()).toBe("/");
    expect(res.headers.get("Cache-Control")).toBe("no-cache");
  });
});
