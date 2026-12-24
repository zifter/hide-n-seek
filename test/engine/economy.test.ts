// Coins (spec room-economy, OpenSpec coins-and-shop).
import { describe, expect, it } from "vitest";
import { ECONOMY, ROUND } from "../../src/shared/constants";
import { economyOn, ECONOMY_ON } from "../../src/shared/economy-switch";
import { FLAT } from "../../src/shared/maps/flat";
import type { SoloSettings } from "../../src/shared/protocol";
import { priceOf } from "../../src/shared/economy";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { fixLeaders } from "../../src/worker/economy";
import { drain, goOn, join, sent, T0 } from "./helpers";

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
const purses = (e: RoomEngine, conn: string) => sent(e, conn).flatMap((m) => (m.t === "purse" ? [m.purse.coins] : []));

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
    expect(last("c9")).toEqual({ t: "purse", purse: { coins: 15, shop: null } });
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

/** Three friends on the results screen after a round in which c1 was the cat: c2 is next. */
function shopping(wallet = 15) {
  const r = seeking();
  const now = r.start + r.e.state.seekingMs;
  r.e.advance(now);
  for (const p of r.e.players) p.wallet = wallet;
  drain(r.e);
  const buy = (p: Player, item: "mousetrap" | "popper" | "spare") => {
    drain(r.e);
    r.e.message(p.id, { t: "buy", item }, now + 1);
    const m = sent(r.e, p.conn!).filter((x) => x.t === "purse").at(-1);
    return m?.t === "purse" ? m : null;
  };
  return { ...r, now, buy };
}

describe("the shop between rounds", () => {
  it("sells by the expected role; paid at once, and the score stays", () => {
    const { a, b, buy } = shopping();
    const score = a.score;
    expect(buy(a, "mousetrap")).toEqual({ t: "purse", purse: { coins: 11, played: 2, shop: { role: "seeker", leader: false, owned: { mousetrap: 1 }, spent: 4, gun: true } } });
    expect(buy(b, "mousetrap")).toMatchObject({ error: "wrong_role", purse: { coins: 15 } });
    expect(buy(b, "spare")).toMatchObject({ purse: { coins: 12, shop: { role: "hider", owned: { spare: 1 } } } });
    expect(buy(b, "spare")).toMatchObject({ error: "item_limit" });
    expect(a.score).toBe(score);
  });

  it("refuses a third trap, more than ten coins, and what the wallet does not hold", () => {
    const { a, b, buy } = shopping();
    buy(a, "mousetrap");
    buy(a, "mousetrap");
    expect(buy(a, "mousetrap")).toMatchObject({ error: "item_limit", purse: { coins: 7 } });
    expect(buy(a, "popper")).toMatchObject({ error: "seeker_cap", purse: { coins: 7 } });
    b.wallet = 2;
    expect(buy(b, "spare")).toMatchObject({ error: "no_coins", purse: { coins: 2 } });
  });

  it("items of the right role are there in the round and gone after it; the cat buys on while the mice hide", () => {
    const { e, a, b, now, buy } = shopping();
    buy(a, "mousetrap");
    buy(b, "spare");
    expect(e.start(now + 10)).toBe(true);
    expect(e.seeker()).toBe(a);
    expect([a.reserved, b.reserved]).toEqual([[], []]);
    expect(b.charges).toBe(2);
    expect(buy(a, "popper")).toMatchObject({ purse: { coins: 6, shop: { role: "seeker", owned: { mousetrap: 1, popper: 1 }, spent: 9 } } });
    expect(buy(a, "mousetrap")).toMatchObject({ error: "seeker_cap" });
    expect(buy(b, "spare")).toMatchObject({ error: "shop_closed", purse: { shop: null } });
    const seek = now + 10 + ROUND.hidingMs;
    e.advance(seek);
    expect(buy(a, "mousetrap")).toMatchObject({ error: "shop_closed" });
    e.advance(seek + e.state.seekingMs);
    expect(a.items).toEqual([]);
    expect(a.wallet).toBe(6 + 2);
  });

  it("pays back what does not fit the role after all, and says so", () => {
    const { e, cat, a, b, now, buy } = shopping();
    buy(a, "mousetrap");
    buy(b, "spare");
    buy(b, "spare");
    e.disconnect("c2", now + 5);
    drain(e);
    // B seeks instead of A, who sits the round out.
    goOn(e, now + 10);
    expect(e.seeker()).toBe(b);
    expect([a.wallet, b.wallet]).toEqual([15, 15]);
    expect([a.items, b.items, a.reserved, b.reserved]).toEqual([[], [], [], []]);
    const news = sent(e, "c3");
    expect(news.at(-1)).toEqual({ t: "notice", code: "refund", params: { coins: 3 } });
    expect(sent(e, "c1").some((m) => m.t === "notice")).toBe(false);
  });

  it("a reservation outlives a restart", () => {
    const { e, now, buy, a, opts } = shopping();
    buy(a, "popper");
    const back = RoomEngine.restore(e.serialize(), FLAT, now + 2, new Set(["c1", "c2", "c3"]), opts);
    expect(back.start(now + 3)).toBe(true);
    expect(back.player(a.id)!.items).toEqual([{ item: "popper", paid: 5 }]);
  });
});

describe("the spare mask", () => {
  it("gives two changes in a row, and the wait fills up to two again", () => {
    const { e, b, now, buy } = shopping();
    buy(b, "spare");
    e.start(now + 10);
    e.state.seekingMs = 300_000;
    let t = now + 20;
    // Beside a mug on the floor.
    b.pos = [1.6, 0, 1];
    const change = (on: boolean) => e.message(b.id, { t: "mask", on }, (t += 5000));
    change(true);
    expect([!!b.mask, b.charges]).toEqual([true, 1]);
    change(false);
    change(true);
    expect([!!b.mask, b.charges]).toEqual([true, 0]);
    change(false);
    // Cheese brought home gives one at once, and the wait for the next one goes on.
    const wait = b.nextChargeAt;
    e["chargeArrived"](b, t + 10_000, true);
    expect([b.charges, b.nextChargeAt]).toEqual([1, wait]);
    b.charges = 0;
    e.advance(t + 60_000);
    expect(b.charges).toBe(1);
    e.advance(t + 120_000);
    expect(b.charges).toBe(2);
    expect(b.nextChargeAt).toBeNull();
  });
});

describe("the leader pays more", () => {
  const three = (seeks: number[], scores: number[], bots: number[] = []) => {
    const { e, cat, a, b } = shopping();
    [cat, a, b].forEach((p, i) => ((p.seeks = seeks[i]!), (p.score = scores[i]!), (p.bot = bots.includes(i))));
    e.state.leaders = [];
    fixLeaders(e);
    return { e, ids: [cat, a, b].map((p) => p.id) };
  };
  it("half as much again, rounded up", () => {
    expect((["mousetrap", "popper", "spare"] as const).map((k) => [priceOf(k, false), priceOf(k, true)])).toEqual([[4, 6], [5, 8], [3, 5]]);
  });
  it("only once everybody was the cat equally often; ties all lead, and stay until the next time", () => {
    expect(three([1, 0, 0], [9, 0, 0]).e.state.leaders).toEqual([]);
    const { e, ids } = three([1, 1, 1], [9, 9, 2]);
    expect(e.state.leaders).toEqual(ids.slice(0, 2));
    e.player(ids[2]!)!.seeks = 2;
    e.player(ids[2]!)!.score = 30;
    fixLeaders(e);
    expect(e.state.leaders).toEqual(ids.slice(0, 2));
  });
  it("bots that never seek do not hold it up, and can lead", () => {
    const { e, ids } = three([1, 1, 0], [3, 4, 9], [2]);
    expect(e.botsMaySeek()).toBe(false);
    expect(e.state.leaders).toEqual([ids[2]]);
  });
  it("costs the leader six coins for a trap, and nobody where the cat is always the same", () => {
    const { e, a, now, buy } = shopping();
    e.state.leaders = [a.id];
    expect(buy(a, "mousetrap")).toMatchObject({ purse: { coins: 9, shop: { leader: true, spent: 6 } } });
    e.message(e.state.hostId!, { t: "settings", seekerMode: "host" }, now + 5000);
    expect(buy(a, "spare")).toMatchObject({ purse: { coins: 6, shop: { leader: false } } });
  });
  it("where everybody but the host takes turns, the host pays more too, and with one other there is no leader", () => {
    const { e, a, b, now, buy } = shopping();
    const host = e.player(e.state.hostId!)!;
    e.message(host.id, { t: "settings", seekerMode: "notHost" }, now + 5000);
    [host, a, b].forEach((p, i) => ((p.seeks = i ? 1 : 0), (p.score = i ? 8 : 16)));
    fixLeaders(e);
    expect(e.state.leaders).toEqual([host.id]);
    expect(buy(host, "spare")).toMatchObject({ purse: { coins: 10, shop: { leader: true } } });
    e.disconnect("c3", now + 5100);
    e.state.players = e.state.players.filter((p) => p !== b);
    host.reserved = [];
    expect(buy(host, "spare")).toMatchObject({ purse: { coins: 7, shop: { leader: false } } });
  });
});

describe("the pause alone with bots", () => {
  const solo: SoloSettings = { role: "turns", bots: 2, difficulty: "normal" };
  function alone(economy = true, hiding = true) {
    let n = 0;
    const opts = { botsEnabled: true, random: () => `tok${++n}`, economy, hiding };
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, solo).state, FLAT, opts);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const end = T0 + ROUND.hidingMs + e.state.seekingMs;
    e.advance(end);
    expect(e.state.phase).toBe("results");
    const at = (s: number) => end + s * 1000;
    const shop = (open: boolean, s: number) => e.message(me, { t: "shop", open }, at(s));
    const phaseAt = (s: number) => (e.advance(at(s)), e.state.phase);
    return { e, me, at, shop, phaseAt };
  }

  it("is as short as ever while the shop stays closed", () => {
    const { phaseAt } = alone();
    expect([phaseAt(5.9), phaseAt(6)]).toEqual(["results", "hiding"]);
  });
  it("waits while the shop is open, and goes on when it is closed", () => {
    const { shop, phaseAt, e, at } = alone();
    shop(true, 3);
    expect(e.state.results!.autoNextAt).toBe(at(30));
    expect(phaseAt(11.9)).toBe("results");
    shop(false, 12);
    expect(e.state.phase).toBe("hiding");
    expect(e.state.round).toBe(2);
  });
  it("closed early, the usual pause is still kept", () => {
    const { shop, phaseAt } = alone();
    shop(true, 1);
    shop(false, 2);
    expect([phaseAt(5.9), phaseAt(6)]).toEqual(["results", "hiding"]);
  });
  it("waits thirty seconds at most, also when it is opened again and again", () => {
    const { shop, phaseAt } = alone();
    shop(true, 3);
    shop(false, 4);
    shop(true, 5);
    shop(true, 29);
    expect([phaseAt(29.9), phaseAt(30)]).toEqual(["results", "hiding"]);
  });
  it("does not wait any longer with a friend in the room, but for the settings also without coins and hiding places", () => {
    const { e, shop, phaseAt } = alone();
    join(e, "c2", "Friend", 2, e.state.endedAt! + 1000);
    shop(true, 3);
    expect([phaseAt(14.9), phaseAt(15)]).toEqual(["results", "hiding"]);
    const off = alone(false, false);
    off.shop(true, 3);
    expect(off.phaseAt(6)).toBe("results");
  });
  it("a friend who joins finds the wait as it was, also while the one with the shop is away", () => {
    for (const away of [false, true]) {
      const { e, shop, phaseAt, at } = alone();
      shop(true, 1);
      if (away) e.disconnect("c1", at(1.5));
      join(e, "c2", "Friend", 2, at(2));
      // A running pause never gets shorter (OpenSpec room-settings).
      expect(e.state.results!.autoNextAt).toBe(at(30));
      expect([phaseAt(29.9), phaseAt(30)]).toEqual(["results", "hiding"]);
    }
  });
  it("waits for a shop that is open when the last friend goes", () => {
    const { e, shop, phaseAt, at } = alone();
    join(e, "c2", "Friend", 2, at(0.5));
    shop(true, 2);
    expect(e.state.results!.autoNextAt).toBe(at(15));
    e.disconnect("c2", at(3));
    expect(e.state.results!.autoNextAt).toBe(at(30));
    expect(phaseAt(15)).toBe("results");
    shop(false, 16);
    expect(e.state.phase).toBe("hiding");
    // Closed before the friend goes: nothing to wait for.
    const r = alone();
    join(r.e, "c2", "Friend", 2, r.at(0.5));
    r.shop(true, 1);
    r.shop(false, 2);
    r.e.disconnect("c2", r.at(3));
    expect(r.phaseAt(15)).toBe("hiding");
  });
  it("a page that comes back late does not stretch the thirty seconds", () => {
    const { e, me, shop, phaseAt, at } = alone();
    shop(true, 2);
    join(e, "c9", "Me", 1, at(29.5), { token: e.player(me)!.token });
    expect(phaseAt(30)).toBe("hiding");
  });
  it("a new page has to say again that the shop is open", () => {
    const back = (at: number, says: boolean) => {
      const r = alone();
      r.shop(true, 1);
      const token = r.e.player(r.me)!.token;
      join(r.e, "c9", "Me", 1, r.at(at), { token });
      if (says) r.shop(true, at + 0.5);
      return r;
    };
    expect(back(2, false).phaseAt(6)).toBe("hiding");
    const late = back(10, false);
    expect([late.phaseAt(11.9), late.phaseAt(12)]).toEqual(["results", "hiding"]);
    const same = back(10, true);
    expect([same.phaseAt(29.9), same.phaseAt(30)]).toEqual(["results", "hiding"]);
  });
  it("a room that comes back with coins switched off has no items", () => {
    const { e, me, at } = alone();
    e.player(me)!.reserved = [{ item: "spare", paid: 3 }];
    e.state.leaders = [me];
    const off = RoomEngine.restore(e.serialize(), FLAT, at(4), new Set(["c1"]), { botsEnabled: true, economy: false, hiding: false });
    expect([off.state.results!.autoNextAt, off.state.leaders]).toEqual([at(6), []]);
    off.advance(at(6));
    expect(off.state.phase).toBe("hiding");
    expect(off.player(me)!.items).toEqual([]);
    const old = JSON.parse(e.serialize());
    delete old.endedAt;
    old.shopping = null;
    old.deadline = at(6);
    expect(RoomEngine.restore(JSON.stringify(old), FLAT, at(4), new Set(["c1"]), { botsEnabled: true, economy: true }).state.endedAt).toBe(at(0));
  });
});
