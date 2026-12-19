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
}
