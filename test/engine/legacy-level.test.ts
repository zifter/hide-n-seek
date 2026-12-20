// default-grandma-house review (Astra, e480f0a): a room stored before rooms had a level must never
// leave the server on the MVP map while clients draw the house. Policy: on load it adopts the
// default house, ending a running round as interrupted ("cold") first; every round end and start
// also adopts it, so no later round runs on the MVP map.
import { describe, expect, it } from "vitest";
import { mapFor } from "../../src/shared/level/levels";
import { HOUSE } from "../../src/shared/map";
import { Harness } from "./harness";

/** A room created without a level (as stored before this change); `adopt()` then gives the engine the Room's default. */
function legacy(): Harness & { adopt(): void } {
  const h = new Harness() as Harness & { adopt(): void };
  h.adopt = () => {
    h.e.defaultLevel = "grandma-house";
  };
  expect(h.s.level).toBeUndefined();
  return h;
}

describe("legacy rooms without a level (default-grandma-house)", () => {
  it("an active legacy round restored on load ends as interrupted, the room adopts the house, and the next round plays it", () => {
    const h = legacy();
    h.startWith(["a", "b", "c"]);
    h.toSeeking();
    expect(h.e.map).toBe(HOUSE);
    h.adopt();
    // The Room reloads: wake with the stored state and live sockets, then adopt the default level.
    const stored = structuredClone(h.s);
    h.e.wake(stored, h.e.checkpoint(h.t), new Map(["a", "b", "c"].map((n) => [h.id(n), { epoch: 1 }])), h.t + 100);
    h.clear();
    expect(h.e.adoptDefaultLevel(h.t + 100)).toBe(true);
    h.advanceBy(100);
    expect(h.s.phase).toBe("results");
    expect(h.s.results!.outcome).toBe("cold");
    expect(h.s.level).toBe("grandma-house");
    // Every client hears the end, then sees the house in the room view.
    for (const n of ["a", "b", "c"]) expect(h.msgs(n, "results").at(-1)?.outcome).toBe("cold");
    expect(h.e.view(h.id("a"), h.t).level).toBe("grandma-house");
    h.send("a", { t: "nextRound" });
    expect(h.s.phase).toBe("hiding");
    expect(h.s.round!.tier).toBe("S");
    expect(h.e.map).toBe(mapFor("grandma-house", "S"));
    expect(h.e.map).not.toBe(HOUSE);
  });

  it("a cold abort on restore (no checkpoint, no live sockets) adopts the house before the next start", () => {
    const h = legacy();
    h.startWith(["a", "b"]);
    h.toSeeking();
    h.adopt();
    h.e.restore(structuredClone(h.s), null, new Map(), h.t + 60_000);
    expect(h.s.results!.outcome).toBe("cold");
    expect(h.s.level).toBe("grandma-house");
    h.t += 60_000;
    h.rejoin("a");
    h.rejoin("b");
    h.send("a", { t: "nextRound" });
    expect(h.s.round!.tier).toBe("S");
    expect(h.e.map).toBe(mapFor("grandma-house", "S"));
  });

  it("a normal round end in a legacy room adopts the house, and a legacy lobby starts on it", () => {
    const h = legacy();
    h.startWith(["a", "b"]);
    h.toSeeking();
    h.adopt();
    expect(h.s.level).toBeUndefined();
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    expect(h.s.phase).toBe("results");
    expect(h.s.level).toBe("grandma-house");
    const l = legacy();
    l.join("a", 0, "ticket-hash");
    l.join("b", 1);
    l.adopt();
    expect(l.e.adoptDefaultLevel(l.t)).toBe(true);
    expect(l.s.phase).toBe("lobby");
    expect(l.s.results).toBeNull();
    l.send("a", { t: "start" });
    expect(l.s.round!.tier).toBe("S");
  });

  it("rooms with a level and engines without a default are untouched", () => {
    const h = new Harness();
    expect(h.e.adoptDefaultLevel(h.t)).toBe(false);
    expect(h.s.level).toBeUndefined();
  });
});
