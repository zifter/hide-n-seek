// Catch replay buffer (redesign-game-ui D17): the last 2.5 s of what this client already drew, for
// this seat and round only, with the permission each sample was drawn under and the source
// snapshot times, so a replay never interpolates across a gap and never shows more than the
// player was allowed to see. No server data, no messages.
import type { Vec3 } from "../../shared/map";
import type { Posture } from "../../shared/constants";

export interface EntitySample {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  posture: Posture;
  /** Exactly the look that was drawn: a disguised hider is its prop, never the mouse underneath. */
  prop: string;
  propYaw: number;
  variant: string;
  carrying: boolean;
  /** Server times of the snapshots the pose was interpolated between, and whether it was held. */
  srcA: number;
  srcB: number;
  held: boolean;
}

export interface ReplayFrame {
  /** Local time, ms. */
  t: number;
  role: string;
  phase: string;
  /** This client's own camera (the cat's first-person view is not an avatar). */
  cam: { x: number; y: number; z: number; yaw: number; pitch: number };
  ents: EntitySample[];
  /** Local events this frame: own net swing, cheese events received. */
  events: string[];
}

export const REPLAY = {
  windowMs: 2500,
  sampleMs: 50,
  maxBytes: 32 * 1024,
  /** Approximate bytes per entity sample, for the memory cap. */
  bytesPerEntity: 48,
  maxSourceGapMs: 150,
  maxLocalGapMs: 100,
  minContinuousMs: 400,
} as const;

export class ReplayBuffer {
  private key: string | null = null;
  private frames: ReplayFrame[] = [];
  private frozen: ReplayFrame[] | null = null;

  /** The seat and round this buffer belongs to; a different key clears it. */
  begin(seat: string, roundId: number | null): void {
    const k = roundId === null ? null : `${seat}:${roundId}`;
    if (k !== this.key) {
      this.key = k;
      this.frames = [];
      this.frozen = null;
    }
  }

  /** Rejoin, seat change, round start or role `none`. */
  clear(): void {
    this.key = null;
    this.frames = [];
    this.frozen = null;
  }

  get size(): number {
    return this.frames.length;
  }

  bytes(frames: ReplayFrame[] = this.frames): number {
    return frames.reduce((a, f) => a + (f.ents.length + 1) * REPLAY.bytesPerEntity, 0);
  }

  /** Records a frame if the sample interval has passed; restricted spectators never record. */
  record(f: ReplayFrame): void {
    if (this.key === null || this.frozen || f.role === "spectator" || f.role === "none") return;
    const last = this.frames[this.frames.length - 1];
    if (last && f.t - last.t < REPLAY.sampleMs) return;
    this.frames.push(f);
    while (this.frames.length && (f.t - this.frames[0]!.t > REPLAY.windowMs || this.bytes() > REPLAY.maxBytes)) this.frames.shift();
  }

  /** Freezes a copy when results arrive, before the game disposes avatars. */
  freeze(): ReplayFrame[] {
    this.frozen ??= this.frames.map((f) => ({ ...f, ents: f.ents.map((e) => ({ ...e })), events: [...f.events] }));
    return this.frozen;
  }

  snapshot(): ReplayFrame[] {
    return this.frozen ?? this.frames;
  }
}

/** A frame is continuous after `prev` if no avatar was held, no source gap is too wide, and the local step is small. */
export function continuous(prev: ReplayFrame | undefined, f: ReplayFrame): boolean {
  if (prev && f.t - prev.t > REPLAY.maxLocalGapMs) return false;
  for (const e of f.ents) if (e.held || e.srcB - e.srcA > REPLAY.maxSourceGapMs) return false;
  return true;
}

/**
 * The last `ms` of continuous data ending at `endT` (or the newest frame), cut at the latest break.
 * Null when less than 0.4 s of continuous data is there.
 */
export function continuousTail(frames: ReplayFrame[], ms: number, endT?: number): ReplayFrame[] | null {
  const end = endT ?? frames[frames.length - 1]?.t;
  if (end === undefined) return null;
  const inWindow = frames.filter((f) => f.t <= end && f.t >= end - ms);
  let start = 0;
  for (let i = 0; i < inWindow.length; i++) if (!continuous(inWindow[i - 1], inWindow[i]!)) start = continuous(undefined, inWindow[i]!) ? i : i + 1;
  const tail = inWindow.slice(start);
  if (tail.length < 2 || tail[tail.length - 1]!.t - tail[0]!.t < REPLAY.minContinuousMs) return null;
  return tail;
}

/** Pose of entity `id` at local time `t` within a continuous tail (linear between frames). */
export function poseAt(tail: ReplayFrame[], id: string, t: number): EntitySample | null {
  let a: ReplayFrame | undefined;
  let b: ReplayFrame | undefined;
  for (const f of tail) {
    if (f.t <= t) a = f;
    if (f.t >= t) {
      b = f;
      break;
    }
  }
  a ??= b;
  b ??= a;
  const ea = a?.ents.find((e) => e.id === id);
  const eb = b?.ents.find((e) => e.id === id) ?? ea;
  if (!ea || !eb || !a || !b) return null;
  const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  return { ...eb, x: ea.x + (eb.x - ea.x) * k, y: ea.y + (eb.y - ea.y) * k, z: ea.z + (eb.z - ea.z) * k };
}

/** Broadcast camera for a catch (D17): beside the midpoint of cat and mouse, looking at it. */
export function catchCamera(cat: Vec3, mouse: Vec3, drift: number): { pos: Vec3; target: Vec3 } {
  const mid: Vec3 = [(cat[0] + mouse[0]) / 2, (cat[1] + mouse[1]) / 2 + 0.3, (cat[2] + mouse[2]) / 2];
  const a = Math.atan2(mouse[2] - cat[2], mouse[0] - cat[0]) + Math.PI / 2 + drift;
  return { pos: [mid[0] + Math.cos(a) * 2.2, mid[1] + 1.4, mid[2] + Math.sin(a) * 2.2], target: mid };
}

/** Delivery camera (D17): 1.5 m behind the courier along its approach to the hole, 0.8 m up. */
export function deliveryCamera(courier: Vec3, hole: Vec3): { pos: Vec3; target: Vec3 } {
  const dx = hole[0] - courier[0];
  const dz = hole[2] - courier[2];
  const len = Math.hypot(dx, dz) || 1;
  return { pos: [courier[0] - (dx / len) * 1.5, courier[1] + 0.8, courier[2] - (dz / len) * 1.5], target: [hole[0], hole[1] + 0.2, hole[2]] };
}
