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
  /** Seekers: facing (radians), as drawn on screen. */
  yaw?: number;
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

/**
 * An observable clue (D3 "other clues"): a prank on an object in view at the time of the prank, a
 * visible crumb, a cheese spot seen empty after it was seen occupied, or a change of the HUD's
 * delivered counter (no position).
 */
export interface Clue {
  kind: "prank" | "crumb" | "cheeseGone" | "delivered";
  pos: Vec3 | null;
  at: number;
}

export type SelfRole = "seeker" | "hider" | "ghost" | "spectator" | "none";

export interface SelfView {
  role: SelfRole;
  pos: Vec3;
  yaw: number;
  /** Camera pitch (radians, negative looks down); seekers tilt toward what they chase. */
  pitch?: number;
  posture: Posture;
  carrying: boolean;
  disguised: PropKind | null;
  charges: number;
  swingReadyAt: number;
  heldUntil: number;
  prankReadyAt: number;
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
  /** Clues observed since the last brain step. */
  clues: Clue[];
  /** Map knowledge: objects a ghost can prank (doors, lamps, props). */
  prankTargets: readonly Vec3[];
}

/** What a brain wants this tick. The driver plans and walks; actions become client messages. */
export interface BrainOutput {
  /** Where to go (null: stay). */
  goal: Vec3 | null;
  /** Facing when standing still (radians). */
  face?: number;
  /** Camera pitch (radians); absent keeps the current one. */
  pitch?: number;
  /** Carrier routing (no jumps). */
  carrier?: boolean;
  /** Jump in place this tick (a seeker checking a high spot swings at the top of a jump). */
  jump?: boolean;
  actions: BotAction[];
}

export type BotAction =
  | { t: "swingStart"; yaw: number }
  | { t: "disguise" }
  | { t: "undisguise" }
  | { t: "takeStart"; piece: string }
  | { t: "takeCommit" }
  | { t: "takeCancel" }
  | { t: "dropCheese" }
  | { t: "prank" };

export interface BrainContext {
  difficulty: BotDifficultyRow;
  rng: () => number;
  /** Room blackboard of hiding-spot claims (D3 "team chat"): spot id -> bot id. */
  claims: Map<string, string>;
  botId: string;
}
