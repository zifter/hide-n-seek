// A caught bot as a ghost (spec bot-players, ghost bots). It rests in the middle of the house; now and then it goes to an
// object near the cat and pranks, whatever mice are around there.
import { BOT_TUNING, PRANK } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import { wayTo, type PrankTarget } from "../../shared/pranks";

/** What a ghost bot goes by. Ghosts see everybody. */
export interface GhostView {
  now: number;
  self: Vec3;
  cat: Vec3 | null;
  /** Mice in play. */
  mice: readonly Vec3[];
  /** What could be pranked now if a ghost was there. */
  targets: readonly PrankTarget[];
  /** When the room's last prank was. */
  last: number | null;
}

/** It leaves for its object this long before its rest is over, ms. */
const AHEAD_MS = 6000;
/** Near enough to its place, m. */
const THERE = 0.3;

const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class GhostBrain {
  private goal: { id: string; at: Vec3 } | null = null;
  private next: number | null = null;

  constructor(private readonly random: () => number) {}

  /** Where it flies (null: to its resting place), and whether it pranks now. */
  think(v: GhostView): { to: Vec3 | null; prank: boolean } {
    this.next ??= this.rest(v.now);
    if (v.now < this.next - AHEAD_MS || !v.cat) return { to: null, prank: false };
    const cat = v.cat;
    // The cat has gone on, or somebody else was quicker.
    if (this.goal && (apart(this.goal.at, cat) > BOT_TUNING.prankNear * 1.6 || !v.targets.some((t) => t.id === this.goal!.id))) this.goal = null;
    this.goal ??= this.choose(v.targets, cat);
    if (!this.goal) return { to: null, prank: false };
    const to = hoverAt(this.goal.at, v.mice);
    const prank = v.now >= this.next && apart(v.self, to) < THERE && (v.last === null || v.now - v.last >= BOT_TUNING.prankBreakMs);
    return { to, prank };
  }

  /** It has pranked. */
  done(now: number): void {
    this.goal = null;
    this.next = this.rest(now);
  }

  private rest(now: number): number {
    const [least, most] = BOT_TUNING.prankRestMs;
    return now + least + this.random() * (most - least);
  }

  private choose(targets: readonly PrankTarget[], cat: Vec3): { id: string; at: Vec3 } | null {
    const near = targets.filter((t) => wayTo(t, cat) <= BOT_TUNING.prankNear);
    const t = near[Math.floor(this.random() * near.length)];
    return t ? { id: t.id, at: [...t.at].sort((a, b) => apart(a, cat) - apart(b, cat))[0]! } : null;
  }
}

/** A place in reach of `at` that is away from every mouse: above it, or to a side. */
export function hoverAt(at: Vec3, mice: readonly Vec3[]): Vec3 {
  const up = BOT_TUNING.prankAbove;
  const places: Vec3[] = [[at[0], at[1] + up, at[2]]];
  for (let i = 0; i < 8; i++) places.push([at[0] + Math.sin((i * Math.PI) / 4) * up, at[1] + up, at[2] + Math.cos((i * Math.PI) / 4) * up]);
  places.push([at[0], at[1] + PRANK.range * 0.95, at[2]]);
  const room = (p: Vec3) => Math.min(Infinity, ...mice.map((m) => apart(m, p)));
  return places.find((p) => room(p) >= BOT_TUNING.prankApart) ?? places.sort((a, b) => room(b) - room(a))[0]!;
}
