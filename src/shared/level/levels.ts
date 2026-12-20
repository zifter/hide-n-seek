// Shipped compiled levels by id. The MVP house stays the default map (version 1) until the
// redesigned level passes its validator and playtests (redesign-house-level migration plan).
import { HOUSE, type GameMap } from "../map";
import { compileLevel } from "./compile";
import { KITCHEN_PILOT } from "./kitchen-pilot";
import { KITCHEN_PILOT_STAMP } from "./kitchen-pilot.stamp";
import { GRANDMA_HOUSE } from "./house";
import { GRANDMA_HOUSE_STAMP } from "./house.stamp";
import type { ContractStamp } from "./hash";
import type { LevelDef, TierId } from "./types";

/** `dressed: false` = gray-box only (the art pipeline does not cover the level yet). */
export const LEVELS: Readonly<Record<string, { def: LevelDef; stamp: ContractStamp; dressed: boolean }>> = {
  "kitchen-pilot": { def: KITCHEN_PILOT, stamp: KITCHEN_PILOT_STAMP, dressed: true },
  // The redesigned house, tier S built (redesign-house-level 4.1, 2.2): gray-box with placeholder
  // boxes until the art covers its rooms (needs list in openspec/changes/redesign-house-level/art-needs.md).
  "grandma-house": { def: GRANDMA_HOUSE, stamp: GRANDMA_HOUSE_STAMP, dressed: false },
};

export function isLevelId(id: unknown): id is string {
  return typeof id === "string" && Object.hasOwn(LEVELS, id);
}

const cache = new Map<string, GameMap>();

/** The map for a room: the compiled level for the tier, or the MVP house. */
export function mapFor(levelId: string | undefined, tier: string | undefined = "S"): GameMap {
  if (!levelId || !isLevelId(levelId)) return HOUSE;
  const t = (["S", "M", "L", "LG"].includes(tier) ? tier : "S") as TierId;
  const key = `${levelId}|${t}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = compileLevel(LEVELS[levelId]!.def, t)));
  return m;
}
