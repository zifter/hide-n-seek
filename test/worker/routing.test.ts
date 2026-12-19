import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("worker routing (slice)", () => {
  it("returns 404 for unknown paths", async () => {
    const res = await exports.default.fetch("https://nooks.zifter.dev/wp-admin");
    expect(res.status).toBe(404);
  });

  it("rejects a WebSocket upgrade from a foreign origin", async () => {
    const res = await exports.default.fetch("https://nooks.zifter.dev/ws/ABCD", {
      headers: { Upgrade: "websocket", Origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });

  it("accepts a WebSocket upgrade from the game origin", async () => {
    const res = await exports.default.fetch("https://nooks.zifter.dev/ws/ABCD", {
      headers: { Upgrade: "websocket", Origin: "https://nooks.zifter.dev" },
    });
    expect(res.status).toBe(101);
    res.webSocket?.accept();
    res.webSocket?.close();
  });
});
