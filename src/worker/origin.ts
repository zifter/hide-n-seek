import type { Env } from "./env";

/** The set of origins the Worker accepts for the room API and WebSocket (design D14). */
export function allowedOrigins(env: Pick<Env, "GAME_HOST" | "DEV" | "DEV_ORIGINS">): Set<string> {
  const set = new Set<string>([`https://${env.GAME_HOST}`]);
  if (env.DEV === "1" || env.DEV === "true") {
    for (const o of (env.DEV_ORIGINS ?? "").split(",")) {
      const trimmed = o.trim().replace(/\/+$/, "");
      if (trimmed) set.add(trimmed);
    }
  }
  return set;
}

/** True if the request carries an Origin header equal to one of the allowed origins. */
export function originAllowed(request: Request, env: Pick<Env, "GAME_HOST" | "DEV" | "DEV_ORIGINS">): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  return allowedOrigins(env).has(origin);
}
