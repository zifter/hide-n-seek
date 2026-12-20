// Map choice and round-start resolution (add-map-choice D2). Pure: the engine passes the entrants,
// the readiness inputs and the room's map draw, and commits the result itself.
import { mulberry32 } from "../rng";
import { DEFAULT_LEVEL, LEVELS, RANDOM_LEVEL } from "./levels";

/** Why a map cannot be chosen or played. */
export type Ineligible = "unknown" | "range" | "client_support" | "bots";
/** Why no map can start the round. */
export type MapRefusal = "no_map_for_players" | "no_map_for_clients" | "no_map_for_bots";

export interface Entrants {
  /** Players who would enter the round (connected humans and bots). */
  players: number;
  /** The features each connected human client declared (none when absent). */
  clientFeatures: readonly (readonly string[] | undefined)[];
  /** Bots would enter the round. */
  bots: boolean;
}

export interface ChoiceEnv {
  /** A development Worker: private maps are playable too. */
  dev: boolean;
  /** The bot contract passed for the map (stamp, structure and source binding). */
  botReady(levelId: string): boolean;
}

/** Why `levelId` cannot be played by these entrants, or null when it can. */
export function ineligible(levelId: string, e: Entrants, env: ChoiceEnv): Ineligible | null {
  const m = LEVELS[levelId];
  if (!m || (!m.public && !env.dev)) return "unknown";
  if (e.players < m.players.min || e.players > m.players.max) return "range";
  if (m.features.length && e.clientFeatures.some((f) => !m.features.every((x) => (f ?? []).includes(x)))) return "client_support";
  if (e.bots && !env.botReady(levelId)) return "bots";
  return null;
}

/** The maps these entrants can play, sorted by id (the order Random draws from). */
export function eligibleMaps(e: Entrants, env: ChoiceEnv): string[] {
  return Object.keys(LEVELS)
    .sort()
    .filter((id) => ineligible(id, e, env) === null);
}

/** The next value of the room's map draw, without advancing it (the commit advances `draws`). */
export function peekMapDraw(rng: { seed: number; draws: number }): number {
  const r = mulberry32(rng.seed);
  for (let i = 0; i < rng.draws; i++) r();
  return r();
}

export type Resolution =
  | {
      ok: true;
      level: string;
      /** The map draw was used (the commit advances `draws`). */
      drew: boolean;
      /** The choice could not be played: the default map plays instead, and why. */
      fallback?: Ineligible;
    }
  | { ok: false; reason: MapRefusal };

/**
 * Resolves the next round's map (D2 steps 2-4): «Random» draws among the eligible maps sorted by id,
 * leaving out the last round's map whenever another one is eligible; a direct choice plays if it is
 * eligible; otherwise the default map plays when it is eligible, and else the round cannot start.
 */
export function resolveMap(
  nextLevel: string | undefined,
  lastLevel: string | undefined,
  e: Entrants,
  env: ChoiceEnv,
  rng: { seed: number; draws: number },
): Resolution {
  const choice = nextLevel ?? DEFAULT_LEVEL;
  if (choice === RANDOM_LEVEL) {
    const all = eligibleMaps(e, env);
    const pool = all.length > 1 && lastLevel && all.includes(lastLevel) ? all.filter((id) => id !== lastLevel) : all;
    if (pool.length) return { ok: true, level: pool[Math.floor(peekMapDraw(rng) * pool.length) % pool.length]!, drew: true };
  } else {
    const why = ineligible(choice, e, env);
    if (why === null) return { ok: true, level: choice, drew: false };
    const def = ineligible(DEFAULT_LEVEL, e, env);
    if (def === null) return { ok: true, level: DEFAULT_LEVEL, drew: false, fallback: why };
    return { ok: false, reason: refusal(def) };
  }
  // Random with nothing eligible: say what keeps the default map out.
  const def = ineligible(DEFAULT_LEVEL, e, env);
  if (def === null) return { ok: true, level: DEFAULT_LEVEL, drew: false };
  return { ok: false, reason: refusal(def) };
}

function refusal(why: Ineligible): MapRefusal {
  return why === "client_support" ? "no_map_for_clients" : why === "bots" ? "no_map_for_bots" : "no_map_for_players";
}
