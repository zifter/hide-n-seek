import { describe, expect, it } from "vitest";
import { flawSeed, wobbleWindows } from "../../src/shared/flaw";
import { mulberry32 } from "../../src/shared/rng";
import { viewPlayers } from "../../src/shared/view";
import { RoomEngine } from "../../src/worker/engine";
import { wobbleTilt } from "../../src/client/game/avatar";

const T0 = 1_000_000;

function kitchenRoom() {
  const e = new RoomEngine({ random: mulberry32(9) });
  e.create("FLAW", T0, "th", { level: "kitchen-pilot" });
  const ids = ["a", "b", "c"].map((n, i) => {
    const r = e.join(T0, { v: 1, t: "join", name: n, color: i }, `tok-${n}`, i === 0 ? "th" : null);
    if (!r.ok) throw new Error("join");
    return r.playerId;
  });
  e.handle(T0, ids[0]!, { v: 1, t: "start" });
  e.drain();
  const s = e.state!;
  const seeker = s.round!.seekerId;
  const hider = s.round!.hiderOrder[0]!;
  return { e, seeker, hider, ids };
}

describe("per-disguise flaw seed and variant (add-solo-bots 1.4, rich-house-art D7)", () => {
  it("stores the seed and the copied prop's variant with the disguise, and sends both to the seeker", () => {
    const { e, seeker, hider } = kitchenRoom();
    // Next to the breakfast mug on the table (variant a).
    e.vol.pos[hider]!.pos = [-5.25, 0.75, -4.5];
    e.handle(T0 + 100, hider, { v: 1, t: "disguise" });
    const d = e.state!.round!.hiders[hider]!.disguise!;
    expect(d.prop).toBe("mug");
    expect(d.variant).toBe("a");
    expect(d.flaw).toBeGreaterThan(0);
    e.advance(e.state!.phaseEndsAt!);
    const seen = viewPlayers(e.state!, e.vol, seeker, e.state!.phaseEndsAt! - 1).find((p) => p[0] === hider)!;
    expect(seen[7]).toBe("mug");
    expect(seen[11]).toBe("a");
    expect(seen[12]).toBe(d.flaw);
  });

  it("does not send the seed to recipients who do not render the disguise (restricted spectators)", () => {
    const { e, hider } = kitchenRoom();
    const late = e.join(T0 + 50, { v: 1, t: "join", name: "late", color: 5 }, "tok-late", null);
    expect(late.ok).toBe(true);
    e.vol.pos[hider]!.pos = [-5.25, 0.75, -4.5];
    e.handle(T0 + 100, hider, { v: 1, t: "disguise" });
    const spectatorView = viewPlayers(e.state!, e.vol, late.ok ? late.playerId : "", T0 + 200);
    expect(spectatorView.find((p) => p[0] === hider)).toBeUndefined();
    expect(JSON.stringify(spectatorView)).not.toContain(String(e.state!.round!.hiders[hider]!.disguise!.flaw));
  });

  it("gives different seeds to different disguises, from the round seed (replayable)", () => {
    const a = kitchenRoom();
    const b = kitchenRoom();
    for (const r of [a, b]) {
      r.e.vol.pos[r.hider]!.pos = [-5.25, 0.75, -4.5];
      r.e.handle(T0 + 100, r.hider, { v: 1, t: "disguise" });
    }
    expect(a.e.state!.round!.hiders[a.hider]!.disguise!.flaw).toBe(b.e.state!.round!.hiders[b.hider]!.disguise!.flaw);
    const seeds = new Set([flawSeed(7, "p1", 100), flawSeed(7, "p1", 101), flawSeed(7, "p2", 100), flawSeed(8, "p1", 100)]);
    expect(seeds.size).toBe(4);
  });

  it("the client wobble and the percept builder use the same windows for a seed", () => {
    for (const seed of [3, 12345, 0xfeedbeef]) {
      for (const w of wobbleWindows(seed, 0, 40_000)) {
        expect(wobbleTilt(seed, (w.start + w.end) / 2)).not.toBe(0);
        expect(wobbleTilt(seed, w.end + 1)).toBe(0);
      }
    }
  });
});
