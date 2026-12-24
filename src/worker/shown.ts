// What the snapshots have shown of the mice lately: a swing of the hand net is judged by that (spec seeker-tagging). A client
// draws everybody a little in the past, between two snapshots, so this does the same with the same snapshots.
import type { Vec3 } from "../shared/geom";
import type { Player } from "./engine";

export interface Sighting {
  pos: Vec3;
  /** The object it looked like, and how that was turned; null as a mouse. */
  mask: { slot: string; turn: number } | null;
}

/** Longer than any swing looks back, ms. */
const KEEP_MS = 600;

export class Shown {
  private snaps: { at: number; mice: Map<string, Sighting> }[] = [];

  /** A snapshot goes out with these mice in it. */
  note(mice: readonly Player[], now: number): void {
    this.snaps.push({ at: now, mice: new Map(mice.map((h) => [h.id, sighting(h)])) });
    while (this.snaps[0]!.at < now - KEEP_MS) this.snaps.shift();
  }

  /** How a screen had this mouse that drew the server time `time`; as it is now where no snapshot tells. */
  at(h: Player, time: number): Sighting {
    const i = this.snaps.findIndex((s) => s.at >= time);
    const b = this.snaps.at(i)?.mice.get(h.id);
    const a = i > 0 ? this.snaps[i - 1]!.mice.get(h.id) : undefined;
    if (!a || !b) return b ?? sighting(h);
    const k = (time - this.snaps[i - 1]!.at) / (this.snaps[i]!.at - this.snaps[i - 1]!.at);
    return { pos: a.pos.map((v, j) => v + (b.pos[j]! - v) * k) as Vec3, mask: k < 1 ? a.mask : b.mask };
  }

  clear(): void {
    this.snaps = [];
  }
}

const sighting = (h: Player): Sighting => ({ pos: [...h.pos] as Vec3, mask: h.mask && { slot: h.mask.slot, turn: h.mask.turn } });
