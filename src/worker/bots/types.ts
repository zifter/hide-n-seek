// What a bot brain sees and what it may do (spec bot-players). A percept is anonymous: kinds,
// poses and local track numbers, never player ids, roles beyond what shows, or room state.
import type { Vec3 } from "../../shared/geom";
import type { Difficulty, Phase } from "../../shared/protocol";

export interface Observation {
  kind: "mouse" | "cat";
  pos: Vec3;
  /** Where its body faces. */
  yaw: number;
  /** A number this bot gave the thing while it stayed in view; a new one after it was lost. */
  track: number;
}

export interface Percept {
  phase: Phase;
  /** Server time, ms. */
  now: number;
  self: { pos: Vec3; yaw: number; onGround: boolean };
  /** What is on the bot's screen for long enough to react to. */
  seen: Observation[];
  /** Mice left in play (the HUD counter everyone sees). */
  miceLeft: number;
  difficulty: Difficulty;
  /** Hiding spots where a mouse bot can see another mouse, a person's, sitting. */
  taken?: string[];
}

export interface Intent {
  vx: number;
  vz: number;
  jump: boolean;
  yaw: number;
  swing: boolean;
}
