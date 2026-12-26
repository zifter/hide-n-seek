import { ROOM } from "../shared/constants";
import { parseChoice, parseSolo } from "../shared/protocol";
import { deepLinkLetters, generateRoomCode, normalizeRoomCode } from "../shared/roomCode";
import type { Env } from "./env";
import { originAllowed } from "./origin";
import { randomToken } from "./room";

export { Room } from "./room";

const API_FEATURES = "/api/features";
const API_CREATE = "/api/rooms";
const API_LOOKUP = "/api/rooms/lookup";
const WS_PATH = /^\/ws\/([A-Za-z]{4})$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A 404 may be a file of a build that is still being rolled out: nobody may keep the answer. */
const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** The client entry, for an address that is not a file. */
async function clientEntry(request: Request, env: Env, status?: number): Promise<Response> {
  const res = await env.ASSETS.fetch(new Request(new URL("/", request.url), request));
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", status ? "no-store" : "no-cache");
  return new Response(res.body, { status: status ?? res.status, headers });
}

/** Creates a room (spec game-hosting): `{ solo? }`, or `{ mode?, rules? }` for friends, in, `{ code, hostTicket }` out. */
async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: unknown = null;
  if ((request.headers.get("Content-Type") ?? "").includes("application/json")) {
    try {
      body = await request.json();
    } catch {
      return json({ error: "bad_request" }, 400);
    }
  }
  const rawSolo = (body as { solo?: unknown } | null)?.solo;
  const solo = rawSolo === undefined ? null : parseSolo(rawSolo);
  if (rawSolo !== undefined && !solo) return json({ error: "bad_request" }, 400);
  if (solo && env.BOTS_ENABLED !== "1") return json({ error: "bots_unavailable" }, 403);
  if (env.CREATE_LIMITER) {
    const { success } = await env.CREATE_LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
    if (!success) return json({ error: "rate_limited" }, 429);
  }
  for (let i = 0; i < ROOM.createRetries; i++) {
    const code = generateRoomCode();
    const ticket = randomToken();
    if (await env.ROOMS.get(env.ROOMS.idFromName(code)).create(code, ticket, solo, solo ? {} : parseChoice(body))) return json({ code, hostTicket: ticket });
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
  return json(await env.ROOMS.get(env.ROOMS.idFromName(code)).lookup());
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === API_FEATURES && request.method === "GET") return json({ bots: env.BOTS_ENABLED === "1" });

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
      if (!code) return notFound();
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }

    if (request.method === "GET" || request.method === "HEAD") {
      // Room deep link: the client reads the code from the path.
      if (deepLinkLetters(path)) return clientEntry(request, env);
      // Somebody who opened an unknown address sees the game, which says so; a file that is missing stays a plain 404.
      if (request.headers.get("Accept")?.includes("text/html")) return clientEntry(request, env, 404);
    }
    return notFound();
  },
} satisfies ExportedHandler<Env>;
