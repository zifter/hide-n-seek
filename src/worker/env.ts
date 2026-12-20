import type { Room } from "./room";

/** Bindings and variables of the Nooks Worker (wrangler.jsonc, .dev.vars). */
export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  /** Workers Static Assets (the built client). */
  ASSETS: Fetcher;
  /** Rate limiter for room creation. Absent in some local setups. */
  CREATE_LIMITER?: RateLimit;
  /** Production hostname, rendered from game.config.json. */
  GAME_HOST: string;
  /** Set to "1" only in .dev.vars; enables DEV_ORIGINS. */
  DEV?: string;
  /** Comma-separated development origins (localhost, LAN, tunnel). */
  DEV_ORIGINS?: string;
  /** "1" enables bots: solo rooms and bots in friends rooms. */
  BOTS_ENABLED?: string;
}
