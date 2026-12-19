// Server clock offset from timestamped server messages. A sample is serverTime - localReceiveTime,
// which underestimates the true offset by the one-way latency; the maximum of recent samples is
// the least delayed one. Good to well under the 1 s countdown requirement.
export class ClockSync {
  private samples: number[] = [];
  constructor(private readonly keep = 30) {}

  sample(serverTime: number, localTime: number): void {
    this.samples.push(serverTime - localTime);
    if (this.samples.length > this.keep) this.samples.shift();
  }

  get offset(): number {
    return this.samples.length ? Math.max(...this.samples) : 0;
  }

  serverNow(localNow: number = Date.now()): number {
    return localNow + this.offset;
  }

  reset(): void {
    this.samples = [];
  }
}
