// @vitest-environment happy-dom
// The owner's two rules for a player alone with bots, with the settings the client really starts with.
import { describe, expect, it } from "vitest";
import { ROUND } from "../../src/shared/constants";
import { loadSoloSettings } from "../../src/client/ui/solo";
import { join, newRoom, T0 } from "../engine/helpers";

describe("a player alone with bots, as the client starts it the first time (owner rules)", () => {
  const first = loadSoloSettings();
  for (const solo of [first, { ...first, role: "turns" as const }]) it(`${solo.role}: is not the cat every round, and waits only a few seconds between rounds`, () => {
    const e = newRoom(solo);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const total = solo.bots + 1;
    let asCat = 0;
    let now = T0;
    for (let round = 1; round <= total; round++) {
      expect(e.state.round).toBe(round);
      if (e.seeker()!.id === me) asCat++;
      now += ROUND.hidingMs + e.state.seekingMs;
      e.advance(now);
      const wait = e.state.results!.autoNextAt! - now;
      expect(wait).toBeGreaterThanOrEqual(3_000);
      expect(wait).toBeLessThanOrEqual(8_000);
      // Start skips the wait in every other round; the others start by themselves.
      if (round % 2) e.message(me, { t: "start" }, (now += 500));
      else e.advance((now += wait));
      expect(e.state.phase).toBe("hiding");
    }
    expect(asCat).toBe(solo.role === "turns" ? 1 : 0);
  });
});
