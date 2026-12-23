// Coins (spec room-economy, OpenSpec coins-and-shop).
import { describe, expect, it } from "vitest";
import { ECONOMY, ROUND } from "../../src/shared/constants";
import { economyOn, ECONOMY_ON } from "../../src/shared/economy-switch";
import { FLAT } from "../../src/shared/maps/flat";
import type { RoomEngine as Engine } from "../../src/worker/engine";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

/** A cat (c1) and mice (c2, c3) at the start of seeking. */
function seeking(economy = true) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, economy };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, null).state, FLAT, opts);
  const cat = e.player(join(e, "c1", "Cat", 1, T0, { ticket: "ticket" })!)!;
  const a = e.player(join(e, "c2", "A", 2)!)!;
  const b = e.player(join(e, "c3", "B", 3)!)!;
  expect(e.start(T0)).toBe(true);
  expect(e.seeker()).toBe(cat);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  drain(e);
  return { e, cat, a, b, start, opts };
}
const purses = (e: Engine, conn: string) => sent(e, conn).flatMap((m) => (m.t === "purse" ? [m.purse.coins] : []));

describe("score and wallet", () => {
  it("every point goes to both, and everyone who took part gets two coins on top", () => {
    const { e, cat, a, b, start } = seeking();
    a.wallet = 4;
    a.score = 10;
    a.role = "ghost";
    a.caughtAt = Math.ceil(e.state.seekingMs / 2);
    e.advance(start + e.state.seekingMs);
    const line = (id: string) => e.state.results!.lines.find((l) => l.id === id)!;
    expect(line(a.id).round).toBe(3);
    expect([a.wallet, a.score]).toEqual([4 + 3 + 2, 13]);
    expect([b.wallet, b.score]).toEqual([8 + 2, 8]);
    expect([cat.wallet, cat.score]).toEqual([3 + 2, 3]);
  });

  it("a wallet holds fifteen; the score goes on", () => {
    const { e, b, start } = seeking();
    b.wallet = 14;
    e.advance(start + e.state.seekingMs);
    expect([b.wallet, b.score]).toEqual([15, 8]);
  });

  it("tells each player how many of the coins for playing went in, also after a reload, and only on the results", () => {
    const { e, cat, a, b, start } = seeking();
    cat.wallet = 14;
    a.wallet = 15;
    const end = start + e.state.seekingMs;
    e.advance(end);
    const last = (conn: string) => sent(e, conn).filter((m) => m.t === "purse").at(-1);
    expect(last("c1")).toMatchObject({ purse: { coins: 15, played: 1 } });
    expect(last("c2")).toMatchObject({ purse: { coins: 15, played: 0 } });
    expect(last("c3")).toMatchObject({ purse: { coins: 10, played: ECONOMY.participation } });
    join(e, "c9", "Cat", 1, end + 1, { token: cat.token });
    expect(last("c9")).toMatchObject({ purse: { coins: 15, played: 1 } });
    const late = e.player(join(e, "c4", "Late", 4, end + 2)!)!;
    expect(late.played).toBeNull();
    expect(e.start(end + 3)).toBe(true);
    expect(last("c9")).toEqual({ t: "purse", purse: { coins: 15 } });
    expect(b.played).toBeNull();
  });

  it("a late joiner and a mouse that left get no coins", () => {
    const { e, a, start } = seeking();
    const late = e.player(join(e, "c4", "Late", 4, start + 1000)!)!;
    e.disconnect("c2", start + 1000);
    e.advance(start + e.state.seekingMs);
    expect(a.forfeited).toBe(true);
    expect([late.wallet, a.wallet]).toEqual([0, 0]);
    expect([late.played, a.played]).toEqual([null, null]);
  });

  it("a round lost to a restart gives none", () => {
    const { e, start, opts } = seeking();
    const back = RoomEngine.restore(e.serialize(), FLAT, start + ROUND.checkpointMaxAgeMs + ROUND.hidingMs + 1, new Set(["c1", "c2", "c3"]), opts);
    expect(back.state.results).toMatchObject({ outcome: "cold" });
    expect(back.players.map((p) => p.played)).toEqual([null, null, null]);
    expect(back.players.map((p) => p.wallet)).toEqual([0, 0, 0]);
  });
});

describe("who is told", () => {
  it("only the owner, at the join and when it changes, before the results", () => {
    const { e, cat, start } = seeking();
    e.advance(start + e.state.seekingMs);
    expect(purses(e, "c1")).toEqual([2]);
    expect(purses(e, "c2")).toEqual([10]);
    const mine = sent(e, "c1").map((m) => m.t);
    expect(mine.indexOf("purse")).toBeLessThan(mine.indexOf("room"));
    expect(JSON.stringify(sent(e, "c1").filter((m) => m.t !== "purse"))).not.toContain("wallet");
    drain(e);
    // Nothing new: nothing sent. A new connection does not know yet.
    e.message(cat.id, { t: "settings", botsSeek: true }, start + e.state.seekingMs + 1);
    expect(purses(e, "c1")).toEqual([]);
    join(e, "c9", "Cat", 1, start + e.state.seekingMs + 2, { token: cat.token });
    expect(purses(e, "c9")).toEqual([2]);
  });

  it("coins outlive a restart, and a room saved without them starts at none", () => {
    const { e, start, opts } = seeking();
    const end = start + e.state.seekingMs;
    e.advance(end);
    const live = new Set(["c1", "c2", "c3"]);
    expect(RoomEngine.restore(e.serialize(), FLAT, end + 1, live, opts).players.map((p) => p.wallet)).toEqual([2, 10, 10]);
    const old = JSON.parse(e.serialize()) as { players: { wallet?: number }[] };
    for (const p of old.players) delete p.wallet;
    expect(RoomEngine.restore(JSON.stringify(old), FLAT, end + 1, live, opts).players.map((p) => p.wallet)).toEqual([0, 0, 0]);
  });
});

describe("the switch", () => {
  it("off, a round is scored the same and nobody hears of coins", () => {
    const on = seeking();
    const off = seeking(false);
    for (const { e, start } of [on, off]) e.advance(start + e.state.seekingMs);
    expect(off.e.state.results).toEqual(on.e.state.results);
    expect(off.e.players.map((p) => p.wallet)).toEqual([0, 0, 0]);
    expect(purses(off.e, "c2")).toEqual([]);
  });

  it("a development server can ask for either", () => {
    expect([economyOn(false, "1"), economyOn(true, "0"), economyOn()]).toEqual([true, false, ECONOMY_ON]);
  });
});
