// Every game constant lives here (openspec config: game constants are defined once in the shared
// module). Times are in milliseconds, distances in meters, angles in degrees unless named *Rad.

/** Wire protocol version; changes whenever messages or the shared movement change. */
export const PROTOCOL_VERSION = 1;

export const ROOM = {
  codeLength: 4,
  /** 24 letters: A-Z without the easily confused I and O. */
  codeAlphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  maxPlayers: 10,
  minPlayersToStart: 2,
  recommendedPlayers: 4,
  nameMaxLength: 16,
  hostTicketMs: 2 * 60_000,
  graceMs: 30_000,
  emptyRoomExpiryMs: 10 * 60_000,
  createRetries: 5,
} as const;

/** Fixed colour palette. Index is the colour id. */
export const PALETTE = [
  0xe6194b, 0x3cb44b, 0xffe119, 0x4363d8, 0xf58231, 0x911eb4, 0x42d4f4, 0xf032e6, 0xbfef45, 0xfabed4, 0x9a6324, 0xffffff,
] as const;

/** A body: a vertical cylinder of `radius` from the feet up to `height` (no crouch). */
export interface BodyDims {
  radius: number;
  height: number;
}

export const BODY = {
  mouse: { radius: 0.16, height: 0.36 } satisfies BodyDims,
  cat: { radius: 0.25, height: 1.0 } satisfies BodyDims,
  ghostRadius: 0.2,
} as const;

export const MOVE = {
  /** Fixed simulation step of the shared movement, s (60 Hz). */
  dt: 1 / 60,
  mouseSpeed: 3.0,
  /** A mouse carrying cheese: 75% speed, no jumping (spec cheese-heist). */
  carrierSpeed: 2.25,
  catSpeed: 3.4,
  gravity: 15,
  /** Jump take-off speed, m/s: about 0.7 m of rise. */
  jumpSpeed: 4.6,
  /** The highest ledge a walking body steps onto without jumping. */
  stepUp: 0.12,
  ghostSpeed: 6.0,
  /** Server sanity check: movement credit after standing still, and slack per update. */
  maxCreditMs: 500,
  tolerance: 0.3,
  maxFallSpeed: 20,
  /** Client upload cap. */
  uploadIntervalMs: 100,
  /** Highest rise above the last ground a jump can reach, with slack (0.705 m in theory). */
  maxRise: 0.8,
} as const;

export const ROUND = {
  hidingMs: 30_000,
  /** Results stay this long before the next round starts by itself in a room with bots (owner rule). */
  resultsWithBotsMs: 6_000,
  snapshotIntervalMs: 100,
  /** Positions are written to storage this often during a round (cold restart recovery). */
  checkpointMs: 5_000,
  checkpointMaxAgeMs: 15_000,
} as const;

/** Seeking length for the players in the round: 100 s for 2-3, 110 s for 4, rising evenly to 210 s for 10. */
export function seekingMsFor(playersInRound: number): number {
  const n = Math.max(2, Math.min(10, Math.floor(playersInRound)));
  if (n <= 3) return 100_000;
  return Math.round(110_000 + ((n - 4) * 100_000) / 6);
}

export const SCORE = {
  /** Survival: 1 point per full sixth of the seeking phase. */
  survivalSixths: 6,
  survivalBonus: 2,
  perCatch: 3,
  allCaughtBonus: 2,
} as const;

/** The net (spec seeker-tagging). */
export const NET = {
  reach: 1.8,
  halfAngleDeg: 45,
  heightMin: -0.2,
  heightMax: 1.0,
  windUpMs: 150,
  swingMs: 250,
  missCooldownMs: 1_000,
  /** Latency tolerance on the server. */
  reachTolerance: 0.3,
  angleToleranceDeg: 10,
  /** Net origin height as a fraction of the cat's height (chest). */
  chestFraction: 0.7,
} as const;

export const BOTS = {
  maxBots: 9,
  defaultBots: 5,
  /** Bots that keep playing the current round after giving their place to a late joiner, at most. */
  maxReserved: 3,
  /** The host may change bot settings once per this interval. */
  settingsIntervalMs: 2_000,
  /** Bot roster changes (adding or removing bots) a room accepts per minute. */
  rosterChangesPerMinute: 10,
} as const;

/** Incoming WebSocket messages per connection per second before it is closed (spec game-hosting). */
export const MESSAGE_RATE_LIMIT = 30;

/** Bot difficulty (spec bot-players): reaction, sight, aim, memory and nerve. */
export const BOT_LEVEL = {
  easy: { reactionMs: 900, viewRange: 6, aimErrorDeg: 22, fleeDistance: 2.5, memory: 2, swingRange: 1.3 },
  normal: { reactionMs: 500, viewRange: 9, aimErrorDeg: 12, fleeDistance: 3.5, memory: 5, swingRange: 1.5 },
  hard: { reactionMs: 300, viewRange: 12, aimErrorDeg: 5, fleeDistance: 4.5, memory: 9, swingRange: 1.6 },
} as const;

/** Half the horizontal field of view of the cat's camera, degrees (the same for every difficulty). */
export const BOT_VIEW_HALF_DEG = 48;
