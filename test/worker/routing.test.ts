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
    for (const path of ["/HMLT.", "/HMLT/", "/HMLT%C2%BB"]) expect((await worker.fetch(new Request(`https://nooks.zifter.dev${path}`), { ...env, ASSETS })).status, path).toBe(200);
  });

  it("shows the game to somebody who opens an unknown address, still as a 404, and not in place of a missing file", async () => {
    const ASSETS = { fetch: async () => new Response("the game") } as unknown as Fetcher;
    const get = (path: string, accept: string) => worker.fetch(new Request(`https://nooks.zifter.dev${path}`, { headers: { Accept: accept } }), { ...env, ASSETS });
    const page = await get("/no/such/page", "text/html,application/xhtml+xml,*/*;q=0.8");
    expect([page.status, await page.text(), page.headers.get("Cache-Control")]).toEqual([404, "the game", "no-store"]);
    const file = await get("/build/index-abc.js", "*/*");
    expect([file.status, await file.text()]).toEqual([404, "Not found"]);
  });
});
