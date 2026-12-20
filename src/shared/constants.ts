// Every game constant lives here (openspec config: "Game constants are defined once in the shared
// module"). Times are in milliseconds, distances in meters, angles in degrees unless named *Rad.
// Score values are provisional and tuned after playtests (design D19).

export const PROTOCOL_VERSION = 2;

// ---- Rooms ---------------------------------------------------------------------------------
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

/** Fixed color palette (at least 10). Index is the color id. */
export const PALETTE = [
  0xe6194b, 0x3cb44b, 0xffe119, 0x4363d8, 0xf58231, 0x911eb4, 0x42d4f4, 0xf032e6, 0xbfef45, 0xfabed4, 0x9a6324, 0xffffff,
] as const;

// ---- Rounds --------------------------------------------------------------------------------
export const ROUND = {
  hidingMs: 30_000,
  /**
   * Seeking length by house size (redesign-house-level D4; owner decision 2026-12-19): S for 2-5
   * players in the round, M for 6-8, and L or LG (alternating) for 9-10.
   */
  seekingMsBySize: { S: 120_000, M: 150_000, L: 200_000 } as const,
  checkpointMs: 5_000,
  /** A checkpoint up to this old is used after a cold restart; older aborts the round. */
  checkpointMaxAgeMs: 15_000,
  snapshotIntervalMs: 100,
  /** Attachment position updates per player, at most once per this interval. */
  attachmentIntervalMs: 1_000,
} as const;

/** Seeking length for the players in the round (seeker + hiders): 120 s, 150 s or 200 s by house size. */
export function seekingMsFor(playersInRound: number): number {
  const n = Math.max(2, Math.min(10, Math.floor(playersInRound)));
  return n <= 5 ? ROUND.seekingMsBySize.S : n <= 8 ? ROUND.seekingMsBySize.M : ROUND.seekingMsBySize.L;
}

export const SCORE = {
  /** Survival: 1 point per full sixth of the seeking phase. */
  survivalSixths: 6,
  survivalBonus: 2,
  perCatch: 3,
  allCaughtBonus: 2,
  carrierCatch: 1,
  cheeseCourier: 3,
  cheeseTeam: 1,
} as const;

// ---- Bodies and movement ---------------------------------------------------------------------
export interface BodyDims {
  radius: number;
  height: number;
}

export const BODY = {
  hider: { radius: 0.16, height: 0.36 } satisfies BodyDims,
  seeker: { radius: 0.25, height: 1.0 } satisfies BodyDims,
  ghostRadius: 0.2,
} as const;

export const MOVE = {
  walkSpeed: 3.0,
  gravity: 15,
  jumpSpeed: 4.6,
  stepUp: 0.3,
  ghostSpeed: 6.0,
  /** Server sanity check (design D5). */
  maxCreditMs: 500,
  tolerance: 0.3,
  maxVerticalSpeed: 12,
  verticalTolerance: 0.5,
  /** Client upload cap. */
  uploadIntervalMs: 100,
} as const;

/** Wire values; 1 was "crouching" before remove-crouch and is never sent any more. */
export const Posture = { standing: 0, airborne: 2 } as const;
export type Posture = (typeof Posture)[keyof typeof Posture];

// ---- Net (seeker-tagging, design D6) -----------------------------------------------------------
export const NET = {
  reach: 1.8,
  halfAngleDeg: 45,
  heightMin: -0.2,
  heightMax: 1.0,
  windUpMs: 150,
  swingMs: 250,
  missCooldownMs: 1_000,
  reachTolerance: 0.3,
  angleToleranceDeg: 10,
  /** Net origin height as a fraction of the seeker's current body height (chest). */
  chestFraction: 0.7,
} as const;

// ---- Disguise (hider-disguise, design D15) --------------------------------------------------------
export const PROP_KINDS = ["mug", "slipper", "cactus", "book", "jar"] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** Gray-box prop sizes [x, y, z]. */
export const PROP_SIZE: Record<PropKind, readonly [number, number, number]> = {
  mug: [0.1, 0.12, 0.1],
  slipper: [0.28, 0.08, 0.11],
  cactus: [0.14, 0.3, 0.14],
  book: [0.22, 0.05, 0.16],
  jar: [0.12, 0.18, 0.12],
};

export const DISGUISE = {
  startCharges: 1,
  cap: 1,
  capWithSpare: 2,
  rechargeMs: 60_000,
  maxMs: 45_000,
  speedFactor: 0.4,
  pickRange: 3,
  changeLockMs: 300,
  /** The flaw (client rendering): wobble 150 ms at random 3-7 s intervals, hue +8..12 deg. */
  wobbleMs: 150,
  wobbleMinIntervalMs: 3_000,
  wobbleMaxIntervalMs: 7_000,
  wobbleTiltDeg: 7,
  tintHueMinDeg: 8,
  tintHueMaxDeg: 12,
} as const;

// ---- Ghost pranks (design D16) ---------------------------------------------------------------------
export const PRANK = {
  range: 2,
  ghostCooldownMs: 10_000,
  roomCooldownMs: 3_000,
  fallenResetMs: 20_000,
  propWobbleMs: 800,
  propFallMs: 400,
  doorSwingMs: 1_500,
  lampFlickerMs: 2_000,
  doorSwingDeg: 60,
  wobbleDeg: 12,
} as const;

// ---- Cheese heist (design D17) ---------------------------------------------------------------------
export const CHEESE = {
  pieces: 3,
  spots: 8,
  pickupRange: 0.7,
  holdMs: 1_000,
  /** Commit accepted after this much of the hold (latency slack). */
  minHoldMs: 950,
  takeExpiryMs: 1_500,
  stillness: 0.2,
  carrySpeedFactor: 0.75,
  crumbLifeMs: 8_000,
  crumbIntervalMs: 400,
  returnMs: 20_000,
  holeZone: 0.5,
  minHoleDistance: 8,
  dropDenyMs: 1_000,
} as const;

// ---- Room economy (design D18) -----------------------------------------------------------------------
export const ITEM_KINDS = ["mousetrap", "popper", "spare"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ECONOMY = {
  walletCap: 15,
  participationCoins: 2,
  seekerRoundCap: 10,
  leaderSurcharge: 1.5,
  items: {
    mousetrap: { price: 4, limit: 2, role: "seeker" },
    popper: { price: 5, limit: 1, role: "seeker" },
    spare: { price: 3, limit: 1, role: "hider" },
  } as Record<ItemKind, { price: number; limit: number; role: "seeker" | "hider" }>,
  trapHoldMs: 4_000,
  trapRadius: 0.25,
  trapForward: 0.6,
  trapHoleExclusion: 2,
  trapDisarmsPerGhost: 1,
  popperRange: 10,
  popperFlightMs: 600,
  popperFuseMs: 1_000,
  popperRadius: 5,
  revealMs: 1_000,
} as const;

// ---- Network abuse limits (game-hosting) ---------------------------------------------------------------
export const LIMITS = {
  messagesPerSecond: 30,
  createPerMinute: 10,
  maxMessageBytes: 4096,
  /** One profile change (name or color) per player per this interval: each one is a state write. */
  profileIntervalMs: 2_000,
} as const;

// ---- Client feel -------------------------------------------------------------------------------------------
export const CLIENT = {
  interpDelayMs: 100,
  interpHoldMs: 250,
  reconnectMaxMs: 30_000,
} as const;

// ---- Bots (add-solo-bots D5, D6; playtest-tuned) --------------------------------------------------------
export interface BotDifficultyRow {
  reactionMs: number;
  /** Seeker view range in a lit zone, metres (dark moods halve it). */
  viewRange: number;
  aimErrorDeg: number;
  checkedSpotMemoryMs: number;
  wobbleNotice: number;
  misplacedNoticePerS: number;
  fleeDistance: number;
  calmBeforeCheeseMs: number;
  /**
   * Mouse spot choice (D6): `nearest5` random of the nearest 5, mostly `obvious`; `exposure`
   * weighted by exposure, any quality; `best` best free by exposure and distance, preferring
   * `clever` and `risky`.
   */
  spotChoice: "nearest5" | "exposure" | "best";
  /** Seeker search style: chance to sweep the net at a checked spot (else it only looks), and how long it lingers there. */
  sweepChance: number;
  lingerMs: number;
  /** Seeker search order: obvious spots first, any, or clever spots first. */
  searchOrder: "obvious" | "any" | "clever";
}

export const BOTS = {
  maxBots: 9,
  difficulty: {
    easy: { reactionMs: 900, viewRange: 8, aimErrorDeg: 20, checkedSpotMemoryMs: 20_000, wobbleNotice: 0.1, misplacedNoticePerS: 0.02, fleeDistance: 3, calmBeforeCheeseMs: 40_000, spotChoice: "nearest5", sweepChance: 0.45, lingerMs: 2_000, searchOrder: "obvious" },
    normal: { reactionMs: 500, viewRange: 12, aimErrorDeg: 10, checkedSpotMemoryMs: 45_000, wobbleNotice: 0.35, misplacedNoticePerS: 0.06, fleeDistance: 5, calmBeforeCheeseMs: 25_000, spotChoice: "exposure", sweepChance: 0.8, lingerMs: 1_100, searchOrder: "any" },
    hard: { reactionMs: 250, viewRange: 16, aimErrorDeg: 4, checkedSpotMemoryMs: 90_000, wobbleNotice: 0.7, misplacedNoticePerS: 0.12, fleeDistance: 7, calmBeforeCheeseMs: 12_000, spotChoice: "best", sweepChance: 1, lingerMs: 700, searchOrder: "clever" },
  } as Record<"easy" | "normal" | "hard", BotDifficultyRow>,
  /** D5 caps. */
  astarExpansions: 2_000,
  pathRequestsPerTick: 3,
  pathCacheMs: 2_000,
  losTestsPerTick: 150,
  perceptRefreshMs: 300,
  spotCandidates: 16,
  memory: { spots: 64, tracks: 32, crumbs: 16 },
  stuckMs: 1_500,
  stuckFailures: 3,
  blockedMoveMs: 10_000,
  maxReservations: 3,
  /** D12 throttles: host bot messages share the profile change interval; roster changes per minute. */
  settingIntervalMs: 2_000,
  rosterChangesPerMinute: 10,
  /** Ghost bots (D6, bot-players "Ghost bots"): never within 1 m of a hiding hider for more than 2 s. */
  ghostHiderClearM: 1,
  ghostHiderMaxMs: 2_000,
  /** A ghost pranks near the seeker: it hovers this far from the seeker's last seen place. */
  ghostSeekerDistM: 3,
  /** D3 perception. */
  minProjectedPx: 6,
  referenceHeightPx: 720,
  trackMatchM: 1,
  trackDropMs: 500,
  mouseFreeLookRange: 15,
  /** Seeker first-person camera (matches the client camera). */
  cameraFovDeg: 70,
  eyeFraction: 0.9,
  /** Window cache span around now (D3). */
  wobbleCacheBeforeMs: 100,
  wobbleCacheAfterMs: 300,
  /** A seeker bot treats a prop as misplaced when no original prop is within this distance. */
  misplacedM: 0.3,
} as const;
