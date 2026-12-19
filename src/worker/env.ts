import type { Room } from "./room";

/** Bindings and variables of the Nooks Worker (wrangler.jsonc, .dev.vars). */
export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  /** Workers Static Assets (dist/client). */
  ASSETS: Fetcher;
  /** Rate limiter for room creation (design D10). Absent in some local setups. */
  CREATE_LIMITER?: RateLimit;
  /** Production hostname, rendered from game.config.json (design D14). */
  GAME_HOST: string;
  /** Set to "1" only in .dev.vars; enables DEV_ORIGINS. */
  DEV?: string;
  /** Comma-separated development origins (localhost, LAN, tunnel). */
  DEV_ORIGINS?: string;
  /** "1" enables bots: solo rooms and the dev bot room option (add-solo-bots 6.1; off in production). */
  BOTS_ENABLED?: string;
  /** "1" enables dev-only endpoints such as the tick timings (never set in production). */
  DEV_TOOLS?: string;
}
