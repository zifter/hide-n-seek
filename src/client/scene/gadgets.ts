// How the mousetrap and the popper move (OpenSpec room-economy): the names of their nodes and pure poses, for
// whoever draws them. All in the frame of the model as `placeModel` stands it: a turn t about x is
// Quaternion.RotationAxis(Vector3.Right(), t) times the turn the instance already has, and a size
// multiplies the scaling it has (one side of that is negative: the files are mirrored). assets/blender/gadgets.py makes them.

/** Origin on the floor under the hinge; +z is the side it snaps to. Nodes: base, hoop, pedal. */
export const MOUSETRAP = "house/mousetrap";
/** Origin in the middle of its round foot, `ball` over the floor in every pose. Nodes: tube, lid, confetti. */
export const POPPER = "house/popper";

/** The hoop turns this far about x from armed to snapped, in this time; then it bounces a little, s. */
export const TRAP = { turn: Math.PI, snap: 0.11, bounce: 0.34, pedal: 0.008 } as const;
/** `lie` is the greatest tilt at which its rim is still over the floor. The paper is in the air for `air` seconds. */
export const POP = { ball: 0.065, lie: 1.5, air: 1.4, lid: 0.7 } as const;

export interface TrapPose {
  /** The turn of `hoop` about x, radians. */
  hoop: number;
  /** Added to the height of `pedal`, m. */
  pedal: number;
}

/** A trap `t` seconds after it snapped; before that (t <= 0) it is armed. `calm`: reduced motion. */
export function trapPose(t: number, calm = false): TrapPose {
  if (t <= 0) return { hoop: 0, pedal: 0 };
  if (calm || t >= TRAP.snap + TRAP.bounce) return { hoop: TRAP.turn, pedal: -TRAP.pedal };
  if (t < TRAP.snap) return { hoop: TRAP.turn * (t / TRAP.snap) ** 2, pedal: -TRAP.pedal };
  const k = (t - TRAP.snap) / TRAP.bounce;
  return { hoop: TRAP.turn - 0.32 * Math.abs(Math.sin(k * 2 * Math.PI)) * (1 - k) ** 2, pedal: -TRAP.pedal };
}

/** The tilt of a popper that landed `t` seconds ago and pops at `fuse`: it lies, gets up by itself and rocks to a stop. */
export function popperTilt(t: number, fuse: number, calm = false): number {
  if (calm) return 0;
  const k = Math.min(1, Math.max(0, t / (fuse * 0.9)));
  if (k < 0.3) return POP.lie;
  const s = (k - 0.3) / 0.7;
  return POP.lie * Math.cos(s * 2.5 * Math.PI) * (1 - s) ** 2;
}

export interface PopPose {
  /** Added to the place of `lid`, its turn about x and its size; null when it is gone. */
  lid: { up: number; aside: number; turn: number; size: number } | null;
  /** The size of `confetti`, and how far it has sunk, m; null while and when there is none. */
  confetti: { size: number; fall: number } | null;
}

/** A popper `t` seconds after it popped. No flash; with `calm` the paper just hangs there and shrinks away. */
export function popPose(t: number, calm = false): PopPose {
  if (t < 0) return { lid: { up: 0, aside: 0, turn: 0, size: 1 }, confetti: null };
  if (t >= POP.air) return { lid: null, confetti: null };
  const leave = 1 - Math.max(0, (t - POP.air * 0.7) / (POP.air * 0.3)) ** 2;
  if (calm) return { lid: null, confetti: { size: 0.8 * leave, fall: 0 } };
  const open = 1 - Math.exp(-t / 0.09);
  const k = t / POP.lid;
  return {
    lid: k < 1 ? { up: 1.9 * t - 2.6 * t * t, aside: 0.55 * t, turn: 9 * t, size: Math.min(1, (1 - k) * 4) } : null,
    confetti: { size: Math.max(0.02, open) * leave, fall: 0.11 * t * t },
  };
}
