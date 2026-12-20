import { BUILD } from "../shared/build";
import { BOTS, ROOM } from "../shared/constants";
import { DEFAULT_LEVEL, isLevelId, LEVELS, RANDOM_LEVEL } from "../shared/level/levels";
import { checkBotLevel } from "./bot-level";
import type { RoomSetup } from "../shared/state";
import type { CreateOptions } from "./engine";
import { DEEP_LINK_PATH, generateRoomCode, normalizeRoomCode } from "../shared/roomCode";
import type { Env } from "./env";
import { originAllowed } from "./origin";
import { randomToken } from "./room";

export { Room } from "./room";

const WS_PATH = /^\/ws\/([A-Za-z]{4})$/;
const API_CREATE = "/api/rooms";
const API_LOOKUP = "/api/rooms/lookup";
const API_FEATURES = "/api/features";
const DEV_TIMINGS = /^\/api\/dev\/timings\/([A-Za-z]{4})$/;
const DEV_BOTS = /^\/api\/dev\/bots\/([A-Za-z]{4})$/;

/** Parses the optional solo / dev bot room body: `{ solo: { role, bots, difficulty } }`. */
export function parseSolo(body: unknown): RoomSetup | null | "bad" {
  if (!body || typeof body !== "object") return null;
  const solo = (body as { solo?: unknown }).solo;
  if (solo === undefined) return null;
  if (!solo || typeof solo !== "object") return "bad";
  const o = solo as Record<string, unknown>;
  const role = o.role === "seeker" || o.role === "mouse" || o.role === "turns" ? o.role : null;
  const bots = typeof o.bots === "number" && Number.isInteger(o.bots) && o.bots >= 1 && o.bots <= BOTS.maxBots ? o.bots : null;
  const difficulty = o.difficulty === undefined ? "normal" : o.difficulty === "easy" || o.difficulty === "normal" || o.difficulty === "hard" ? o.difficulty : null;
  if (!role || bots === null || !difficulty) return "bad";
  return { role, bots, difficulty, start: true };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** Rate limiter interface (the Workers Rate Limiting binding, or a test double). */
export interface CreateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: unknown = null;
  if ((request.headers.get("Content-Type") ?? "").includes("application/json")) {
    try {
      body = await request.json();
    } catch {
      return json({ error: "bad_request" }, 400);
    }
  }
  const solo = parseSolo(body);
  if (solo === "bad") return json({ error: "bad_request" }, 400);
  const limiter = env.CREATE_LIMITER as CreateLimiter | undefined;
  if (limiter) {
    const key = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success } = await limiter.limit({ key });
    if (!success) return json({ error: "rate_limited" }, 429);
  }
  const opts: CreateOptions = {};
  // Every room plays a shipped level, never the gray-box MVP map. A friend room starts on the
  // default house and its host picks the map in the lobby; only a development Worker (DEV) honours a
  // level named in the body (the dev `?level=` parameter). A solo room may name a public map or
  // "random" (add-map-choice D2).
  const b = (body ?? {}) as { level?: unknown; features?: unknown };
  const dev = env.DEV === "1" || env.DEV === "true";
  opts.level = dev && isLevelId(b.level) ? b.level : DEFAULT_LEVEL;
  if (solo) {
    if (env.BOTS_ENABLED !== "1") return json({ error: "bots_unavailable" }, 403);
    const choosable = (id: string) => !!LEVELS[id] && (LEVELS[id]!.public || dev);
    const features = Array.isArray(b.features) ? b.features.filter((f): f is string => typeof f === "string").slice(0, 16) : [];
    const supported = (id: string) => LEVELS[id]!.features.every((f) => features.includes(f));
    const ready = async (id: string) => {
      const check = await checkBotLevel(id);
      if (!check.ok) console.error(`bots disabled on ${id}: level contract check failed: ${check.reason}`);
      return check.ok;
    };
    // No level: the default house. A level this Worker does not offer (a private map in production,
    // an unknown id) is refused with its id, never silently swapped for another game (review of #23).
    if (b.level !== undefined && b.level !== RANDOM_LEVEL && (typeof b.level !== "string" || !choosable(b.level))) {
      return json({ error: "unknown_level", ...(typeof b.level === "string" ? { level: b.level.slice(0, 32) } : {}) }, 404);
    }
    const want = b.level === undefined ? DEFAULT_LEVEL : (b.level as string);
    if (want === RANDOM_LEVEL) {
      // «Random» plays only among the maps bots can play here and this client can draw.
      const pool: string[] = [];
      for (const id of Object.keys(LEVELS).sort()) if (choosable(id) && supported(id) && (await ready(id))) pool.push(id);
      if (!pool.length) return json({ error: "bots_unavailable" }, 503);
      opts.level = pool.includes(DEFAULT_LEVEL) ? DEFAULT_LEVEL : pool[0]!;
      opts.nextLevel = RANDOM_LEVEL;
    } else {
      if (!supported(want)) return json({ error: "client_update", level: want }, 409);
      if (!(await ready(want))) return json({ error: "bots_unavailable", level: want }, 503);
      opts.level = want;
    }
    opts.setup = solo;
    // The stress harness (add-halt-s-tier 3.2): a development Worker may force the tier of a solo
    // room (`?tier=S` in the dev client), so 10 players can play tier S on a reference phone.
    const tier = (body as { tier?: unknown } | null)?.tier;
    if (dev && (tier === "S" || tier === "M" || tier === "L" || tier === "LG")) opts.devTier = tier;
  }
  for (let i = 0; i < ROOM.createRetries; i++) {
    const code = generateRoomCode();
    const ticket = randomToken();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (await stub.create(code, ticket, opts)) return json({ code, hostTicket: ticket });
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

    if (path === API_FEATURES && request.method === "GET") {
      // Bots, and the public maps bots can play here (the solo panel's map control).
      const dev = env.DEV === "1" || env.DEV === "true";
      const botMaps: string[] = [];
      if (env.BOTS_ENABLED === "1") for (const id of Object.keys(LEVELS).sort()) if ((LEVELS[id]!.public || dev) && (await checkBotLevel(id)).ok) botMaps.push(id);
      // The deployed build (build-version-refresh): the title screen reloads once when it differs.
      return json({ bots: botMaps.length > 0, botMaps, build: BUILD });
    }

    const dev = DEV_TIMINGS.exec(path);
    if (dev && request.method === "GET") {
      // Dev-only tick timings (add-solo-bots 1.5); absent unless DEV_TOOLS is set (never in production).
      if (env.DEV_TOOLS !== "1") return new Response("Not found", { status: 404 });
      const code = normalizeRoomCode(dev[1]!);
      if (!code) return new Response("Not found", { status: 404 });
      return json(await env.ROOMS.get(env.ROOMS.idFromName(code)).timings());
    }

    const devBots = DEV_BOTS.exec(path);
    if (devBots && request.method === "GET") {
      // Dev-only bot debug overlay data (add-solo-bots 5.2); absent unless DEV_TOOLS is set.
      if (env.DEV_TOOLS !== "1") return new Response("Not found", { status: 404 });
      const code = normalizeRoomCode(devBots[1]!);
      if (!code) return new Response("Not found", { status: 404 });
      return json(await env.ROOMS.get(env.ROOMS.idFromName(code)).botDebug());
    }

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
