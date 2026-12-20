import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/worker/index";
import { createRoom, ORIGIN } from "./helpers";

const post = (path: string, body?: unknown, origin: string | null = ORIGIN) =>
  exports.default.fetch(`${ORIGIN}${path}`, { method: "POST", headers: { ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });

describe("worker routing (game-hosting)", () => {
  it("POST /api/rooms creates a room with a code and a host ticket", async () => {
    const r = await createRoom();
    expect(r.code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(r.hostTicket.length).toBeGreaterThan(10);
    const l = await post("/api/rooms/lookup", { code: r.code.toLowerCase() });
    // With BOTS_ENABLED (the test bindings), rooms with friends play the bot level too (add-solo-bots D11).
    expect(await l.json()).toEqual({ exists: true, phase: "lobby", playerCount: 0, takenColors: [], level: "kitchen-pilot" });
  });

  it("lookup of a missing room says it does not exist", async () => {
    const l = await post("/api/rooms/lookup", { code: "ZZZZ" });
    expect(await l.json()).toMatchObject({ exists: false });
  });

  it("GET on API paths is 405 and creates nothing", async () => {
    for (const p of ["/api/rooms", "/api/rooms/lookup"]) {
      const res = await exports.default.fetch(`${ORIGIN}${p}`, { headers: { Origin: ORIGIN } });
      expect(res.status).toBe(405);
    }
  });

  it("403 on a missing or foreign Origin for the API and the WebSocket", async () => {
    expect((await post("/api/rooms", undefined, null)).status).toBe(403);
    expect((await post("/api/rooms/lookup", { code: "ABCD" }, "https://evil.example")).status).toBe(403);
    const ws = await exports.default.fetch(`${ORIGIN}/ws/ABCD`, { headers: { Upgrade: "websocket", Origin: "https://evil.example" } });
    expect(ws.status).toBe(403);
    const none = await exports.default.fetch(`${ORIGIN}/ws/ABCD`, { headers: { Upgrade: "websocket" } });
    expect(none.status).toBe(403);
  });

  it("a different GAME_HOST changes the accepted Origin", async () => {
    const e = { ...env, GAME_HOST: "hide.example.dev", DEV: undefined };
    const req = (origin: string) => new Request(`https://hide.example.dev/api/rooms/lookup`, { method: "POST", headers: { Origin: origin }, body: JSON.stringify({ code: "ABCD" }) });
    expect((await worker.fetch(req("https://hide.example.dev"), e)).status).toBe(200);
    expect((await worker.fetch(req(ORIGIN), e)).status).toBe(403);
  });

  it("deep links serve the client; other unknown paths are 404", async () => {
    expect((await exports.default.fetch(`${ORIGIN}/wp-admin`)).status).toBe(404);
    expect((await exports.default.fetch(`${ORIGIN}/abcde`)).status).toBe(404);
  });

  it("the room-creation rate limit answers 429 and creates no room", async () => {
    let created = 0;
    const e = {
      ...env,
      CREATE_LIMITER: { limit: async () => ({ success: false }) },
      ROOMS: new Proxy(env.ROOMS, { get: (t, k) => (k === "get" ? (...a: unknown[]) => (created++, (t.get as (...x: unknown[]) => unknown)(...a)) : Reflect.get(t, k)) }),
    } as unknown as typeof env;
    const res = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } }), e);
    expect(res.status).toBe(429);
    expect(created).toBe(0);
  });
});
