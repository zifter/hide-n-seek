import { BUILD } from "../shared/build";
import { BOTS, ROOM } from "../shared/constants";
import { stampMatches } from "../shared/level/hash";
import { LEVELS, isLevelId } from "../shared/level/levels";
import { structuralChecks } from "../shared/level/validate";
import { KITCHEN_PILOT_LIMITS } from "../shared/level/kitchen-pilot";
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

/** The level bots run on in the pilot (solo rooms play the kitchen). */
// Not exported: the Workers runtime treats every export of the entry module as a handler.
const BOT_LEVEL = "kitchen-pilot";

/**
 * Bots run only on level data that passed the contract in CI (add-solo-bots D4): at the first room
 * that needs bots, the Worker recomputes the level and physics hashes of what it bundled, compares
 * them with the committed stamp, and runs the cheap structural checks. Cached per isolate.
 */
let botLevelCheck: Promise<{ ok: boolean; reason?: string }> | null = null;
export function checkBotLevel(levelId = BOT_LEVEL): Promise<{ ok: boolean; reason?: string }> {
  botLevelCheck ??= (async () => {
    const l = LEVELS[levelId];
    if (!l) return { ok: false, reason: `unknown level ${levelId}` };
    const stamp = await stampMatches(l.def, l.stamp);
    if (!stamp.ok) return stamp;
    const issues = structuralChecks(l.def, KITCHEN_PILOT_LIMITS);
    return issues.length ? { ok: false, reason: `${issues.length} structural issue(s): ${issues[0]!.message}` } : { ok: true };
  })();
  return botLevelCheck;
}

/** Tests only: forget the cached check. */
export function resetBotLevelCheck(): void {
  botLevelCheck = null;
}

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
  const lv = (body as { level?: unknown } | null)?.level;
  if (solo) {
    if (env.BOTS_ENABLED !== "1") return json({ error: "bots_unavailable" }, 403);
    const check = await checkBotLevel();
    if (!check.ok) {
      console.error(`bots disabled: level contract check failed: ${check.reason}`);
      return json({ error: "bots_unavailable" }, 503);
    }
    opts.level = isLevelId(lv) ? lv : BOT_LEVEL;
    opts.setup = solo;
  } else if (env.BOTS_ENABLED === "1" && (await checkBotLevel()).ok) {
    // With bots on, rooms with friends play the bot level too, so the host can add bots (D11).
    opts.level = isLevelId(lv) ? lv : BOT_LEVEL;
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
      const bots = env.BOTS_ENABLED === "1" && (await checkBotLevel()).ok;
      // The deployed build (build-version-refresh): the title screen reloads once when it differs.
      return json({ bots, build: BUILD });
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
