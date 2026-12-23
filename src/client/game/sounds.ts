// The sounds of a round: steps, jumps and landings of every body on screen, the net, a caught mouse,
// and the countdown ticks. World sounds are heard from the camera: quieter with distance, to one
// side, and muffled when something solid is in between. Steps carry only a short way, so they tell
// what is close and never where someone hides: a mouse that sits still makes no sound.
import { wrapAngle, type Box, type Vec3 } from "../../shared/geom";
import { HOP_SOUND } from "../../shared/constants";
import { lineOfSight } from "../../shared/los";
import type { Phase, Role } from "../../shared/protocol";
import type { Cue, CueAt } from "../ui/feedback";

/** How far a sound carries, m. A light cord is heard in the whole house (spec lights-out). */
const RANGE = { stepMouse: 4, stepCat: 8, jump: HOP_SOUND.jump, land: HOP_SOUND.land, thud: HOP_SOUND.land, swing: 10, squeak: 12, catch: 12, poof: 10, mask: 5, cord: 32, fuse: 60, creak: 60, cageOpen: 60, cageShut: 14, snap: 14, set: 6, toss: 8, netShot: 18, netHit: 16, pop: 18, echo: 40, echoPass: 8, echoFound: 30 } as const;
export type WorldCue = keyof typeof RANGE;
/** Loudness left when something solid is between the sound and the ear. */
const MUFFLED = 0.4;
/** The echo goes through walls, and so does its sound; the whole house hears the cage creak. */
const THROUGH: ReadonlySet<WorldCue> = new Set(["echo", "echoPass", "echoFound", "creak", "cageOpen"]);
/** Ground covered by one step, m. */
const STRIDE = { mouse: 0.5, cat: 0.85 } as const;
/** Slower than this a body is only shuffling, m/s. */
const STEP_MIN_SPEED = 0.6;

export interface Ear {
  pos: Vec3;
  yaw: number;
}

/** Loudness and side of a sound at `pos` for a listener, or null when it does not carry that far. */
export function heard(ear: Ear, pos: Vec3, range: number, boxes: readonly Box[]): { gain: number; pan: number } | null {
  const dx = pos[0] - ear.pos[0];
  const dy = pos[1] - ear.pos[1];
  const dz = pos[2] - ear.pos[2];
  const d = Math.hypot(dx, dy, dz);
  if (d >= range) return null;
  const near = 1 - d / range;
  // Sounds start a little above the floor, so a rug edge or a step does not muffle them.
  const open = d < 0.5 || lineOfSight(ear.pos, [pos[0], pos[1] + 0.2, pos[2]], boxes);
  // The side fades in with distance: something at the listener's own feet is in the middle.
  const side = Math.sin(wrapAngle(Math.atan2(dx, dz) - ear.yaw)) * Math.min(1, Math.hypot(dx, dz) / 1.5);
  return { gain: near * near * (open ? 1 : MUFFLED), pan: side * 0.8 };
}

interface Walker {
  pos: Vec3;
  travelled: number;
  air: boolean;
}

export class RoundSounds {
  ear: Ear | null = null;
  private walkers = new Map<string, Walker>();
  private lastTick = -1;

  constructor(
    private readonly cue: (name: Cue, at?: CueAt) => void,
    public boxes: readonly Box[],
    private readonly random: () => number = Math.random,
  ) {}

  /** A sound in the world at `pos`. */
  at(name: WorldCue, pos: Vec3, gain = 1): void {
    if (!this.ear) return;
    const h = heard(this.ear, pos, RANGE[name], THROUGH.has(name) ? [] : this.boxes);
    if (h) this.cue(name, { gain: h.gain * gain, pan: h.pan, pitch: 0.92 + this.random() * 0.16 });
  }

  /**
   * Follows a body drawn at `pos` this frame and plays its steps, take-offs and landings. A disguised
   * mouse is an object: it slides without a sound and lands with a knock.
   */
  body(id: string, kind: "mouse" | "cat" | "object", pos: Vec3, speed: number, air: boolean, own = false): void {
    const w = this.walkers.get(id);
    if (!w) {
      this.walkers.set(id, { pos: [pos[0], pos[1], pos[2]], travelled: 0, air });
      return;
    }
    const moved = Math.hypot(pos[0] - w.pos[0], pos[2] - w.pos[2]);
    w.pos = [pos[0], pos[1], pos[2]];
    // The player's own feet stay in the background.
    const gain = own ? 0.45 : 1;
    if (air !== w.air) {
      w.air = air;
      w.travelled = 0;
      this.at(air ? "jump" : kind === "object" ? "thud" : "land", pos, gain * (kind === "cat" ? 1.2 : 0.7));
      return;
    }
    // A jump in position (a spawn, a correction) is not walking.
    if (air || kind === "object" || speed < STEP_MIN_SPEED || moved > 0.6) return;
    w.travelled += moved;
    if (w.travelled < STRIDE[kind]) return;
    w.travelled %= STRIDE[kind];
    this.at(kind === "cat" ? "stepCat" : "stepMouse", pos, gain);
  }

  /** Forgets a body that is no longer drawn, so it does not land or step when it comes back. */
  forget(id: string): void {
    this.walkers.delete(id);
  }

  /** The last seconds tick with the timer on screen: 5 of hiding, 10 of seeking (its red digits). */
  countdown(phase: Phase, role: Role, secondsLeft: number): void {
    const last = phase === "hiding" ? 5 : phase === "seeking" && role !== "spectator" && role !== "none" ? 10 : 0;
    if (secondsLeft === this.lastTick) return;
    this.lastTick = secondsLeft;
    if (secondsLeft >= 1 && secondsLeft <= last) this.cue("tick");
  }

  /** A new round, or no round. */
  reset(): void {
    this.walkers.clear();
    this.lastTick = -1;
    this.ear = null;
  }
}
