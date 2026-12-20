// fair-seeker-rotation: a human alone with bots no longer seeks every round. The owner played on
// production as the cat round after round: in a room with bots, bots do not seek by default
// (friends rooms), so with one human the rotation had a single candidate. Bots now take turns when
// one human is connected; with two or more humans, the humans rotate as before. Solo roles are
// unchanged: Mouse never seeks, Cat always seeks, Take turns alternates with the bots.
import { describe, expect, it } from "vitest";
import type { SoloRole } from "../../src/shared/state";
import { Harness } from "./harness";

/** Plays `n` rounds (start, then «next round») and returns who sought each one ("bot" for a bot). */
function seekers(h: Harness, n: number): string[] {
  const out: string[] = [];
  for (let r = 0; r < n; r++) {
    h.send("a", r === 0 && h.s.phase === "lobby" ? { t: "start" } : { t: "nextRound" });
    expect(h.s.phase).toBe("hiding");
    const id = h.s.round!.seekerId;
    out.push(h.s.players.find((p) => p.id === id)!.bot ? "bot" : [...h.ids].find(([, v]) => v === id)![0]);
    h.toSeeking();
    h.advanceBy(h.s.phaseEndsAt! - h.t);
  }
  return out;
}

describe("seeker rotation with bots (fair-seeker-rotation)", () => {
  it("a host alone with bots in a friends room takes turns with them instead of seeking every round", () => {
    const h = new Harness({ level: "grandma-house" });
    h.join("a", 0, "ticket-hash");
    h.send("a", { t: "setBots", count: 3 });
    expect(h.s.botsSeek).toBeFalsy(); // the friends default: bots do not seek
    expect(seekers(h, 8)).toEqual(["a", "bot", "bot", "bot", "a", "bot", "bot", "bot"]);
  });

  it("with two humans and bots, the humans rotate and the bots still do not seek", () => {
    const h = new Harness({ level: "grandma-house" });
    h.join("a", 0, "ticket-hash");
    h.join("b", 1);
    h.send("a", { t: "setBots", count: 3 });
    expect(seekers(h, 4)).toEqual(["a", "b", "a", "b"]);
  });

  it("solo roles: Mouse never seeks, Cat always seeks, Take turns alternates with the bots", () => {
    const play = (role: SoloRole) => {
      const h = new Harness({ level: "grandma-house" });
      h.s.setup = { bots: 3, difficulty: "normal", role, start: false };
      h.join("a", 0, "ticket-hash");
      return seekers(h, 4);
    };
    expect(play("mouse")).toEqual(["bot", "bot", "bot", "bot"]);
    expect(play("seeker")).toEqual(["a", "a", "a", "a"]);
    expect(play("turns")).toEqual(["a", "bot", "bot", "bot"]);
  });

  it("after a human leaves, the bots carry no backlog: the remaining human seeks again after one turn of each bot (review of PR #29)", () => {
    const h = new Harness({ level: "grandma-house" });
    h.join("a", 0, "ticket-hash");
    h.join("b", 1);
    h.send("a", { t: "setBots", count: 3 });
    expect(seekers(h, 6)).toEqual(["a", "b", "a", "b", "a", "b"]);
    // b leaves for good (the grace runs out during the next round).
    h.drop("b");
    expect(seekers(h, 8)).toEqual(["bot", "bot", "bot", "a", "bot", "bot", "bot", "a"]);
    // A second human arrives: only humans seek again (the newcomer first, with the fewest turns).
    h.join("c", 1);
    const next = seekers(h, 4);
    expect(next[0]).toBe("c");
    expect(next.every((n) => n !== "bot")).toBe(true);
  });

  it("the results shop offers a lone human the hider items when a bot seeks next (review of PR #29)", () => {
    const h = new Harness({ level: "grandma-house" });
    h.join("a", 0, "ticket-hash");
    h.send("a", { t: "setBots", count: 3 });
    expect(seekers(h, 1)).toEqual(["a"]);
    expect(h.s.phase).toBe("results");
    const me = h.s.players.find((p) => p.id === h.id("a"))!;
    me.wallet = 10;
    expect(h.e.view(h.id("a"), h.t).self.shop).toBe("hider");
    h.send("a", { t: "buy", item: "spare" });
    expect(me.reservations.map((r) => r.item)).toEqual(["spare"]);
    h.send("a", { t: "nextRound" });
    expect(h.s.players.find((p) => p.id === h.s.round!.seekerId)!.bot).toBeTruthy();
  });
});
