// Trophy ceremony rules (redesign-game-ui 4.1a, D18).
import { describe, expect, it } from "vitest";
import { awardsFor } from "../../src/shared/awards";
import type { Results } from "../../src/shared/state";

const order = ["sasha", "max", "pug", "kro", "lel", "spec"];
const base = (o: Partial<Results> & Record<string, unknown> = {}): Results =>
  ({
    roundId: 3,
    outcome: "cheese",
    endedAt: 0,
    seekingMs: 150_000,
    delivered: 3,
    coins: 2,
    entries: [
      { id: "max", name: "Max", role: "seeker", points: 3, cheese: 0 },
      { id: "sasha", name: "Sasha", role: "hider", status: "in", at: null, points: 10, cheese: 2 },
      { id: "pug", name: "Pug", role: "hider", status: "in", at: null, points: 8, cheese: 1 },
      { id: "kro", name: "Kro", role: "hider", status: "caught", at: 40, points: 1, cheese: 0 },
      { id: "lel", name: "Lel", role: "hider", status: "forfeited", at: 20, points: 0, cheese: 0 },
      { id: "spec", name: "Spec", role: "spectator", points: 0, cheese: 0 },
    ],
    ...o,
  }) as Results;
const ids = (r: Results) => awardsFor(r, order).map((a) => `${a.id}:${a.ids.join("+")}`);

describe("awards (D18)", () => {
  it("cheese victory: tycoon and untouchables first, then the first in the net", () => {
    expect(ids(base())).toEqual(["cheeseTycoon:sasha", "untouchables:sasha+pug", "firstInNet:kro"]);
  });

  it("at most 3 awards; never for forfeits or spectators; none after a cold abort", () => {
    const all = awardsFor(base(), order).flatMap((a) => a.ids);
    expect(all).not.toContain("lel");
    expect(all).not.toContain("spec");
    expect(awardsFor(base({ outcome: "cold" }), order)).toEqual([]);
  });

  it("ties go to the earliest-joined player", () => {
    const r = base();
    r.entries[1]!.cheese = 1;
    r.entries[2]!.cheese = 1;
    expect(awardsFor(r, order)[0]).toMatchObject({ id: "cheeseTycoon", ids: ["sasha"] });
  });

  it("the cat keeps the belt; one tease per player", () => {
    const r = base({ outcome: "seeker", elapsedMs: 120_000 } as never);
    r.entries[1]!.status = "caught";
    r.entries[1]!.at = 30;
    r.entries[2]!.status = "caught";
    r.entries[2]!.at = 30;
    r.entries[1]!.cheese = 0;
    r.entries[2]!.cheese = 0;
    expect(ids(r)).toEqual(["beltStaysHome:max", "firstInNet:sasha"]);
  });

  it("time awards use measured times only: suppressed without them", () => {
    const r = base({ outcome: "hiders", delivered: 0 } as never);
    r.entries.forEach((e) => (e.cheese = 0));
    r.entries[3]!.status = "in";
    // The cat caught nobody, but without elapsedMs «Кот-пенсионер» is not given (seekingMs is planned).
    expect(ids(r)).toEqual(["untouchables:sasha+pug+kro"]);
    expect(ids({ ...r, elapsedMs: 59_999 } as never)).not.toContain("retiredCat:max");
    expect(ids({ ...r, elapsedMs: 60_000 } as never)).toContain("retiredCat:max");
  });

  it("counter awards need stats, are suppressed when partial, and use exact milliseconds (45 s boundary)", () => {
    const r = base({ elapsedMs: 150_000 } as never) as Results & { entries: (Results["entries"][number] & { stats?: object; ghostMs?: number })[] };
    r.entries[1]!.cheese = 0;
    r.entries[2]!.cheese = 0;
    r.entries[3]!.ghostMs = 44_999;
    r.entries[3]!.stats = { pranks: 0 };
    r.entries[3]!.at = 40;
    const tease = (x: typeof r) => awardsFor(x, order).filter((a) => a.tone === "tease").map((a) => a.id);
    expect(tease(r)).toEqual(["firstInNet"]);
    r.entries[1]!.status = "caught";
    r.entries[1]!.at = 10; // Sasha is first in the net now, so Kro can get the ghost award
    r.entries[3]!.ghostMs = 45_000;
    expect(tease(r)).toEqual(["firstInNet", "uselessGhost"]);
    expect(tease({ ...r, statsPartial: true } as never)).toEqual(["firstInNet"]);
  });

  it("slipper master and butterfingers from the counters", () => {
    const r = base() as Results & { entries: (Results["entries"][number] & { stats?: object })[] };
    r.entries.forEach((e) => (e.cheese = 0));
    r.outcome = "none";
    r.entries[0]!.stats = { swings: 6, hits: 1 };
    r.entries[2]!.stats = { disguisedMs: 50_000 };
    expect(ids(r)).toEqual(["slipperMaster:pug", "firstInNet:kro", "butterfingers:max"]);
  });
});
