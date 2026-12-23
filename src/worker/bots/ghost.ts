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

/** It leaves for its object this long before its rest is over, and gives up when it has not pranked this long after leaving, ms. */
const AHEAD_MS = 6000;
const ON_WAY_MS = 16_000;
/** Near enough to its place, m. */
const THERE = 0.3;
/** It may pass a mouse, but this long beside one, ms, makes it leave, until it is this far off, m. */
const BESIDE_MS = 700;
const AWAY = 1.7;

const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far the nearest mouse is. */
const room = (p: Vec3, mice: readonly Vec3[]) => Math.min(Infinity, ...mice.map((m) => apart(m, p)));

export class GhostBrain {
  private goal: { id: string; at: Vec3; since: number } | null = null;
  private next: number | null = null;
  /** Since when a mouse has been near, and whether it is on its way off. */
  private beside: number | null = null;
  private leaving = false;
  /** Where it waits after that, not in the middle of the house: the way there may lead past the mouse again. */
  private waits: Vec3 | null = null;

  /** `inside`: the nearest place where a ghost can be. */
  constructor(
    private readonly random: () => number,
    private readonly inside: (p: Vec3) => Vec3 = (p) => p,
  ) {}

  /** Where it flies (null: to its resting place), and whether it pranks now. */
  think(v: GhostView): { to: Vec3 | null; prank: boolean } {
    this.next ??= this.rest(v.now);
    const off = this.leave(v);
    if (off) return { to: off, prank: false };
    if (v.now < this.next - AHEAD_MS || !v.cat) return { to: this.waits, prank: false };
    const cat = v.cat;
    // It cannot get there, or others always were quicker.
    if (this.goal && v.now - this.goal.since > ON_WAY_MS) this.giveUp(v);
    // The cat has gone on, or somebody else was quicker.
    if (this.goal && (apart(this.goal.at, cat) > BOT_TUNING.prankNear * 1.6 || !v.targets.some((t) => t.id === this.goal!.id))) this.goal = null;
    this.goal ??= this.choose(v.targets, cat, v.now);
    if (!this.goal || v.now < this.next - AHEAD_MS) return { to: this.waits, prank: false };
    this.waits = null;
    const to = hoverAt(this.goal.at, v.mice, this.inside);
    const prank = v.now >= this.next && apart(v.self, to) < THERE && (v.last === null || v.now - v.last >= BOT_TUNING.prankBreakMs);
    return { to, prank };
  }

  /** It has pranked. */
  done(now: number): void {
    this.goal = null;
    this.next = this.rest(now);
  }

  /** The way off a mouse it has been beside for too long; its prank then waits for another time. */
  private leave(v: GhostView): Vec3 | null {
    const near = room(v.self, v.mice);
    if (near >= AWAY || (!this.leaving && near >= BOT_TUNING.prankApart)) {
      this.beside = null;
      this.leaving = false;
      return null;
    }
    this.beside ??= v.now;
    if (!this.leaving && v.now - this.beside < BESIDE_MS) return null;
    if (!this.leaving) this.giveUp(v);
    this.leaving = true;
    const ways: Vec3[] = [[0, 1, 0], [0, -1, 0], ...Array.from({ length: 8 }, (_, i): Vec3 => [Math.sin((i * Math.PI) / 4), 0, Math.cos((i * Math.PI) / 4)])];
    const best = ways.map((d) => this.inside([v.self[0] + d[0], v.self[1] + d[1], v.self[2] + d[2]])).sort((a, b) => room(b, v.mice) - room(a, v.mice))[0]!;
    this.waits = best;
    return best;
  }

  private giveUp(v: GhostView): void {
    this.waits = v.self;
    this.done(v.now);
  }

  private rest(now: number): number {
    const [least, most] = BOT_TUNING.prankRestMs;
    return now + least + this.random() * (most - least);
  }

  private choose(targets: readonly PrankTarget[], cat: Vec3, now: number): { id: string; at: Vec3; since: number } | null {
    const near = targets.filter((t) => wayTo(t, cat) <= BOT_TUNING.prankNear);
    const t = near[Math.floor(this.random() * near.length)];
    return t ? { id: t.id, at: [...t.at].sort((a, b) => apart(a, cat) - apart(b, cat))[0]!, since: now } : null;
  }
}

/** A place in reach of `at` where a ghost can be and that is away from every mouse: above it, or to a side. */
export function hoverAt(at: Vec3, mice: readonly Vec3[], inside: (p: Vec3) => Vec3 = (p) => p): Vec3 {
  const up = BOT_TUNING.prankAbove;
  const places: Vec3[] = [[at[0], at[1] + up, at[2]]];
  for (let i = 0; i < 8; i++) places.push([at[0] + Math.sin((i * Math.PI) / 4) * up, at[1] + up, at[2] + Math.cos((i * Math.PI) / 4) * up]);
  places.push([at[0], at[1] + PRANK.range * 0.95, at[2]]);
  const reached = places.map(inside).filter((p) => apart(p, at) <= PRANK.range);
  return reached.find((p) => room(p, mice) >= BOT_TUNING.prankApart) ?? reached.sort((a, b) => room(b, mice) - room(a, mice))[0] ?? inside(at);
}
