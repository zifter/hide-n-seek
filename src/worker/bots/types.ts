// Percept and intent types (add-solo-bots D3). Brains import only these types, shared constants,
// the LevelAdapter (map knowledge) and the RNG: never room state, volatile data or views.
import type { BotDifficultyRow, Posture, PropKind } from "../../shared/constants";
import type { Vec3 } from "../../shared/map";

export type ObsKind = "mouse" | "prop" | "seeker" | "cheese";

/** One anonymous observation. `track` is a local number, not a player id. */
export interface Observation {
  track: number;
  kind: ObsKind;
  pos: Vec3;
  posture: Posture;
  carrying: boolean;
  /** Props (real or disguised, indistinguishable): kind and pose. */
  propKind?: PropKind;
  propYaw?: number;
  firstSeenAt: number;
  lastSeenAt: number;
  /** In view at the last refresh. */
  visible: boolean;
}

export interface FlawEvent {
  kind: "wobble";
  track: number;
  at: number;
}

export type SelfRole = "seeker" | "hider" | "ghost" | "spectator" | "none";

export interface SelfView {
  role: SelfRole;
  pos: Vec3;
  yaw: number;
  posture: Posture;
  carrying: boolean;
  disguised: PropKind | null;
  charges: number;
  swingReadyAt: number;
  heldUntil: number;
}

export interface Percept {
  now: number;
  phase: "lobby" | "hiding" | "seeking" | "results";
  phaseEndsAt: number | null;
  hidersLeft: number;
  delivered: number;
  self: SelfView;
  /** Observations past the reaction delay, newest first. */
  observations: Observation[];
  /** Flaw events noticed since the last brain step (before the notice chance). */
  events: FlawEvent[];
  /** Cheese pieces at their home spots that this bot can see (id and position). */
  cheese: { id: string; pos: Vec3 }[];
}

/** What a brain wants this tick. The driver plans and walks; actions become client messages. */
export interface BrainOutput {
  /** Where to go (null: stay). */
  goal: Vec3 | null;
  /** Stop at the goal crouched. */
  crouch: boolean;
  /** Facing when standing still (radians). */
  face?: number;
  /** Carrier routing (no jumps). */
  carrier?: boolean;
  actions: BotAction[];
}

export type BotAction =
  | { t: "swingStart"; yaw: number }
  | { t: "disguise" }
  | { t: "undisguise" }
  | { t: "takeStart"; piece: string }
  | { t: "takeCommit" }
  | { t: "takeCancel" }
  | { t: "dropCheese" };

export interface BrainContext {
  difficulty: BotDifficultyRow;
  rng: () => number;
  /** Room blackboard of hiding-spot claims (D3 "team chat"): spot id -> bot id. */
  claims: Map<string, string>;
  botId: string;
}
