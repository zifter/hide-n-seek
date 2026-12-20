import { describe, expect, it } from "vitest";
import { ServerClock } from "../../src/client/net/clock";

describe("server clock", () => {
  it("follows the server, not the local clock, and ignores late messages", () => {
    const c = new ServerClock();
    // The local clock is five minutes behind.
    c.sample(1_300_000, 1_000_000);
    c.sample(1_300_100, 1_000_300); // arrived 200 ms late
    expect(c.now(1_000_500)).toBeGreaterThanOrEqual(1_300_498);
    expect(c.secondsTo(1_309_990, 1_000_000)).toBe(10);
  });
});
