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
} as const;
