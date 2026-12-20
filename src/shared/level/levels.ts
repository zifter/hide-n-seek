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

/** A map's tier table (add-map-choice D1): a tier per range of players in the round. */
export interface TierRow {
  min: number;
  max: number;
  /** A fixed tier, or "large": the map's own L/LG alternation by its count of large rounds. */
  tier: TierId | "large";
}

export interface LevelEntry {
  def: LevelDef;
  stamp: ContractStamp;
  /** `dressed: false` = gray-box only (the art pipeline does not cover the level yet). */
  dressed: boolean;
  /** Offered in production (add-map-choice D1); a private map is playable only on a dev Worker. */
  public: boolean;
  /** i18n key of the display name. */
  name: string;
  /** Players in the round the map supports. */
  players: { min: number; max: number };
  tiers: TierRow[];
  /** The tiers "large" rows alternate between, by the map's own `largeRounds` (L first). */
  largeAlternation: TierId[];
  /** Client features the map needs (a client must declare each one to play it). */
  features: string[];
  /** Art pack id (fetched only once the map is settled for a round, D4). */
  artPack: string;
  /** Lobby still. */
  preview: string;
}

const HOUSE_TIERS: TierRow[] = [
  { min: 2, max: 5, tier: "S" },
  { min: 6, max: 8, tier: "M" },
  { min: 9, max: 10, tier: "large" },
];

export const LEVELS: Readonly<Record<string, LevelEntry>> = {
  // The private fixture map (kitchen pilot): never offered in production.
  "kitchen-pilot": {
    def: KITCHEN_PILOT,
    stamp: KITCHEN_PILOT_STAMP,
    dressed: true,
    public: false,
    name: "map.kitchen",
    players: { min: 2, max: 10 },
    tiers: HOUSE_TIERS,
    largeAlternation: ["L", "LG"],
    features: [],
    artPack: "house",
    preview: "/ui/title-800.webp",
  },
  // The redesigned house (redesign-house-level): dressed with the art pack; furniture the art does not
  // cover yet is drawn as its collision boxes (default-grandma-house D2; needs list in
  // openspec/changes/redesign-house-level/art-needs.md).
  "grandma-house": {
    def: GRANDMA_HOUSE,
    stamp: GRANDMA_HOUSE_STAMP,
    dressed: true,
    public: true,
    name: "map.house",
    players: { min: 2, max: 10 },
    tiers: HOUSE_TIERS,
    largeAlternation: ["L", "LG"],
    features: [],
    artPack: "house",
    preview: "/ui/title-800.webp",
  },
  // The Branch-Line Halt (add-halt-s-tier): private (dev Workers only) until its art and playtest
  // are done; gray-box until its art pack lands. Tiers M, L and LG open the same rooms as S until
  // they are built. Clients must support the belt (a client without belt physics would be
  // corrected while riding).
  halt: {
    def: HALT,
    stamp: HALT_STAMP,
    dressed: false,
    public: false,
    name: "map.halt",
    players: { min: 2, max: 10 },
    tiers: HOUSE_TIERS,
    largeAlternation: ["L", "LG"],
    features: ["belt"],
    artPack: "halt",
    preview: "/ui/title-800.webp",
  },
};

/** "random": the server picks the map at each round start (add-map-choice D2). */
export const RANDOM_LEVEL = "random";

/**
 * The tier a map plays for `players` in the round: its table's row, and for a "large" row the
 * map's own alternation by how many large rounds it has played (add-map-choice 1.2).
 */
export function tierFor(levelId: string, players: number, largeRounds = 0): TierId {
  const e = LEVELS[levelId] ?? LEVELS[DEFAULT_LEVEL]!;
  const n = Math.max(e.players.min, Math.min(e.players.max, Math.floor(players)));
  const row = e.tiers.find((r) => n >= r.min && n <= r.max) ?? e.tiers[e.tiers.length - 1]!;
  if (row.tier !== "large") return row.tier;
  const alt = e.largeAlternation.length ? e.largeAlternation : (["L"] as TierId[]);
  return alt[largeRounds % alt.length]!;
}

/** Whether a round with `players` plays a large tier on the map (counts toward its `largeRounds`). */
export function isLargeRound(levelId: string, players: number): boolean {
  const e = LEVELS[levelId] ?? LEVELS[DEFAULT_LEVEL]!;
  return e.tiers.some((r) => r.tier === "large" && players >= r.min && players <= r.max);
}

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
