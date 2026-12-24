// The caught player's moment (spec game-ui, catch and ghost moments): a short freeze, then what this
// client itself drew in the last second, seen from the side, then the ghost view. Built only from
// rendered poses; nothing is asked from the server.
import type { Box, Vec3 } from "../../shared/geom";
import { firstHitFraction } from "../../shared/los";
import type { CheesePiece } from "../scene/cheese";
import type { DisguiseLook } from "../scene/disguise";

/** The parts of the moment, ms: ghost controls are live 1.45 s after the catch at the latest. */
export const CATCH_MOMENT = { freeze: 250, replay: 900, tail: 300 } as const;
export const CATCH_MOMENT_MS = CATCH_MOMENT.freeze + CATCH_MOMENT.replay + CATCH_MOMENT.tail;

export interface DrawnPose {
  pos: Vec3;
  yaw: number;
  speed: number;
  air: boolean;
  /** What of a mouse and its disguise was drawn. */
  look: DisguiseLook | null;
}

/** One rendered frame: this player's mouse and whoever else was drawn. */
export interface Shot {
  t: number;
  /** Server time then, for the wobble of an object. */
  now: number;
  me: DrawnPose;
  others: ({ id: string; kind: "mouse" | "cat" } & DrawnPose)[];
  /** The cheese lying about and carried. */
  cheese: CheesePiece[];
}

/** Keeps the last second or so of rendered frames of one role in one round. */
export class ShotRecorder {
  private shots: Shot[] = [];

  add(s: Shot): void {
    this.shots.push(s);
    while (this.shots[0]!.t < s.t - CATCH_MOMENT.replay - 200) this.shots.shift();
  }

  clear(): void {
    this.shots = [];
  }

  /** The recorded frames, handed over once. */
  take(): Shot[] {
    const s = this.shots;
    this.shots = [];
    return s;
  }
}

/**
 * The frame to show `into` ms after the replay began (it ends at the last frame): the newest one that
 * is not later than that. Frames are shown as they were, never blended.
 */
export function shotAt(shots: readonly Shot[], into: number): Shot {
  const want = shots[shots.length - 1]!.t - CATCH_MOMENT.replay + into;
  let best = shots[0]!;
  for (const s of shots) if (s.t <= want) best = s;
  return best;
}

/** A place beside the catch with a clear view of the mouse and, if possible, of the cat. */
export function replayView(mouse: Vec3, cat: Vec3 | null, boxes: readonly Box[]): { eye: Vec3; yaw: number; pitch: number } {
  const target: Vec3 = [mouse[0], mouse[1] + 0.2, mouse[2]];
  const side = cat ? Math.atan2(cat[0] - mouse[0], cat[2] - mouse[2]) + Math.PI / 2 : 0;
  let best = { eye: target, score: -1 };
  for (const height of [0.8, 0.4, 0.1])
    for (let i = 0; i < 8; i++) {
      // Beside the line between the two first, then more and more behind one of them.
      const a = side + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 4;
      const want: Vec3 = [target[0] + Math.sin(a) * 1.9, target[1] + height, target[2] + Math.cos(a) * 1.9];
      const t = firstHitFraction(target, want, boxes);
      const k = t < 1 ? Math.max(0, t - 0.08) : 1;
      const eye = [0, 1, 2].map((j) => target[j]! + (want[j]! - target[j]!) * k) as Vec3;
      const seesCat = !!cat && firstHitFraction(eye, [cat[0], cat[1] + 0.6, cat[2]], boxes) >= 1;
      const score = k + (seesCat ? 0.4 : 0) - i * 0.01 - (0.8 - height) * 0.1;
      if (score > best.score) best = { eye, score };
    }
  const d = [target[0] - best.eye[0], target[1] - best.eye[1], target[2] - best.eye[2]] as const;
  return { eye: best.eye, yaw: Math.atan2(d[0], d[2]), pitch: Math.atan2(-d[1], Math.hypot(d[0], d[2])) };
}
