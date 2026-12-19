// Snapshot interpolation buffer for remote players (realtime-sync "Smooth remote movement").
// Renders remote state at `serverNow - delay`. If no newer snapshot arrives, it holds the last
// known state (never extrapolates) for up to `holdMs`; after that the entity is reported stale.

export interface Sample {
  /** Server time of the snapshot, ms. */
  at: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface InterpolatedState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** True when the newest sample is older than renderTime by more than holdMs. */
  stale: boolean;
}

export const INTERP_DELAY_MS = 100;
export const INTERP_HOLD_MS = 250;
const MAX_SAMPLES = 32;

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class InterpolationBuffer {
  private samples: Sample[] = [];

  constructor(
    readonly delayMs = INTERP_DELAY_MS,
    readonly holdMs = INTERP_HOLD_MS,
  ) {}

  push(s: Sample): void {
    const last = this.samples[this.samples.length - 1];
    if (last && s.at <= last.at) return; // out of order or duplicate
    this.samples.push(s);
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
  }

  /** Drops all samples, e.g. on a teleport or role change. */
  reset(s?: Sample): void {
    this.samples = s ? [s] : [];
  }

  get size(): number {
    return this.samples.length;
  }

  sample(serverNow: number): InterpolatedState | null {
    const n = this.samples.length;
    if (n === 0) return null;
    const t = serverNow - this.delayMs;
    const first = this.samples[0]!;
    if (t <= first.at) return { x: first.x, y: first.y, z: first.z, yaw: first.yaw, stale: false };
    for (let i = n - 1; i > 0; i--) {
      const a = this.samples[i - 1]!;
      const b = this.samples[i]!;
      if (t >= a.at && t <= b.at) {
        const k = (t - a.at) / (b.at - a.at || 1);
        // Keep a couple of older samples for future pairs; drop older ones.
        if (i > 2) this.samples.splice(0, i - 2);
        return {
          x: a.x + (b.x - a.x) * k,
          y: a.y + (b.y - a.y) * k,
          z: a.z + (b.z - a.z) * k,
          yaw: lerpAngle(a.yaw, b.yaw, k),
          stale: false,
        };
      }
    }
    const last = this.samples[n - 1]!;
    return { x: last.x, y: last.y, z: last.z, yaw: last.yaw, stale: t - last.at > this.holdMs };
  }
}
