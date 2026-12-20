// Award statistics in the room (redesign-game-ui group 5, D18): memory-only counters, folded into
// the results on every end path, partial after any restore, exact millisecond times.
import { describe, expect, it } from "vitest";
import { awardsFor } from "../../src/shared/awards";
import { ROOM } from "../../src/shared/constants";
import { Harness } from "./harness";

const others = (h: Harness, seeker: string) => [...h.ids.keys()].filter((n) => n !== seeker);
const entry = (h: Harness, name: string) => h.s.results!.entries.find((e) => e.id === h.id(name))!;

function seeking(names = ["a", "b", "c"]) {
  const h = new Harness({ seed: 5 });
  const seeker = h.startWith(names);
  const [b, c] = others(h, seeker);
  h.toSeeking();
  return { h, seeker, b: b!, c: c! };
}

/** The seeker swings at empty air far from everyone. */
function miss(h: Harness, seeker: string) {
  h.place(seeker, [0, 0, -12], Math.PI);
  h.send(seeker, { t: "swingStart", yaw: Math.PI });
  h.run(1200);
}

describe("award statistics (group 5)", () => {
  it("a missed swing is counted without any room state change (no write, no broadcast)", () => {
    const { h, seeker, b, c } = seeking();
    h.place(b, [8, 0, 8]);
    h.place(c, [-8, 0, 8]);
    h.run(200);
    const before = JSON.stringify(h.e.state);
    miss(h, seeker);
    expect(JSON.stringify(h.e.state)).toBe(before);
    h.advanceBy(h.s.phaseEndsAt! - h.t); // seeking deadline: hiders win
    expect(h.s.results!.outcome).toBe("hiders");
    expect(entry(h, seeker).stats).toEqual({ swings: 1, hits: 0 });
  });

  it("a prank is counted without any room state change; a catch of two mice in one swing is one hit", () => {
    const { h, seeker, b, c } = seeking(["a", "b", "c", "d"]);
    const [, , d] = others(h, seeker);
    h.place(b, [0, 0, 10]);
    h.place(c, [0.3, 0, 10.2]);
    h.place(seeker, [0, 0, 11.2], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    const caught = h.s.round!.catches.map((x) => x.id);
    expect(caught.length).toBeGreaterThanOrEqual(1);
    const ghost = [b, c].find((n) => caught.includes(h.id(n)))!;
    h.place(ghost, [-9.0, 0.9, 2.2]); // pantry shelf (jar1)
    h.run(200);
    const before = JSON.stringify(h.e.state);
    h.send(ghost, { t: "prank" });
    expect(JSON.stringify(h.e.state)).toBe(before);
    h.place(d!, [9, 0, -9]);
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    expect(entry(h, seeker).stats).toEqual({ swings: 1, hits: 1 });
    expect(entry(h, ghost).stats!.pranks).toBe(1);
  });

  it("disguise time is measured from the authoritative disguise state", () => {
    const { h, b } = seeking();
    h.place(b, [2.6, 0, -1.2]);
    h.send(b, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(b)]!.disguise).not.toBeNull();
    h.run(10_000);
    h.send(b, { t: "undisguise" });
    h.run(500);
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    expect(Math.abs(entry(h, b).stats!.disguisedMs! - 10_000)).toBeLessThanOrEqual(200);
  });

  it("exact milliseconds: elapsedMs after an early win and ghostMs of a caught mouse", () => {
    const { h, seeker, b, c } = seeking();
    const start = h.t;
    const round = h.s.round!; // kept: the round object outlives state.round
    h.run(5_000);
    h.place(b, [0, 0, 10]);
    h.place(c, [0.3, 0, 10.2]);
    h.place(seeker, [0, 0, 11.2], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    if (h.s.phase === "seeking") {
      h.place(seeker, [0, 0, 11.2], 0);
      h.run(1500);
      const left = others(h, seeker).find((n) => h.s.round!.hiders[h.id(n)]!.status === "in")!;
      h.place(left, [0, 0, 10]);
      h.send(seeker, { t: "swingStart", yaw: 0 });
      h.run(200);
    }
    const r = h.s.results!;
    expect(r.outcome).toBe("seeker");
    expect(r.elapsedMs).toBe(r.endedAt - start);
    expect(r.elapsedMs).toBeLessThan(r.seekingMs);
    const caught = r.entries.filter((e) => e.status === "caught");
    expect(caught.length).toBeGreaterThan(0);
    for (const e of caught) expect(e.ghostMs).toBe(r.endedAt - round.hiders[e.id]!.at!);
  });

  it("the seeker's grace expiry (abandoned) still folds the counters", () => {
    const { h, seeker } = seeking();
    miss(h, seeker);
    h.drop(seeker);
    h.advanceBy(ROOM.graceMs + 100);
    expect(h.s.results!.outcome).toBe("abandoned");
    expect(entry(h, seeker).stats).toEqual({ swings: 1, hits: 0 });
  });

  it("a prank followed by a restart before the next checkpoint marks the counters partial; no counter awards", () => {
    const { h, seeker, b } = seeking();
    h.place(b, [0, 0, 10]);
    h.place(seeker, [0, 0, 11.2], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    h.place(b, [-9.0, 0.9, 2.2]);
    const ck = h.e.checkpoint(h.t);
    h.send(b, { t: "prank" });
    // Warm restart from the earlier checkpoint, every socket still open (hibernation wake).
    h.e.restore(structuredClone(h.e.state!), ck, new Map(h.s.players.map((p) => [p.id, { epoch: 1 }])), h.t);
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    const r = h.s.results!;
    expect(r.statsPartial).toBe(true);
    const ids = awardsFor(r, h.s.players.map((p) => p.id)).map((a) => a.id);
    expect(ids).not.toContain("uselessGhost");
    expect(ids).not.toContain("butterfingers");
    expect(ids).not.toContain("slipperMaster");
  });

  it("a round without a restart is not partial", () => {
    const { h, seeker } = seeking();
    miss(h, seeker);
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    expect(h.s.results!.statsPartial).toBeUndefined();
  });

  it("a cold abort 20 s into the round (during hiding): partial, elapsedMs 0 (not negative), no counters, no awards", () => {
    const h = new Harness({ seed: 5 });
    h.startWith(["a", "b", "c"]);
    h.advanceBy(20_000);
    expect(h.s.phase).toBe("hiding");
    h.e.restore(structuredClone(h.e.state!), null, new Map(), h.t);
    const r = h.s.results!;
    expect(r.outcome).toBe("cold");
    expect(r.elapsedMs).toBe(0);
    expect(r.statsPartial).toBe(true);
    expect(r.entries.every((e) => e.stats === undefined)).toBe(true);
    expect(awardsFor(r, h.s.players.map((p) => p.id))).toEqual([]);
  });
});
