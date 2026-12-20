// Room state (design D9). `RoomState` is persisted as one JSON value, written only when it
// changes. Positions, cheese pieces, prank objects and other volatile data live in `Volatile`
// (memory + the 5 s checkpoint), never in RoomState.
import type { ItemKind, Posture, PropKind } from "./constants";
import type { Vec3 } from "./map";

export type Phase = "lobby" | "hiding" | "seeking" | "results";

export type BotDifficulty = "easy" | "normal" | "hard";

/** A server-side bot player (add-solo-bots D1): never holds a token, never host, never in grace. */
export interface BotInfo {
  difficulty: BotDifficulty;
  /** Localized on the client: `bot.name.N`. */
  nameKey: string;
  /**
   * A human who joined the full room mid-round reserved this bot's place (D11): the bot plays and
   * scores to the round end, then leaves. Released when that human's grace expires first.
   */
  reservedBy?: string;
}

export type SeekerMode = "rotate" | "me" | "notMe";

/** Host bot settings (setBots, setSeekerMode, nextRound { settings }); absent fields stay as they are. */
export interface BotSettings {
  /** Wanted number of bots; the room fills only the free places up to 10 players. */
  bots?: number;
  difficulty?: BotDifficulty;
  seekerMode?: SeekerMode;
  botsSeek?: boolean;
  /**
   * `nextRound` only (add-map-choice, review of PR #23): the map for this round, a level id or
   * "random", checked against the roster these settings make, in the same all-or-nothing change.
   */
  level?: string;
}

export interface PlayerRec {
  id: string;
  name: string;
  color: number;
  joinSeq: number;
  tokenHash: string;
  epoch: number;
  connected: boolean;
  /** Grace deadline while disconnected. */
  graceUntil: number | null;
  score: number;
  wallet: number;
  seekerTurns: number;
  /** Items reserved (already paid) for the next round. */
  reservations: { item: ItemKind; paid: number }[];
  /** Last accepted position written on disconnect (D4). */
  lastPos: Vec3 | null;
  lastYaw: number;
  lastPosture: Posture;
  lastPosAt: number | null;
  /** Set for bots (absent for humans and in rooms stored before bots). */
  bot?: BotInfo;
  /** Map features the player's client declared on its last join or rejoin (add-map-choice D2); none when absent. */
  features?: string[];
}

export type HiderStatus = "in" | "caught" | "forfeited";

export interface DisguiseState {
  prop: PropKind;
  /** Map prop instance the disguise copies. */
  source: string;
  since: number;
  yaw: number;
  /** Variant of the copied prop (rich-house-art D7); absent on the MVP map. */
  variant?: string;
  /** Per-disguise flaw seed (add-solo-bots D3), from the round seed. */
  flaw?: number;
}

export interface HiderRound {
  status: HiderStatus;
  at: number | null; // catch or forfeit time
  charges: number;
  cap: number;
  nextChargeAt: number | null;
  disguise: DisguiseState | null;
  changingUntil: number;
  /** Pending cheese points (staged until the round ends). */
  cheesePts: number;
  /** Caught while carrying cheese (or within 1 s of a drop). */
  caughtWithCheese: boolean;
}

export interface Delivery {
  piece: string;
  courier: string;
  at: number;
}

export interface SeekerItems {
  mousetrap: number;
  popper: number;
  used: { mousetrap: number; popper: number };
  spent: number;
}

export interface RoundState {
  id: number;
  seed: number;
  seekerId: string;
  /** Hiders by player id, in join order. */
  hiders: Record<string, HiderRound>;
  hiderOrder: string[];
  /** Players present at round start who sat out (in grace) or joined late: restricted spectators. */
  spectators: string[];
  startedAt: number;
  seekingAt: number;
  seekingMs: number;
  /** Chosen cheese spot ids (set when seeking starts), one per piece. */
  cheeseSpots: string[];
  deliveries: Delivery[];
  catches: { id: string; at: number; carrier: boolean }[];
  items: SeekerItems;
  /** Level tier compiled for the round (redesign-house-level D4); absent on the MVP map. */
  tier?: string;
}

export type Outcome =
  | "seeker" // all hiders caught or out, at least one caught
  | "hiders" // seeking deadline with a hider in play
  | "cheese" // all pieces delivered
  | "none" // every hider forfeited before any catch
  | "abandoned" // seeker's grace expired
  | "cold"; // cold abort after a restart with a stale checkpoint

export interface ResultEntry {
  id: string;
  name: string;
  role: "seeker" | "hider" | "spectator";
  status?: HiderStatus;
  at?: number | null; // seconds into seeking for caught/forfeited
  points: number;
  cheese: number; // deliveries by this player
  /** Per-round counters for awards (redesign-game-ui D18); absent on older servers. */
  stats?: { pranks?: number; disguisedMs?: number; swings?: number; hits?: number };
  /** Exact time as a ghost in ms (caught mice; redesign-game-ui D18). */
  ghostMs?: number;
}

export interface Results {
  roundId: number;
  outcome: Outcome;
  endedAt: number;
  seekingMs: number;
  delivered: number;
  entries: ResultEntry[];
  coins: number; // participation coins given to each participant
  /** Actual seeking time in ms, also after an early win (redesign-game-ui D18). */
  elapsedMs?: number;
  /** The finished round's level tier, kept for the results backdrop (default-grandma-house D5). */
  tier?: string;
  /** The counters may be incomplete (a restart during the round). */
  statsPartial?: boolean;
}

export interface RoomState {
  v: 1;
  code: string;
  createdAt: number;
  economy: boolean;
  phase: Phase;
  hostId: string | null;
  ticket: { hash: string; expiresAt: number } | null;
  players: PlayerRec[];
  nextJoinSeq: number;
  roundCounter: number;
  round: RoundState | null;
  /** Phase deadline for hiding and seeking. */
  phaseEndsAt: number | null;
  results: Results | null;
  emptyExpiresAt: number | null;
  /** Leaders fixed at the last completed rotation (economy surcharge). */
  leaders: string[];
  deleted: boolean;
  /** Level id (compiled levels); absent = the MVP house. The map of the round in play, or of the last one. */
  level?: string;
  /** The map chosen for the next round: a level id or "random" (add-map-choice D2); absent = the default map. */
  nextLevel?: string;
  /**
   * Development Workers only (the stress harness of add-halt-s-tier 3.2): every round plays this
   * tier whatever the player count. Never set in production.
   */
  devTier?: "S" | "M" | "L" | "LG";
  /** The map the last round started on (Random avoids it when another map is eligible). */
  lastLevel?: string;
  /** Large rounds (9-10 players) played per map, for that map's own L/LG alternation. */
  largeRounds?: Record<string, number>;
  /** The map draw: mulberry32 from `seed`, advanced `draws` times; `draws` grows only when a round start commits. */
  mapRng?: { seed: number; draws: number };
  /** Seeker choice (add-solo-bots D9); absent = rotate. */
  seekerMode?: SeekerMode;
  /** Bots join the seeker rotation (host toggle, default off). */
  botsSeek?: boolean;
  /** The room's one bot difficulty (D6); absent = normal. */
  botDifficulty?: BotDifficulty;
  /** Created by "Play solo" (the results screen offers "Change settings"). */
  solo?: boolean;
  /** Dev and solo setup applied when the creator joins (add-solo-bots D12). */
  setup?: RoomSetup | null;
}

export type SoloRole = "seeker" | "mouse" | "turns";

/** Seeker mode and bot rotation for a solo role (D9, solo-play). */
export function soloSeekerMode(role: SoloRole): { seekerMode: SeekerMode; botsSeek: boolean } {
  return role === "seeker" ? { seekerMode: "me", botsSeek: false } : role === "mouse" ? { seekerMode: "notMe", botsSeek: true } : { seekerMode: "rotate", botsSeek: true };
}

/** Room setup stored at creation and applied in one turn when the creator joins. */
export interface RoomSetup {
  bots: number;
  difficulty: BotDifficulty;
  /** The creator's role: always the seeker, never the seeker, or take turns with the bots. */
  role: SoloRole;
  /** Start the round at once (solo). */
  start: boolean;
}

export function newRoomState(code: string, now: number, ticketHash: string | null, economy = true, ticketMs = 120_000): RoomState {
  return {
    v: 1,
    code,
    createdAt: now,
    economy,
    phase: "lobby",
    hostId: null,
    ticket: ticketHash ? { hash: ticketHash, expiresAt: now + ticketMs } : null,
    players: [],
    nextJoinSeq: 1,
    roundCounter: 0,
    round: null,
    phaseEndsAt: null,
    results: null,
    emptyExpiresAt: null,
    leaders: [],
    deleted: false,
  };
}

export function isActive(phase: Phase): phase is "hiding" | "seeking" {
  return phase === "hiding" || phase === "seeking";
}

export function player(state: RoomState, id: string): PlayerRec | undefined {
  return state.players.find((p) => p.id === id);
}

export type RoleView = "seeker" | "hider" | "ghost" | "spectator" | "none";

/** The role of a player in the current round, for views and permissions. */
export function roleOf(state: RoomState, id: string): RoleView {
  const r = state.round;
  if (!r || !isActive(state.phase)) return "none";
  if (r.seekerId === id) return "seeker";
  const h = r.hiders[id];
  if (h) return h.status === "in" ? "hider" : h.status === "caught" ? "ghost" : "none";
  return "spectator";
}

export function hidersInPlay(state: RoomState): string[] {
  const r = state.round;
  if (!r) return [];
  return r.hiderOrder.filter((id) => r.hiders[id]?.status === "in");
}

export function connectedPlayers(state: RoomState): PlayerRec[] {
  return state.players.filter((p) => p.connected);
}

export function isBot(p: PlayerRec): boolean {
  return !!p.bot;
}

/** Bots whose place a waiting human reserved (D11). */
export function reservationCount(state: RoomState): number {
  return state.players.filter((p) => p.bot?.reservedBy).length;
}

/** Players that take one of the 10 places: every record except the bots a waiting human will replace. */
export function activeCount(state: RoomState): number {
  return state.players.length - reservationCount(state);
}

/** Connected humans (bots are always "connected" and are excluded). */
export function connectedHumans(state: RoomState): PlayerRec[] {
  return state.players.filter((p) => p.connected && !p.bot);
}
