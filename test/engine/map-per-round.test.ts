import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, ROOM, ROUND } from "../../src/shared/constants";
import type { Maps } from "../../src/shared/maps/active";
import { FLAT } from "../../src/shared/maps/flat";
import type { MapDef } from "../../src/shared/maps/types";
import type { RoomView, SoloSettings } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";
import { drain, goOn, join, sent, T0 } from "./helpers";

// Three maps that differ in where the cat starts; two players take turns between a and b, more play c.
const at = (id: string, x: number): MapDef => ({ ...FLAT, id, catSpawn: { pos: [x, 0, 8], yaw: 0 } });
const all: Record<string, MapDef> = { a: at("a", 5), b: at("b", 6), c: at("c", 7) };
const maps: Maps = { byId: (id) => all[id] ?? null, next: (players, round) => (players > 2 ? "c" : round % 2 ? "a" : "b") };
const opts = { botsEnabled: true, loadWaitMs: ROUND.loadWaitMs };

const view = (e: RoomEngine): RoomView => e.view();
function room(solo: SoloSettings | null = null): RoomEngine {
  const e = RoomEngine.create("ABCD", "ticket", T0, maps, solo, opts);
  return e;
}
/** A host and a guest in the lobby. */
function pair(): { e: RoomEngine; host: string; guest: string } {
  const e = room();
  const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
  const guest = join(e, "c2", "Bob", 1)!;
  return { e, host, guest };
}

describe("the map of a round", () => {
  it("is announced in the lobby and follows the number of players", () => {
    const { e } = pair();
    expect(view(e)).toMatchObject({ phase: "lobby", nextMap: "a", starting: false });
    join(e, "c3", "Cid", 2);
    expect(view(e).nextMap).toBe("c");
    expect(sent(e, "c1").filter((m) => m.t === "room").at(-1)).toMatchObject({ room: { nextMap: "c" } });
  });

  it("changes with the round, and the next one is known as soon as a round ends", () => {
    const { e, host, guest } = pair();
    for (const p of [host, guest]) e.message(p, { t: "ready", map: "a" }, T0);
    e.message(host, { t: "start" }, T0 + 1);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "a", nextMap: "a" });
    expect(e.seeker()!.pos[0]).toBe(5);
    e.endRound("hiders", T0 + 5000);
    expect(view(e)).toMatchObject({ phase: "results", map: "a", nextMap: "b" });
    for (const p of [host, guest]) e.message(p, { t: "ready", map: "b" }, T0 + 6000);
    goOn(e, T0 + 6001);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "b" });
    expect(e.map.id).toBe("b");
    expect(e.seeker()!.pos[0]).toBe(6);
  });
});

describe("a start while somebody is still loading", () => {
  it("waits for the last player", () => {
    const { e, host, guest } = pair();
    e.message(host, { t: "ready", map: "a" }, T0);
    e.message(host, { t: "start" }, T0 + 1);
    expect(view(e)).toMatchObject({ phase: "lobby", starting: true });
    // Another map does not count, and a second press changes nothing.
    e.message(guest, { t: "ready", map: "b" }, T0 + 100);
    e.message(host, { t: "start" }, T0 + 5000);
    expect(e.nextDeadline()).toBe(T0 + 1 + ROUND.loadWaitMs);
    e.message(guest, { t: "ready", map: "a" }, T0 + 6000);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "a", starting: false });
  });

  it("waits longer for one person alone with bots, and no longer than for friends once somebody joins", () => {
    const alone = () => {
      const e = room();
      const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
      e.message(host, { t: "settings", bots: 1 }, T0);
      e.message(host, { t: "start" }, T0);
      return { e, host };
    };
    const { e, host } = alone();
    e.advance(T0 + ROUND.loadWaitAloneMs - 1);
    expect(view(e)).toMatchObject({ phase: "lobby", starting: true });
    // A phone that is turned upright again takes its word back.
    e.message(host, { t: "ready", map: "" }, T0 + ROUND.loadWaitAloneMs - 1);
    expect(view(e).starting).toBe(true);
    e.advance(T0 + ROUND.loadWaitAloneMs);
    expect(view(e).phase).toBe("hiding");
    const { e: f } = alone();
    join(f, "c2", "Bob", 1, T0 + 20_000);
    expect(f.nextDeadline()).toBe(T0 + 20_000 + ROUND.loadWaitMs);
  });

  it("who leaves while the round waits for them alone leaves an ordinary lobby behind", () => {
    for (const left of [true, false]) {
      const e = room();
      const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
      e.message(host, { t: "settings", bots: 3 }, T0);
      e.message(host, { t: "start" }, T0);
      expect(view(e).starting).toBe(true);
      e.disconnect("c1", T0 + 5000, left);
      if (!left) e.advance(T0 + 5000 + ROOM.graceMs);
      expect(e.state).toMatchObject({ phase: "lobby", starting: false, deadline: null, players: [] });
      // Somebody else comes: nothing starts by itself.
      const next = join(e, "c2", "Bob", 1, T0 + 40_000)!;
      e.message(next, { t: "ready", map: view(e).nextMap }, T0 + 40_100);
      e.advance(T0 + 40_000 + ROUND.loadWaitAloneMs);
      expect(view(e)).toMatchObject({ phase: "lobby", starting: false });
      e.message(next, { t: "start" }, T0 + 200_000);
      expect(view(e).phase).toBe("hiding");
    }
  });

  it("a friend who comes while it waits and leaves again does not hold it up", () => {
    // `turned`: the first one had said that it is ready, for the friend's sake or because the phone is turned.
    for (const turned of [true, false]) {
      const e = room();
      const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
      e.message(host, { t: "settings", bots: 3 }, T0);
      e.message(host, { t: "start" }, T0);
      join(e, "c2", "Bob", 1, T0 + 3000);
      if (turned) e.message(host, { t: "ready", map: view(e).nextMap }, T0 + 3100);
      expect(view(e).starting).toBe(true);
      e.disconnect("c2", T0 + 4000, true);
      expect(view(e)).toMatchObject(turned ? { phase: "hiding" } : { phase: "lobby", starting: true });
      if (!turned) e.message(host, { t: "ready", map: view(e).nextMap }, T0 + 5000);
      expect(view(e)).toMatchObject({ phase: "hiding", starting: false });
    }
  });

  it("the first one leaves and the friend who has just come plays on", () => {
    const e = room();
    const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
    e.message(host, { t: "settings", bots: 3 }, T0);
    e.message(host, { t: "start" }, T0);
    const friend = join(e, "c2", "Bob", 1, T0 + 3000)!;
    e.disconnect("c1", T0 + 4000, true);
    expect(e.state).toMatchObject({ starting: true, hostId: friend, deadline: T0 + 3000 + ROUND.loadWaitMs });
    e.message(friend, { t: "ready", map: view(e).nextMap }, T0 + 5000);
    expect(view(e)).toMatchObject({ phase: "hiding", starting: false });
  });

  it("goes ahead after the limit", () => {
    const { e, host } = pair();
    e.message(host, { t: "start" }, T0);
    e.advance(T0 + ROUND.loadWaitMs - 1);
    expect(view(e).phase).toBe("lobby");
    e.advance(T0 + ROUND.loadWaitMs);
    expect(view(e)).toMatchObject({ phase: "hiding", starting: false, deadline: T0 + ROUND.loadWaitMs + ROUND.hidingMs });
  });

  it("does not wait for a player who drops out", () => {
    const e = room();
    const ids = ["Ann", "Bob", "Cid"].map((n, i) => join(e, `c${i}`, n, i, T0, i ? {} : { ticket: "ticket" })!);
    e.message(ids[0]!, { t: "ready", map: "a" }, T0);
    e.message(ids[1]!, { t: "ready", map: "a" }, T0);
    e.message(ids[0]!, { t: "start" }, T0);
    expect(view(e)).toMatchObject({ starting: true, nextMap: "c" });
    // Two are left: their map is another one, and both have it.
    e.disconnect("c2", T0 + 10);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "a" });
  });

  it("counts the bots that come back with the first player of an empty room", () => {
    const e = room();
    const host = join(e, "c1", "Ann", 0, T0, { ticket: "ticket" })!;
    e.message(host, { t: "settings", bots: 3 }, T0 + 5000);
    e.disconnect("c1", T0 + 6000);
    e.advance(T0 + 6000 + ROOM.graceMs);
    expect(e.bots()).toHaveLength(0);
    const back = join(e, "c2", "Ann", 0, T0 + 7000 + ROOM.graceMs)!;
    // Already the welcome names the map for four.
    expect(sent(e, "c2").find((m) => m.t === "welcome")).toMatchObject({ room: { nextMap: "c" } });
    e.message(back, { t: "start" }, T0 + 8000 + ROOM.graceMs);
    expect(view(e)).toMatchObject({ phase: "lobby", starting: true, nextMap: "c" });
    e.message(back, { t: "ready", map: "c" }, T0 + 8100 + ROOM.graceMs);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "c" });
  });

  it("goes on after a restart that lost the loading player", () => {
    const e = room();
    const ids = ["Ann", "Bob", "Cid"].map((n, i) => join(e, `c${i}`, n, i, T0, i ? {} : { ticket: "ticket" })!);
    e.message(ids[0]!, { t: "ready", map: "a" }, T0);
    e.message(ids[1]!, { t: "ready", map: "a" }, T0);
    e.message(ids[0]!, { t: "start" }, T0);
    const back = RoomEngine.restore(e.serialize(), maps, T0 + 100, new Set(["c0", "c1"]), opts);
    expect(view(back)).toMatchObject({ phase: "hiding", map: "a" });
  });

  it("goes back to the lobby when too few are left", () => {
    const { e, host } = pair();
    e.message(host, { t: "ready", map: "a" }, T0);
    e.message(host, { t: "start" }, T0);
    e.disconnect("c2", T0 + 10);
    expect(view(e)).toMatchObject({ phase: "lobby", starting: false, deadline: null });
  });

  it("asks a reloaded page again", () => {
    const { e, host, guest } = pair();
    for (const p of [host, guest]) e.message(p, { t: "ready", map: "a" }, T0);
    const token = e.player(guest)!.token;
    e.disconnect("c2", T0 + 10);
    join(e, "c9", "Bob", 1, T0 + 20, { token });
    e.message(host, { t: "start" }, T0 + 30);
    expect(view(e).starting).toBe(true);
  });

  it("holds the automatic next round of a room with bots", () => {
    const e = room({ role: "mouse", bots: 1, difficulty: "normal" });
    const id = e.join("c1", { t: "join", v: PROTOCOL_VERSION, name: "Ann", color: 0, ticket: "ticket", ready: "a" }, T0).playerId!;
    // It had the map before it joined.
    expect(view(e)).toMatchObject({ phase: "hiding", map: "a" });
    e.endRound("hiders", T0 + 1000);
    e.advance(T0 + 1000 + ROUND.resultsAloneMs);
    expect(view(e)).toMatchObject({ phase: "results", starting: true, nextMap: "b", results: { autoNextAt: null } });
    e.message(id, { t: "ready", map: "b" }, T0 + 8000);
    expect(view(e)).toMatchObject({ phase: "hiding", map: "b" });
  });
});

describe("a restart", () => {
  it("keeps the map of a running round", () => {
    const { e, host } = pair();
    e.message(host, { t: "start" }, T0);
    e.advance(T0 + ROUND.loadWaitMs);
    const back = RoomEngine.restore(e.serialize(), maps, T0 + ROUND.loadWaitMs + 100, new Set(["c1", "c2"]), opts);
    expect(back.map.id).toBe("a");
    expect(view(back).phase).toBe("hiding");
  });

  it("ends a round whose map a new version no longer has", () => {
    const { e, host } = pair();
    e.message(host, { t: "start" }, T0);
    e.advance(T0 + ROUND.loadWaitMs);
    drain(e);
    const other: Maps = { byId: (id) => (id === "c" ? all.c! : null), next: () => "c" };
    const back = RoomEngine.restore(e.serialize(), other, T0 + ROUND.loadWaitMs + 100, new Set(["c1", "c2"]), opts);
    expect(view(back)).toMatchObject({ phase: "results", results: { outcome: "cold" }, nextMap: "c" });
  });

  it("takes a room saved before maps had a turn", () => {
    const { e } = pair();
    const { map: _map, nextMap: _next, ...old } = JSON.parse(e.serialize()) as Record<string, unknown>;
    expect(view(RoomEngine.restore(JSON.stringify(old), maps, T0 + 1, new Set(["c1", "c2"]), opts))).toMatchObject({ phase: "lobby", nextMap: "a" });
  });
});
