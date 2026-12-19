// Room state (design D9). `RoomState` is persisted as one JSON value, written only when it
// changes. Positions, cheese pieces, prank objects and other volatile data live in `Volatile`
// (memory + the 5 s checkpoint), never in RoomState.
import type { ItemKind, Posture, PropKind } from "./constants";
import type { Vec3 } from "./map";

export type Phase = "lobby" | "hiding" | "seeking" | "results";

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
}

export type HiderStatus = "in" | "caught" | "forfeited";

export interface DisguiseState {
  prop: PropKind;
  /** Map prop instance the disguise copies. */
  source: string;
  since: number;
  yaw: number;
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
}

export interface Results {
  roundId: number;
  outcome: Outcome;
  endedAt: number;
  seekingMs: number;
  delivered: number;
  entries: ResultEntry[];
  coins: number; // participation coins given to each participant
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
