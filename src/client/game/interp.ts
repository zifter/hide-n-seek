// Remote players between snapshots (spec realtime-sync, smooth remote movement): each is drawn a
// fixed delay in the past, interpolated between the two snapshots around that time. A late snapshot
// holds the last known pose for up to 250 ms instead of guessing far ahead.
import type { PropState } from "../../shared/disguise";
import type { Vec3 } from "../../shared/geom";
import { wrapAngle } from "../../shared/geom";

/** How far in the past remote players are drawn, ms (a bit more than one snapshot interval). */
export const INTERP_DELAY_MS = 120;
/** Longest a pose is held without a newer snapshot before the player counts as gone, ms. */
export const HOLD_MS = 250;

interface Sample {
  t: number;
  pos: Vec3;
  yaw: number;
  air: boolean;
  prop: PropState | null;
}

export interface Pose {
  pos: Vec3;
  yaw: number;
  air: boolean;
  /** The object a disguised mouse looks like at that time. */
  prop: PropState | null;
  /** Horizontal speed, m/s. */
  speed: number;
}

export class Track {
  private samples: Sample[] = [];
  lastSeen = 0;
  private missed = false;

  push(t: number, pos: Vec3, yaw: number, air: boolean, prop: PropState | null = null): void {
    const last = this.samples[this.samples.length - 1];
    if (last && t <= last.t) return;
    // Out of sight for a while (far off in a dark room): it comes back where it is now, not gliding there.
    if (last && this.missed && t - last.t > HOLD_MS + INTERP_DELAY_MS) this.samples = [];
    this.missed = false;
    this.samples.push({ t, pos, yaw, air, prop });
    if (this.samples.length > 20) this.samples.shift();
    this.lastSeen = t;
  }

  /** A snapshot came without this player. */
  lost(): void {
    this.missed = true;
  }

  /** Jumps straight to a pose (a teleport, a new round). */
  reset(t: number, pos: Vec3, yaw: number, prop: PropState | null = null): void {
    this.samples = [{ t, pos, yaw, air: false, prop }];
    this.lastSeen = t;
  }

  /** The newest thing known, ahead of what is drawn. */
  latest(): { pos: Vec3; prop: PropState | null } | null {
    return this.samples[this.samples.length - 1] ?? null;
  }

  /** The pose at server time `t` (already delayed by the caller). */
  at(t: number): Pose | null {
    const s = this.samples;
    if (!s.length) return null;
    if (t <= s[0]!.t) return { pos: s[0]!.pos, yaw: s[0]!.yaw, air: s[0]!.air, prop: s[0]!.prop, speed: 0 };
    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1]!;
      const b = s[i]!;
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t || 1);
        const pos: Vec3 = [a.pos[0] + (b.pos[0] - a.pos[0]) * k, a.pos[1] + (b.pos[1] - a.pos[1]) * k, a.pos[2] + (b.pos[2] - a.pos[2]) * k];
        const speed = Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) / ((b.t - a.t) / 1000 || 1);
        let prop = k < 1 ? a.prop : b.prop;
        if (a.prop && b.prop && a.prop.seed === b.prop.seed && a.prop.turn !== b.prop.turn) prop = { ...a.prop, turn: a.prop.turn + wrapAngle(b.prop.turn - a.prop.turn) * k };
        return { pos, yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k, air: b.air, prop, speed };
      }
    }
    const last = s[s.length - 1]!;
    return { pos: last.pos, yaw: last.yaw, air: last.air, prop: last.prop, speed: 0 };
  }

  /** Not updated for longer than the hold time at server time `now`: out of sight. */
  stale(now: number): boolean {
    return now - INTERP_DELAY_MS - this.lastSeen > HOLD_MS;
  }
}

/**
 * A remote swing that started at server time `at`, on a render whose delayed clock shows `shown`:
 * not yet (null), skip it (already over), or the offset into the clip to start from.
 */
export function swingDue(at: number, shown: number, clipMs: number): number | "skip" | null {
  if (shown < at) return null;
  const offset = shown - at;
  return offset < clipMs ? offset : "skip";
}
