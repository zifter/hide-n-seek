// Shipped compiled levels by id. Every room plays DEFAULT_LEVEL (the redesigned grandma's house)
// unless a dev or test asks for another one (default-grandma-house). The MVP gray-box house (`HOUSE`)
// is only the engine's map for tests that create rooms without a level.
import type { GameMap } from "../map";
import { compileLevel } from "./compile";
import { KITCHEN_PILOT } from "./kitchen-pilot";
import { KITCHEN_PILOT_STAMP } from "./kitchen-pilot.stamp";
import { GRANDMA_HOUSE } from "./house";
import { GRANDMA_HOUSE_STAMP } from "./house.stamp";
import { HALT } from "./halt";
import { HALT_STAMP } from "./halt.stamp";
import type { ContractStamp } from "./hash";
import type { LevelDef, TierId } from "./types";

/** `dressed: false` = gray-box only (the art pipeline does not cover the level yet). */
export const LEVELS: Readonly<Record<string, { def: LevelDef; stamp: ContractStamp; dressed: boolean }>> = {
  "kitchen-pilot": { def: KITCHEN_PILOT, stamp: KITCHEN_PILOT_STAMP, dressed: true },
  // The redesigned house (redesign-house-level): dressed with the art pack; furniture the art does not
  // cover yet is drawn as its collision boxes (default-grandma-house D2; needs list in
  // openspec/changes/redesign-house-level/art-needs.md).
  "grandma-house": { def: GRANDMA_HOUSE, stamp: GRANDMA_HOUSE_STAMP, dressed: true },
  // The Branch-Line Halt (add-halt-s-tier): private, reachable only by the dev `?level=halt`
  // parameter until map choice (add-map-choice) offers it; gray-box until its art pack lands.
  halt: { def: HALT, stamp: HALT_STAMP, dressed: false },
};

/** The level every room plays by default, in production and in dev (default-grandma-house). */
export const DEFAULT_LEVEL = "grandma-house";

export function isLevelId(id: unknown): id is string {
  return typeof id === "string" && Object.hasOwn(LEVELS, id);
}

const cache = new Map<string, GameMap>();

/**
 * The map for a room: the compiled level for the tier. A room view without a level (a room stored
 * before default-grandma-house) shows the default level too: there is no gray-box fallback.
 */
export function mapFor(levelId: string | undefined, tier: string | undefined = "S"): GameMap {
  if (!levelId || !isLevelId(levelId)) levelId = DEFAULT_LEVEL;
  const t = (["S", "M", "L", "LG"].includes(tier) ? tier : "S") as TierId;
  const key = `${levelId}|${t}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = compileLevel(LEVELS[levelId]!.def, t)));
  return m;
}
