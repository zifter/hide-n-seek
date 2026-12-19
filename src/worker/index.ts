import { ROOM } from "../shared/constants";
import { DEEP_LINK_PATH, generateRoomCode, normalizeRoomCode } from "../shared/roomCode";
import type { Env } from "./env";
import { originAllowed } from "./origin";
import { randomToken } from "./room";

export { Room } from "./room";

const WS_PATH = /^\/ws\/([A-Za-z]{4})$/;
const API_CREATE = "/api/rooms";
const API_LOOKUP = "/api/rooms/lookup";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** Rate limiter interface (the Workers Rate Limiting binding, or a test double). */
export interface CreateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

async function createRoom(request: Request, env: Env): Promise<Response> {
  const limiter = env.CREATE_LIMITER as CreateLimiter | undefined;
  if (limiter) {
    const key = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success } = await limiter.limit({ key });
    if (!success) return json({ error: "rate_limited" }, 429);
  }
  for (let i = 0; i < ROOM.createRetries; i++) {
    const code = generateRoomCode();
    const ticket = randomToken();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (await stub.create(code, ticket)) return json({ code, hostTicket: ticket });
  }
  return json({ error: "no_code" }, 503);
}

async function lookupRoom(request: Request, env: Env): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const raw = (body as { code?: unknown } | null)?.code;
  const code = typeof raw === "string" ? normalizeRoomCode(raw) : null;
  if (!code) return json({ exists: false, phase: null, playerCount: 0, takenColors: [] });
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  return json(await stub.lookup());
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === API_CREATE || path === API_LOOKUP) {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
      if (!originAllowed(request, env)) return new Response("Forbidden", { status: 403 });
      return path === API_CREATE ? createRoom(request, env) : lookupRoom(request, env);
    }

    const ws = WS_PATH.exec(path);
    if (ws) {
      if (!originAllowed(request, env)) return new Response("Forbidden", { status: 403 });
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      const code = normalizeRoomCode(ws[1]!);
      if (!code) return new Response("Not found", { status: 404 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }

    if (DEEP_LINK_PATH.test(path) && (request.method === "GET" || request.method === "HEAD")) {
      // Room deep link: serve the client entry; the client reads the code from the path.
      const res = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "no-cache");
      return new Response(res.body, { status: res.status, headers });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
