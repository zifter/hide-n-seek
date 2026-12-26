// The number of bots the host is asking for (spec game-rooms, bot setting throttles). The room takes one change of it every
// 2 s and ten a minute, so quick presses add up here: the last number goes out as soon as the room takes it, and is asked for
// until it is there. A start waits for none of this: it takes the number along.
import { BOTS } from "../../shared/constants";
import type { ClientMsg } from "../../shared/protocol";

/** A little more than the room's own interval: a message may be faster on its way than the one before it. */
export const BOT_COUNT_MS = BOTS.settingsIntervalMs + 150;
/** An answer that has not come by then is not waited for: the number is asked for again. */
export const BOT_ANSWER_MS = 4000;

export class BotCount {
  /** What the host wants, until the room has it. */
  private wanted: number | null = null;
  /** What the room is set to. */
  private has = 0;
  /** What the room was asked for and has not answered yet; never what it has, for to that it says nothing. */
  private asked: number | null = null;
  private askedAt = -Infinity;
  private timer = 0;

  constructor(
    private readonly send: (m: ClientMsg) => void,
    /** Whether the room takes settings from me now. */
    private readonly open: () => boolean,
  ) {}

  /** What to show: the number asked for at this moment, else what the room has. */
  get now(): number {
    return this.wanted ?? this.has;
  }

  ask(n: number): void {
    this.wanted = n;
    this.next();
  }

  /** The number that goes with a start, which asks for it like a change does. */
  take(): number {
    if (this.wanted !== null) this.waitFor(this.wanted);
    return this.now;
  }

  /** The room says how many bots it is set to. */
  room(bots: number): void {
    this.has = bots;
    if (bots === this.asked) this.asked = null;
    if (this.open()) return this.next();
    // In a round: what the room has not taken before comes after it.
    const { wanted } = this;
    this.forget();
    if (wanted !== bots) this.wanted = wanted;
  }

  /** The room has said no because of too many changes; true if that was about the bots. */
  refused(): boolean {
    if (this.asked === null) return false;
    this.asked = null;
    this.askedAt = performance.now();
    this.next();
    return true;
  }

  forget(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.wanted = this.asked = null;
  }

  private next(): void {
    if (this.wanted === null || this.asked !== null || !this.open()) return;
    if (this.wanted === this.has) return this.forget();
    const wait = this.askedAt + BOT_COUNT_MS - performance.now();
    if (wait > 0) return this.after(wait);
    this.waitFor(this.wanted);
    this.send({ t: "settings", bots: this.wanted });
  }

  private waitFor(n: number): void {
    this.asked = n;
    this.askedAt = performance.now();
    this.after(BOT_ANSWER_MS);
  }

  private after(ms: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => ((this.asked = null), this.next()), ms);
  }
}
