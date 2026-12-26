// The number of bots the host is asking for (spec game-rooms, bot setting throttles). The room takes one change of it every
// 2 s, so quick presses add up here: the last number goes out as soon as the room takes it, and is asked for until it is there.
import { BOTS } from "../../shared/constants";
import type { ClientMsg } from "../../shared/protocol";

/** A little more than the room's own interval: a message may be faster on its way than the one before it. */
export const BOT_COUNT_MS = BOTS.settingsIntervalMs + 150;

export class BotCount {
  /** What the host wants, until the room has it. */
  wanted: number | null = null;
  /** What the room was asked for and has not answered yet. */
  private asked: number | null = null;
  private askedAt = -Infinity;
  private timer = 0;
  /** What waits for the bots: the start of a round with them. */
  private then: ClientMsg | null = null;

  constructor(
    private readonly send: (m: ClientMsg) => void,
    /** Whether the room takes settings from me now. */
    private readonly open: () => boolean,
  ) {}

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
    // A round has begun without waiting: the bots come after it.
    if (!this.open()) return void (this.then = null);
    if (bots === this.asked) this.asked = null;
    if (this.wanted === null) return;
    if (bots === this.wanted) this.done();
    else this.next();
  }

  /** The room has said no because of too many changes; true if that was about the bots. */
  refused(): boolean {
    if (this.asked === null) return false;
    this.asked = null;
    this.askedAt = performance.now();
    // Nobody waits longer than that for a start: the number is asked for again after the round.
    const { then } = this;
    this.then = null;
    if (then) this.send(then);
    this.next();
    return true;
  }

  forget(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.wanted = this.asked = this.then = null;
  }

  private done(): void {
    const { then } = this;
    this.forget();
    if (then) this.send(then);
  }

  private next(): void {
    if (this.timer || !this.open()) return;
    const wait = this.askedAt + BOT_COUNT_MS - performance.now();
    if (wait > 0) {
      this.timer = window.setTimeout(() => ((this.timer = 0), this.next()), wait);
      return;
    }
    if (this.wanted === null) return;
    this.asked = this.wanted;
    this.askedAt = performance.now();
    this.send({ t: "settings", bots: this.wanted });
  }
}
