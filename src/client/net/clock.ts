// The server clock (spec round-lifecycle: timers follow server deadlines whatever the local clock
// says). Every server message with `now` refines the offset; the smallest apparent delay wins, so a
// late message never drags the clock back.
export class ServerClock {
  private offset: number | null = null;
  /** Feeds a server timestamp received now. */
  sample(serverNow: number, localNow = Date.now()): void {
    const o = serverNow - localNow;
    // A message can only be late, so the largest offset seen is the closest to the truth; let it
    // drift down slowly in case the local clock jumped.
    this.offset = this.offset === null ? o : Math.max(o, this.offset - 2);
  }
  now(localNow = Date.now()): number {
    return localNow + (this.offset ?? 0);
  }
  /** Seconds left to a server deadline, never negative. */
  secondsTo(deadline: number, localNow = Date.now()): number {
    return Math.max(0, Math.ceil((deadline - this.now(localNow)) / 1000));
  }
}
