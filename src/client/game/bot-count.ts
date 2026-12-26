// The number of bots the host is asking for (spec game-rooms, bot setting throttles). The room takes one change of it every
// 2 s and ten a minute, so quick presses add up here: the last number goes out as soon as the room takes it. A start waits
// for the number the host sees, but never without an end: if the room does not take it, the number goes back.
import { BOTS } from "../../shared/constants";
import type { ClientMsg } from "../../shared/protocol";

/** A little more than the room's own interval: a message may be faster on its way than the one before it. */
export const BOT_COUNT_MS = BOTS.settingsIntervalMs + 150;
/** An answer that has not come by then does not come any more. */
export const BOT_ANSWER_MS = 4000;
/** So often a number is asked for in vain: with a start that waits, and without an answer. The first no may be about the 2 s. */
const TRIES = { start: 2, silent: 3 } as const;

export class BotCount {
  /** What the host wants, until the room has it. */
  private wanted: number | null = null;
  /** What the room is set to. */
  private has: number | null = null;
  /** What the room was asked for and has not answered yet; never what it has, for to that it says nothing. */
  private asked: number | null = null;
  private askedAt = -Infinity;
  private failed = 0;
  private timer = 0;
  /** What waits for the bots: the start of a round with them. */
  private then: ClientMsg | null = null;

  constructor(
    private readonly send: (m: ClientMsg) => void,
    /** Whether the room takes settings from me now. */
    private readonly open: () => boolean,
    /** The number went back to what the room has, and a start that waited for it is off. */
    private readonly wentBack: () => void,
  ) {}

  /** What to show: the number asked for at this moment, else what the room has. */
  get now(): number {
    return this.wanted ?? this.has ?? 0;
  }

  /** The start waits for the number that is still on its way. */
  get waits(): boolean {
    return this.then !== null;
  }

  ask(n: number): void {
    this.wanted = n;
    this.next();
  }

  /** Whether `m` has to wait; it is sent once the bots are there. */
  hold(m: ClientMsg): boolean {
    if (this.wanted === null || !this.open()) return false;
    this.then = m;
    return true;
  }

  /** The room says how many bots it is set to. */
  room(bots: number): void {
    this.has = bots;
    if (!this.open()) {
      // A round has begun without waiting: the bots come after it.
      const { wanted } = this;
      this.forget();
      this.wanted = wanted;
      return;
    }
    if (bots === this.asked) {
      this.asked = null;
      this.failed = 0;
    }
    this.next();
  }

  /** The room has said no because of too many changes; true if that was about the bots. */
  refused(): boolean {
    if (this.asked === null) return false;
    this.askedAt = performance.now();
    this.again(false);
    return true;
  }

  forget(): void {
    window.clearTimeout(this.timer);
    this.timer = this.failed = 0;
    this.wanted = this.asked = this.then = null;
  }

  private again(silent: boolean): void {
    this.asked = null;
    this.failed++;
    if ((this.then && (silent || this.failed >= TRIES.start)) || (silent && this.failed >= TRIES.silent)) {
      this.forget();
      this.wentBack();
    } else this.next();
  }

  private next(): void {
    if (this.wanted === null || this.asked !== null || !this.open()) return;
    if (this.wanted === this.has) {
      const { then } = this;
      this.forget();
      if (then) this.send(then);
      return;
    }
    const wait = this.askedAt + BOT_COUNT_MS - performance.now();
    if (wait > 0) return this.after(wait, () => this.next());
    this.asked = this.wanted;
    this.askedAt = performance.now();
    this.after(BOT_ANSWER_MS, () => this.again(true));
    this.send({ t: "settings", bots: this.wanted });
  }

  private after(ms: number, run: () => void): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(run, ms);
  }
}
