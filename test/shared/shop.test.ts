import { describe, expect, it } from "vitest";
import { endRound, startRound } from "../../src/shared/rules";
import { addCoins, buy, creditPoints, fixLeaders, priceFor, shopRole } from "../../src/shared/shop";
import { drop, mkRoom } from "./fixtures";

function resultsRoom(ids: string[], wallets: number[]) {
  const s = mkRoom(ids);
  startRound(s, 0, 1);
  endRound(s, "hiders", 1); // into results (participation coins +2)
  s.players.forEach((p, i) => (p.wallet = wallets[i] ?? 0));
  return s;
}

describe("score and wallet (room-economy)", () => {
  it("every point goes to both; the wallet is capped at 15; buying never lowers the score", () => {
    const s = mkRoom(["A"]);
    const p = s.players[0]!;
    p.wallet = 4;
    p.score = 10;
    creditPoints(p, 3);
    expect([p.wallet, p.score]).toEqual([7, 13]);
    p.wallet = 14;
    creditPoints(p, 3);
    expect([p.wallet, p.score]).toEqual([15, 16]);
    addCoins(p, 5);
    expect(p.wallet).toBe(15);
  });

  it("participation coins: everyone who took part gets 2 before the shop opens; spectators and cold aborts get none", () => {
    const s = mkRoom(["A", "B", "C", "D"]);
    drop(s, "D", 0); // D sits out (restricted spectator)
    startRound(s, 0, 1);
    s.players.find((p) => p.id === "D")!.connected = true;
    s.players.find((p) => p.id === "D")!.graceUntil = null;
    endRound(s, "none", 100); // no points, only participation coins
    expect(s.results!.coins).toBe(2);
    expect(Object.fromEntries(s.players.map((p) => [p.id, p.wallet]))).toEqual({ A: 2, B: 2, C: 2, D: 0 });
    expect(shopRole(s, "A")).not.toBeNull(); // coins already spendable
    const c = mkRoom(["A", "B"]);
    startRound(c, 0, 1);
    endRound(c, "cold", 10);
    expect(c.players.map((p) => p.wallet)).toEqual([0, 0]);
  });
});

describe("shop windows and reservations", () => {
  it("on the results screen the expected next seeker sees the seeker shop, others the hider shop", () => {
    const s = resultsRoom(["A", "B", "C"], [10, 10, 10]);
    // A sought; B is next.
    expect(shopRole(s, "B")).toBe("seeker");
    expect(shopRole(s, "A")).toBe("hider");
    expect(buy(s, "A", "mousetrap")).toEqual({ ok: false, error: "wrong_role" });
    expect(buy(s, "B", "mousetrap")).toEqual({ ok: true, paid: 4 });
    expect(s.players.find((p) => p.id === "B")!.wallet).toBe(6);
  });

  it("role change before the round: B's mousetrap is refunded at round start when C seeks instead", () => {
    const s = resultsRoom(["A", "B", "C"], [10, 10, 10]);
    buy(s, "B", "mousetrap");
    drop(s, "B", 5); // B disconnects, sits the round out
    startRound(s, 10, 2);
    expect(s.round!.seekerId).toBe("C");
    expect(s.players.find((p) => p.id === "B")!.wallet).toBe(10);
    expect(s.players.find((p) => p.id === "B")!.reservations).toEqual([]);
  });

  it("confirmed items go to the round; a spare charge gives 2 charges and cap 2", () => {
    const s = resultsRoom(["A", "B", "C"], [10, 10, 10]);
    buy(s, "B", "mousetrap");
    buy(s, "B", "popper");
    buy(s, "C", "spare");
    startRound(s, 10, 2);
    expect(s.round!.seekerId).toBe("B");
    expect(s.round!.items).toMatchObject({ mousetrap: 1, popper: 1, spent: 9 });
    expect(s.round!.hiders.C).toMatchObject({ charges: 2, cap: 2 });
  });

  it("the seeker can also buy during their own hiding phase; nobody else can", () => {
    const s = mkRoom(["A", "B"]);
    s.players.forEach((p) => (p.wallet = 10));
    startRound(s, 0, 1);
    expect(shopRole(s, "A")).toBe("seeker");
    expect(shopRole(s, "B")).toBeNull();
    expect(buy(s, "A", "mousetrap")).toEqual({ ok: true, paid: 4 });
    expect(s.round!.items.mousetrap).toBe(1);
  });

  it("limits: a third mousetrap is rejected with no coins spent; the seeker spends at most 10 per round", () => {
    const s = resultsRoom(["A", "B"], [15, 15]);
    expect(buy(s, "B", "mousetrap").ok).toBe(true);
    expect(buy(s, "B", "mousetrap").ok).toBe(true);
    const before = s.players.find((p) => p.id === "B")!.wallet;
    expect(buy(s, "B", "mousetrap")).toEqual({ ok: false, error: "item_limit" });
    expect(s.players.find((p) => p.id === "B")!.wallet).toBe(before);
    expect(buy(s, "B", "popper")).toEqual({ ok: false, error: "seeker_cap" }); // 8 + 5 > 10
  });

  it("not enough coins", () => {
    const s = resultsRoom(["A", "B"], [2, 2]);
    expect(buy(s, "A", "spare")).toEqual({ ok: false, error: "no_coins" });
  });

  it("the shop is closed during seeking and with the economy off", () => {
    const s = mkRoom(["A", "B"]);
    startRound(s, 0, 1);
    s.phase = "seeking";
    expect(shopRole(s, "A")).toBeNull();
    const off = mkRoom(["A", "B"], 0, false);
    startRound(off, 0, 1);
    endRound(off, "hiders", 1);
    expect(shopRole(off, "A")).toBeNull();
    expect(off.players.every((p) => p.wallet === 0)).toBe(true);
  });
});

describe("leader surcharge", () => {
  it("no surcharge before the first completed rotation or mid-rotation", () => {
    const s = mkRoom(["A", "B", "C"]);
    startRound(s, 0, 1);
    s.round!.catches.push({ id: "B", at: 1, carrier: false });
    endRound(s, "seeker", 10); // A leads only because A sought first
    expect(s.leaders).toEqual([]);
    expect(priceFor(s, "A", "mousetrap")).toBe(4);
  });

  it("leaders are fixed when everyone has had the same number of seeker turns; ties all pay; +50% rounded up", () => {
    const s = mkRoom(["A", "B", "C"]);
    for (const p of s.players) p.seekerTurns = 1;
    s.players[0]!.score = 12;
    s.players[1]!.score = 12;
    s.players[2]!.score = 5;
    fixLeaders(s);
    expect(s.leaders).toEqual(["A", "B"]);
    expect(priceFor(s, "A", "mousetrap")).toBe(6);
    expect(priceFor(s, "B", "mousetrap")).toBe(6);
    expect(priceFor(s, "A", "popper")).toBe(8);
    expect(priceFor(s, "C", "spare")).toBe(3);
    // Mid-rotation: leaders stay as fixed
    s.players[2]!.seekerTurns = 2;
    s.players[2]!.score = 30;
    fixLeaders(s);
    expect(s.leaders).toEqual(["A", "B"]);
  });

  it("buying does not change the score or rank", () => {
    const s = resultsRoom(["A", "B"], [10, 10]);
    s.players[1]!.score = 20;
    buy(s, "B", "mousetrap");
    expect(s.players[1]!.score).toBe(20);
  });
});
