// Movement upload throttle (realtime-sync): at most 10 per second, only when the state changed
// or a resync was requested (then at once).
import { MOVE } from "../../shared/constants";

export class Uploader {
  private lastAt = -Infinity;
  private lastKey = "";
  private forced = false;

  constructor(private readonly intervalMs: number = MOVE.uploadIntervalMs) {}

  /** Request an immediate full-state send (resync). */
  force(): void {
    this.forced = true;
  }

  /** Returns true if a message should be sent now for this state key. */
  shouldSend(now: number, key: string): boolean {
    if (this.forced) {
      this.forced = false;
      this.lastAt = now;
      this.lastKey = key;
      return true;
    }
    if (key === this.lastKey) return false;
    if (now - this.lastAt < this.intervalMs) return false;
    this.lastAt = now;
    this.lastKey = key;
    return true;
  }
}

/** Rounded movement key: centimeters and centiradians. */
export function moveKey(p: readonly number[], yaw: number, pitch: number, posture: number): string {
  return `${p.map((x) => Math.round(x * 100)).join(",")}|${Math.round(yaw * 100)}|${Math.round(pitch * 100)}|${posture}`;
}
