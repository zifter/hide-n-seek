// The room settings and the pause between rounds (OpenSpec room-settings).
import { describe, expect, it } from "vitest";
import { BOTS, ROOM, ROUND } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import { parseChoice, parseClientMsg, parseSolo, type RoomChoice, type SoloSettings } from "../../src/shared/protocol";
import { changedRules, DEFAULT_RULES, parseRules, pauseMs, rulesOf, seekingTime, type RoomRules } from "../../src/shared/room-rules";
import { RoomEngine, type EngineOptions } from "../../src/worker/engine";
import { drain, goOn, join, sent, T0 } from "./helpers";

const HOUSE = houseNamed("house:cellar");
const names = ["Ann", "Bob", "Cid", "Dan", "Eve"];

/** A room with so many people, the first one hosts. */
function room(people: number, { bots = 0, map = FLAT, solo = null as SoloSettings | null, choice = {} as RoomChoice, ...more }: Partial<EngineOptions> & { bots?: number; map?: typeof FLAT; solo?: SoloSettings | null; choice?: RoomChoice } = {}) {
  let n = 0;
  const opts: EngineOptions = { botsEnabled: true, random: () => `tok${++n}`, ...more };
  const e = RoomEngine.create("ABCD", "ticket", T0, map, solo, opts);
  e.choose(choice);
  const ids = names.slice(0, people).map((name, i) => join(e, `c${i}`, name, i, T0, i ? {} : { ticket: "ticket" })!);
  if (bots) e.message(ids[0]!, { t: "settings", bots }, T0);
  const set = (rules: Partial<RoomRules>, by = ids[0]!, at = T0) => e.message(by, { t: "settings", rules }, at);
  return { e, ids, host: ids[0]!, set, opts };
}

/** The same room on the results of its first round, which ended at `at(0)`. */
function results(people: number, more: Parameters<typeof room>[1] & { rules?: Partial<RoomRules> } = {}) {
  const r = room(people, more);
  if (more.rules) r.set(more.rules);
  if (r.e.state.phase === "lobby") r.e.message(r.host, { t: "start" }, T0);
  expect(r.e.state.phase).toBe("hiding");
  const end = T0 + 40_000;
  r.e.endRound("hiders", end);
  drain(r.e);
  const at = (s: number) => end + s * 1000;
  return { ...r, at, next: (i: number, s: number) => r.e.message(r.ids[i]!, { t: "next" }, at(s)), wait: () => r.e.state.deadline && (r.e.state.deadline - end) / 1000, phaseAt: (s: number) => (r.e.advance(at(s)), r.e.state.phase) };
}

describe("the pause after a round", () => {
  it("is as short as before alone with bots, and longer with friends, with bots or without", () => {
    expect([results(1, { bots: 2 }).wait(), results(2, { bots: 2 }).wait(), results(2).wait(), results(3).wait()]).toEqual([6, 15, 15, 15]);
    const r = results(2);
    expect(r.e.state.results!.autoNextAt).toBe(r.at(15));
    expect([r.phaseAt(14.9), r.phaseAt(15)]).toEqual(["results", "hiding"]);
  });

  it("is over at once when everybody is ready; bots do not count", () => {
    const { e, next } = results(3, { bots: 2 });
    next(1, 1);
    next(0, 2);
    next(1, 2.5);
    expect(e.state.phase).toBe("results");
    expect(e.view().players.map((p) => !!p.next)).toEqual([true, true, false, false, false]);
    next(2, 3);
    expect([e.state.phase, e.state.round]).toEqual(["hiding", 2]);
    expect(e.view().players.some((p) => p.next)).toBe(false);
  });

  it("one person alone goes on with one press", () => {
    const { e, next } = results(1, { bots: 2 });
    next(0, 1);
    expect(e.state.phase).toBe("hiding");
  });

  it("tells everybody how many are ready", () => {
    const { e, next } = results(2);
    next(1, 1);
    const room = sent(e, "c0").find((m) => m.t === "room")!;
    expect(room.t === "room" && room.room.players.map((p) => p.next)).toEqual([undefined, true]);
  });

  it("goes on when the only one who was not ready drops out, and does not count whoever is away", () => {
    const { e, next, at } = results(3);
    next(0, 1);
    next(1, 2);
    e.disconnect("c2", at(3));
    expect(e.state.phase).toBe("hiding");
    // Away before the others press: they need not wait for them.
    const r = results(3);
    r.e.disconnect("c2", r.at(1));
    r.next(0, 2);
    expect(r.e.state.phase).toBe("results");
    r.next(1, 3);
    expect(r.e.state.phase).toBe("hiding");
  });

  it("still knows who was ready after a short drop", () => {
    const { e, ids, next, at } = results(3);
    next(0, 1);
    e.disconnect("c0", at(2));
    join(e, "c9", "Ann", 0, at(3), { token: e.player(ids[0]!)!.token });
    expect(e.view().players.map((p) => !!p.next)).toEqual([true, false, false]);
    next(1, 4);
    next(2, 5);
    expect(e.state.phase).toBe("hiding");
  });

  it("asks somebody who joins during the results as well, and gives them time", () => {
    const { e, next, at, wait } = results(1, { bots: 2 });
    expect(wait()).toBe(6);
    const late = join(e, "late", "Late", 9, at(4))!;
    expect(wait()).toBe(15);
    next(0, 5);
    expect(e.state.phase).toBe("results");
    e.message(late, { t: "next" }, at(6));
    expect(e.state.phase).toBe("hiding");
    expect(e.player(late)!.role).not.toBe("spectator");
  });

  it("does not get shorter when a friend joins or comes back while the one who was alone reads", () => {
    const { e, ids, next, at, wait } = results(1, { bots: 2 });
    e.message(ids[0]!, { t: "shop", open: true }, at(1));
    const late = join(e, "late", "Late", 9, at(20))!;
    expect([e.state.phase, wait()]).toEqual(["results", 30]);
    next(0, 21);
    expect(e.state.phase).toBe("results");
    e.message(late, { t: "next" }, at(22));
    expect(e.state.phase).toBe("hiding");
    // Back after a drop, also when the reader has gone meanwhile; closing what was open changes nothing for two.
    for (const gone of [false, true]) {
      const r = results(2, { bots: 2 });
      const token = r.e.player(r.ids[1]!)!.token;
      r.e.disconnect("c1", r.at(2));
      r.e.message(r.ids[0]!, { t: "shop", open: true }, r.at(3));
      if (gone) r.e.disconnect("c0", r.at(19));
      join(r.e, "again", "Bob", 1, r.at(20), { token });
      expect([r.e.state.phase, r.wait()]).toEqual(["results", 30]);
      if (!gone) r.e.message(r.ids[0]!, { t: "shop", open: false }, r.at(21));
      expect([r.wait(), r.phaseAt(29.9), r.phaseAt(30)]).toEqual([30, "results", "hiding"]);
    }
  });

  it("is over when the first one back is the one who was ready", () => {
    const { e, ids, next, at } = results(2, { bots: 2 });
    const token = e.player(ids[0]!)!.token;
    next(0, 1);
    e.disconnect("c0", at(2));
    e.disconnect("c1", at(3));
    expect(e.state.phase).toBe("results");
    drain(e);
    join(e, "again", "Ann", 0, at(4), { token });
    expect([e.state.phase, e.state.round]).toEqual(["hiding", 2]);
    // The page first hears who it is, then of the round.
    const kinds = sent(e, "again").map((m) => m.t);
    expect(kinds.indexOf("welcome")).toBeLessThan(kinds.lastIndexOf("room"));
    expect(kinds).toContain("welcome");
  });

  it("does not get shorter when a friend leaves", () => {
    const { e, at, wait } = results(2, { bots: 2 });
    e.disconnect("c1", at(2));
    expect(wait()).toBe(15);
  });

  it("without anybody to play with there is no timer, and Next says no; a friend who comes starts it", () => {
    const { e, next, at, wait } = results(2);
    next(0, 1);
    e.disconnect("c1", at(2));
    expect([e.state.phase, wait(), e.state.results!.autoNextAt]).toEqual(["results", null, null]);
    // What was pressed before is kept while the friend may still come back, though nothing more can be pressed.
    expect(e.view().players.map((p) => !!p.next)).toEqual([true, false]);
    drain(e);
    next(0, 20);
    expect(sent(e, "c0")).toEqual([{ t: "error", code: "not_allowed" }]);
    join(e, "c5", "Eve", 5, at(21));
    expect([e.state.phase, wait()]).toEqual(["results", 36]);
  });

  it("of two friends without bots keeps what each has pressed over a short drop of either", () => {
    // The one who pressed drops out, or the other one.
    for (const gone of [0, 1]) {
      const { e, ids, next, at } = results(2);
      const token = e.player(ids[gone]!)!.token;
      next(0, 1);
      e.disconnect(`c${gone}`, at(2));
      e.advance(at(2) + ROOM.graceMs - 1000);
      join(e, "again", names[gone]!, gone, at(2) + ROOM.graceMs - 500, { token });
      expect([e.state.phase, e.view().players.map((p) => !!p.next)], `gone ${gone}`).toEqual(["results", [true, false]]);
      next(1, 32);
      expect([e.state.phase, e.state.round], `gone ${gone}`).toEqual(["hiding", 2]);
    }
  });

  it("forgets it once the friend cannot come back, and when bots come instead", () => {
    const { e, next, at } = results(2);
    next(0, 1);
    e.disconnect("c1", at(2));
    e.advance(at(2) + ROOM.graceMs);
    expect(e.view().players.map((p) => !!p.next)).toEqual([false]);
    const r = results(2);
    r.next(0, 1);
    r.e.disconnect("c1", r.at(2));
    r.e.message(r.host, { t: "settings", bots: 1 }, r.at(5));
    expect([r.e.state.phase, !!r.e.player(r.host)!.next]).toEqual(["results", false]);
    r.next(0, 6);
    expect(r.e.state.phase).toBe("hiding");
  });

  it("starts with the first bot, and ends with the last", () => {
    const { e, host, at, wait } = results(2);
    e.disconnect("c1", at(1));
    e.advance(at(1) + ROOM.graceMs);
    expect(wait()).toBeNull();
    const t = 1 + ROOM.graceMs / 1000;
    e.message(host, { t: "settings", bots: 1 }, at(t + 1));
    expect(wait()).toBe(t + 7);
    e.message(host, { t: "settings", bots: 0 }, at(t + 4));
    expect(wait()).toBeNull();
  });

  it("only the host goes back to the lobby, and nobody starts for the others", () => {
    const { e, ids, next, at } = results(2);
    e.message(ids[0]!, { t: "start" }, at(1));
    e.message(ids[1]!, { t: "toLobby" }, at(1));
    expect(e.state.phase).toBe("results");
    next(1, 2);
    e.message(ids[0]!, { t: "toLobby" }, at(3));
    expect(e.state.phase).toBe("lobby");
    expect(e.view().players.some((p) => p.next)).toBe(false);
    // Next means nothing there.
    next(0, 4);
    next(1, 4);
    expect(e.state.phase).toBe("lobby");
  });

  it("reading the shop, the hiding places or the settings does not press Next", () => {
    const { e, ids, at, next } = results(2);
    next(0, 1);
    e.message(ids[1]!, { t: "shop", open: true }, at(2));
    e.message(ids[1]!, { t: "shop", open: false }, at(3));
    expect(e.state.phase).toBe("results");
    expect(e.view().players.map((p) => !!p.next)).toEqual([true, false]);
  });

  it("can be chosen, for one as for many", () => {
    for (const pause of [5, 15, 30] as const) for (const people of [1, 2]) expect(results(people, { bots: 2, rules: { pause } }).wait()).toBe(pause);
    // Alone the plan keeps it going for its thirty seconds, or as long as was chosen.
    const { e, ids, at, wait } = results(1, { bots: 2, rules: { pause: 5 } });
    e.message(ids[0]!, { t: "shop", open: true }, at(1));
    expect(wait()).toBe(30);
  });

  it("chosen on the results a longer one counts at once, a shorter one from the next round on", () => {
    const { e, host, set, at, wait } = results(2);
    set({ pause: 30 }, host, at(1));
    expect(wait()).toBe(30);
    set({ pause: 5 }, host, at(2));
    expect(wait()).toBe(30);
    goOn(e, at(3));
    e.endRound("hiders", at(60));
    expect(wait()).toBe(65);
  });

  it("goes on through a restart with who was ready", () => {
    const { e, next, at, opts } = results(2);
    next(0, 1);
    const back = RoomEngine.restore(e.serialize(), FLAT, at(3), new Set(["c0", "c1"]), opts);
    expect([back.state.phase, back.state.deadline]).toEqual(["results", at(15)]);
    back.message(back.players[1]!.id, { t: "next" }, at(4));
    expect(back.state.phase).toBe("hiding");
  });

  it("of a room saved before it goes on as it was", () => {
    const { e, at, opts } = results(1, { bots: 1 });
    const old = JSON.parse(e.serialize());
    delete old.pauseEnds;
    const back = RoomEngine.restore(JSON.stringify(old), FLAT, at(3), new Set(["c0"]), opts);
    back.message(back.players[0]!.id, { t: "shop", open: true }, at(4));
    back.message(back.players[0]!.id, { t: "shop", open: false }, at(5));
    expect(back.state.deadline).toBe(at(6));
  });
});

describe("the rules of a room", () => {
  it("nothing chosen is the game as it was, and sends nothing new", () => {
    const { e, set } = room(1);
    expect(e.rules).toEqual(DEFAULT_RULES);
    expect(e.view().settings).toEqual({ bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false });
    drain(e);
    set({ ...DEFAULT_RULES });
    expect(e.out.filter((o) => "msg" in o && o.msg.t !== "items")).toEqual([]);
    expect([seekingTime(137_000, "normal"), pauseMs("auto", 1), pauseMs("auto", 2), changedRules(DEFAULT_RULES)]).toEqual([137_000, ROUND.resultsAloneMs, ROUND.resultsFriendsMs, undefined]);
  });

  it("the host changes them, everybody sees them, and they can be put back", () => {
    const { e, set } = room(2);
    drain(e);
    set({ seek: "long", echo: false });
    set({ pause: 30 });
    for (const c of ["c0", "c1"]) expect(sent(e, c).at(-1)).toMatchObject({ t: "room", room: { settings: { rules: { seek: "long", echo: false, pause: 30 } } } });
    set({ ...DEFAULT_RULES });
    expect(e.view().settings).not.toHaveProperty("rules");
  });

  it("nobody else changes them, and nobody during a round", () => {
    const { e, ids, set, host } = room(2);
    set({ cage: false }, ids[1]!);
    expect(e.state.settings.rules).toBeUndefined();
    e.message(host, { t: "start" }, T0);
    set({ cage: false }, host, T0 + 100);
    e.advance(T0 + ROUND.hidingMs);
    set({ cage: false }, host, T0 + ROUND.hidingMs + 100);
    expect(e.state.settings.rules).toBeUndefined();
  });

  it("stay for the next rounds and with a new host, who may change them", () => {
    const { e, ids, set, at } = results(3, { rules: { light: "day", shop: false } });
    goOn(e, at(1));
    e.endRound("hiders", at(50));
    e.message(ids[0]!, { t: "toLobby" }, at(51));
    e.disconnect("c0", at(52));
    e.advance(at(52) + ROOM.graceMs);
    expect(e.state.hostId).toBe(ids[1]);
    expect(e.state.settings.rules).toEqual({ light: "day", shop: false });
    set({ shop: true }, ids[2]!, at(100));
    set({ light: "usual" }, ids[1]!, at(100));
    expect(e.state.settings.rules).toEqual({ shop: false });
  });

  it("take many changes in a row, but not without end; bots stay as slow as they were", () => {
    const { e, host, set } = room(2);
    e.message(host, { t: "settings", bots: 1 }, T0);
    set({ echo: false }, host, T0 + 100);
    e.message(host, { t: "settings", difficulty: "hard" }, T0 + 200);
    expect(e.state.settings).toMatchObject({ bots: 1, difficulty: "hard", rules: { echo: false } });
    e.message(host, { t: "settings", bots: 2 }, T0 + 300);
    expect(e.state.settings.bots).toBe(1);
    drain(e);
    for (let i = 0; i < 20; i++) set({ cage: i % 2 === 1 }, host, T0 + 400 + i);
    // Three of the ten were used above.
    expect(sent(e, "c0").filter((m) => m.t === "room")).toHaveLength(BOTS.settingsBurst.changes - 3);
    expect(sent(e, "c0").at(-2)).toEqual({ t: "error", code: "rate_limited" });
    set({ seek: "short" }, host, T0 + 400 + BOTS.settingsBurst.ms + 100);
    expect(e.rules.seek).toBe("short");
  });

  it("only known values get in", () => {
    expect(parseRules({ seek: "forever", pause: 7, light: "night", echo: 0, cage: false, shop: "no", speed: 9 })).toEqual({ cage: false });
    expect(parseRules(JSON.parse('{"__proto__":{"cage":false},"pause":"auto"}'))).toEqual({ pause: "auto" });
    for (const x of [null, 1, "x", []]) expect(parseRules(x)).toEqual({});
    expect(parseClientMsg('{"t":"settings","rules":{"pause":15,"seek":3}}')).toEqual({ t: "settings", rules: { pause: 15 } });
    expect(parseClientMsg('{"t":"next"}')).toEqual({ t: "next" });
    expect(['{"t":"start","bots":3}', '{"t":"start","bots":"3"}'].map(parseClientMsg)).toEqual([{ t: "start", bots: 3 }, { t: "start" }]);
    expect(parseSolo({ role: "mouse", bots: 3, rules: { echo: false, cage: true } })).toEqual({ role: "mouse", bots: 3, difficulty: "normal", rules: { echo: false } });
    expect(parseChoice({ mode: "infection", rules: { shop: false, light: "usual" }, solo: true })).toEqual({ mode: "infection", rules: { shop: false } });
    expect(parseChoice("x")).toEqual({});
    expect(rulesOf({ pause: 5 })).toEqual({ ...DEFAULT_RULES, pause: 5 });
  });

  it("a new room begins with what the device of its host remembers", () => {
    const { e } = room(1, { choice: { mode: "infection", rules: { seek: "short" } } });
    expect(e.view().settings).toMatchObject({ mode: "infection", rules: { seek: "short" } });
    expect(room(1, { choice: { mode: "infection" }, infection: false }).e.view().settings).not.toHaveProperty("mode");
  });

  it("alone they come with the round, and with Change settings", () => {
    const solo: SoloSettings = { role: "mouse", bots: 4, difficulty: "normal", rules: { seek: "long", shop: false } };
    const { e, ids, at } = results(1, { solo });
    expect(e.rules).toEqual({ ...DEFAULT_RULES, seek: "long", shop: false });
    // The sheet has them all: what it does not name is as usual again.
    e.message(ids[0]!, { t: "soloNext", solo: { role: "mouse", bots: 4, difficulty: "normal", rules: { cage: false } } }, at(3));
    expect([e.state.phase, e.rules]).toEqual(["hiding", { ...DEFAULT_RULES, cage: false }]);
  });

  it("a friend in a practice room is not started over, and the host changes the settings as in any room", () => {
    const { e, ids, at, set } = results(1, { solo: { role: "mouse", bots: 4, difficulty: "normal" } });
    join(e, "late", "Late", 9, at(1));
    drain(e);
    e.message(ids[0]!, { t: "soloNext", solo: { role: "mouse", bots: 2, difficulty: "hard" } }, at(3));
    expect([e.state.phase, e.state.settings.difficulty, sent(e, "c0")]).toEqual(["results", "normal", [{ t: "error", code: "not_allowed" }]]);
    set({ echo: false }, ids[0]!, at(4));
    expect(e.rules.echo).toBe(false);
  });

  it("survive a restart", () => {
    const { e, host, opts, set } = room(3, { map: HOUSE });
    set({ echo: false, cage: false, shop: false, seek: "short", light: "evening" });
    e.message(host, { t: "start" }, T0);
    e.advance(T0 + ROUND.hidingMs);
    const now = T0 + ROUND.hidingMs + 1000;
    e.state.checkpointAt = now;
    const back = RoomEngine.restore(e.serialize(), HOUSE, now, new Set(["c0", "c1", "c2"]), opts);
    expect([back.rules, back.state.echo, back.state.items, back.map.cage, back.state.light, back.state.phase]).toEqual([e.rules, null, null, undefined, "evening", "seeking"]);
  });
});

describe("what each rule does", () => {
  const seeking = (rules: Partial<RoomRules>, mode?: "infection") => {
    const r = room(5, { map: HOUSE, light: (n) => (n % 2 ? "evening" : "day") });
    r.set(rules);
    if (mode) r.e.message(r.host, { t: "settings", mode }, T0);
    r.e.message(r.host, { t: "start" }, T0);
    drain(r.e);
    r.e.advance(T0 + ROUND.hidingMs);
    return { ...r, cat: r.e.seeker()!, now: T0 + ROUND.hidingMs };
  };

  it("seeking time: a part of the usual one, in whole five seconds, and the finale at its end", () => {
    const usual = seeking({}).e.state.seekingMs;
    for (const seek of ["short", "long"] as const) {
      const { e, now } = seeking({ seek });
      expect(e.state.seekingMs).toBe(Math.round((usual * ROUND.seekTimes[seek]) / 5000) * 5000);
      expect(e.state.deadline).toBe(now + e.state.seekingMs);
      expect(e.finaleAt).toBeLessThan(e.state.deadline!);
      e.advance(e.state.deadline! - 1);
      expect(e.state.phase).toBe("seeking");
      e.advance(e.state.deadline!);
      expect(e.state.results!.lines.filter((l) => l.role === "hider").every((l) => l.round === 8)).toBe(true);
    }
  });

  it("no echo: nobody can call, and nobody is told of one", () => {
    const { e, cat, now } = seeking({ echo: false });
    e.message(cat.id, { t: "echo" }, now + 100);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "echo")).toBe(false);
    const usual = seeking({});
    usual.e.message(usual.cat.id, { t: "echo" }, usual.now + 100);
    expect(usual.e.out.some((o) => "msg" in o && o.msg.t === "echo")).toBe(true);
  });

  it("no cage: a caught mouse is a ghost, and the house has none", () => {
    const caught = (rules: Partial<RoomRules>, mode?: "infection") => {
      const { e, cat, now } = seeking(rules, mode);
      const mouse = e.hidersInPlay()[0]!;
      cat.pos = [...HOUSE.catSpawn.pos];
      mouse.pos = [cat.pos[0], cat.pos[1], cat.pos[2] + 0.8];
      cat.yaw = 0;
      for (const yaw of [0, Math.PI]) {
        cat.nextSwingAt = 0;
        e.startSwing(cat, yaw, now + 1000 + yaw * 1000);
        e.advance(now + 1900 + yaw * 1000);
      }
      return [e.player(mouse.id)!.role, !!e.map.cage];
    };
    expect(caught({ cage: false })).toEqual(["ghost", false]);
    expect(caught({})).toEqual(["caged", true]);
    // In Infection the rule does nothing.
    expect(caught({ cage: false }, "infection")).toEqual(caught({}, "infection"));
  });

  it("no shop: no coins for the round, no purse, nothing to buy or use, and what was paid comes back", () => {
    const { e, ids, set, at, host } = results(2);
    const cat = e.chooseSeeker(e.participants())!;
    for (const id of ids) e.player(id)!.wallet = 10;
    e.message(cat.id, { t: "buy", item: "mousetrap" }, at(1));
    expect(cat.wallet).toBe(6);
    drain(e);
    set({ shop: false }, host, at(2));
    expect([cat.wallet, cat.reserved]).toEqual([10, []]);
    expect(sent(e, cat.conn!)).toContainEqual({ t: "notice", code: "refund", params: { coins: 4 } });
    e.message(cat.id, { t: "buy", item: "popper" }, at(3));
    expect(cat.reserved).toEqual([]);
    goOn(e, at(4));
    expect(e.state.items).toBeNull();
    e.endRound("hiders", at(60));
    expect(ids.map((id) => e.player(id)!.wallet)).toEqual([10, 10]);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "purse")).toBe(false);
    // Switched on again everybody has what they had.
    set({ shop: true }, host, at(61));
    for (const c of ["c0", "c1"]) expect(sent(e, c).find((m) => m.t === "purse")).toMatchObject({ purse: { coins: 10 } });
  });

  it("light: as usual, or always the same, known before the round", () => {
    const lights = (light?: RoomRules["light"]) => {
      const r = results(2, { map: HOUSE, light: (n) => (n % 2 ? "evening" : "day"), rules: light ? { light } : {} });
      const seen = [[r.e.state.light, r.e.view().nextLight]];
      goOn(r.e, r.at(1));
      return [...seen, [r.e.state.light, !!r.e.state.lamps]];
    };
    expect(lights()).toEqual([["evening", "day"], ["day", false]]);
    expect(lights("day")).toEqual([["day", "day"], ["day", false]]);
    expect(lights("evening")).toEqual([["evening", "evening"], ["evening", true]]);
    // A map without lamps has no evening.
    expect(results(2, { rules: { light: "evening" } }).e.state.light).toBe("day");
  });

  it("all of them but the cage count in Infection", () => {
    const { e } = seeking({ seek: "short", echo: false, shop: false, light: "day" }, "infection");
    expect([!!e.state.infection, e.state.echo, e.state.items, e.state.light, e.state.seekingMs < seeking({}, "infection").e.state.seekingMs]).toEqual([true, null, null, "day", true]);
  });
});
