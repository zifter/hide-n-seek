// Who leaves the room on purpose is out of the round at once (OpenSpec playtest-fixes-room); a lost connection still has its
// grace period. And who gets which colour and which bot name.
import { describe, expect, it } from "vitest";
import { BOTS, CHEESE, INFECTION, PROTOCOL_VERSION, ROOM, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import { putIn, setFree } from "../../src/worker/cage";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, newRoom, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const START = T0 + ROUND.hidingMs;
const AT = START + 20_000;

/** One cat, the host, and `mice` mice, all people, while the cat seeks. */
function seeking(mice: number, mode: "hide" | "infection" = "hide") {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => "day" as const, cage: true, infection: true, economy: true };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const all = Array.from({ length: mice + 1 }, (_, i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!);
  const [cat, ...m] = all as [Player, ...Player[]];
  e.message(cat.id, { t: "settings", seekerMode: "host", mode }, T0);
  expect(e.start(T0)).toBe(true);
  e.advance(START);
  all.forEach((p, i) => Object.assign(p, { pos: [i * 5, 20, 0] as Vec3, groundY: 20, air: false }));
  const cage = (p: Player, at: number) => {
    p.caughtAt = at - START;
    putIn(e, p, at);
  };
  const leave = (p: Player, at = AT) => e.disconnect(p.conn!, at, true);
  const line = (p: Player) => e.state.results!.lines.find((l) => l.id === p.id)!;
  const notices = (conn: string) => sent(e, conn).flatMap((x) => (x.t === "notice" ? [`${x.code} ${x.params?.name}`] : []));
  drain(e);
  return { e, cat, m, cage, leave, line, notices };
}

describe("leaving the room", () => {
  it("a mouse is out at once: nobody counts it, everybody is told, and its time is the time it left", () => {
    const { e, cat, m, leave, line, notices } = seeking(3);
    leave(m[0]!);
    expect(e.hidersInPlay()).toEqual([m[1], m[2]]);
    expect(e.view().players.map((p) => p.id)).not.toContain(m[0]!.id);
    expect([notices(cat.conn!), notices(m[1]!.conn!)]).toEqual([["forfeit P1"], ["forfeit P1"]]);
    e.advance(START + e.state.seekingMs);
    expect(line(m[0]!)).toMatchObject({ forfeited: true, caughtAt: 20_000, round: 0 });
  });

  it("the round ends when the last friend of a caged mouse leaves", () => {
    const { e, m, cage, leave } = seeking(2);
    cage(m[0]!, START + 9000);
    leave(m[1]!);
    expect(e.state.results).toMatchObject({ outcome: "seeker" });
  });

  it("a caged mouse leaves its place, stays caught, and the others are told in the same words", () => {
    const { e, cat, m, cage, leave, line, notices } = seeking(3);
    cage(m[0]!, START + 9000);
    leave(m[0]!);
    expect(e.players.filter((p) => p.role === "caged")).toEqual([]);
    expect([e.state.phase, notices(cat.conn!)]).toEqual(["seeking", ["forfeit P1"]]);
    e.advance(START + e.state.seekingMs);
    expect(line(m[0]!)).toMatchObject({ forfeited: false, caughtAt: 9000 });
  });

  it("a carrier leaves the cheese where it was", () => {
    const { e, m, leave } = seeking(2);
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: m[0]!.id });
    leave(m[0]!);
    expect(e.state.cheese[0]).toMatchObject({ state: "dropped", carrier: null, pos: m[0]!.pos, returnAt: AT + CHEESE.returnMs });
  });

  it("the cat, who is the host: the round ends at once and somebody else is host", () => {
    const { e, cat, m, leave, notices } = seeking(2);
    leave(cat);
    expect([e.state.results?.outcome, e.state.hostId]).toEqual(["aborted", m[0]!.id]);
    expect(notices(m[0]!.conn!)).toEqual(["newHost P1"]);
    expect(e.player(cat.id)).toBeUndefined();
  });

  it("Infection: the last one who is really there is the last mouse, at once", () => {
    const { e, m, leave } = seeking(5, "infection");
    for (const p of m.slice(0, 3)) leave(p);
    expect(e.state.infection!.last).toBeNull();
    leave(m[3]!);
    expect(e.state.infection!.last).toEqual({ id: m[4]!.id, at: AT });
    expect(e.state.deadline).toBe(AT + INFECTION.huntMs);
    leave(m[4]!, AT + 1000);
    expect(e.state.results!.lines.some((l) => l.won)).toBe(false);
  });

  it("Infection: a cat that leaves in the middle of a swing catches nobody any more", () => {
    const { e, cat, m, leave } = seeking(5, "infection");
    Object.assign(m[0]!, { role: "seeker", turnedAt: START + 1 });
    e.state.infection!.turned.push({ id: m[0]!.id, by: cat.id, at: START + 1 });
    cat.swing = { at: AT + 100 };
    leave(cat);
    expect([cat.swing, e.state.phase]).toEqual([null, "seeking"]);
  });

  it("alone with bots the round ends, and the room waits its usual time for somebody", () => {
    const e = newRoom({ role: "mouse", bots: 3, difficulty: "normal" });
    join(e, "c", "A", 1, T0, { ticket: "ticket" });
    e.disconnect("c", T0 + 5000, true);
    expect([e.state.phase, e.players.length, e.state.emptyUntil]).toEqual(["lobby", 0, T0 + 5000 + ROOM.emptyRoomExpiryMs]);
  });

  it("the end of the round and the leaving at the same time: gone from the results, and nobody waits for them", () => {
    const { e, m, leave } = seeking(2);
    e.advance(START + e.state.seekingMs);
    leave(m[0]!, START + e.state.seekingMs + 10);
    expect([e.state.phase, e.player(m[0]!.id)]).toEqual(["results", undefined]);
  });

  it("a lost connection keeps the seat for the grace period as before", () => {
    const { e, m } = seeking(3);
    e.disconnect(m[0]!.conn!, AT);
    e.advance(AT + ROOM.graceMs - 1);
    expect(e.hidersInPlay()).toContain(m[0]);
    e.advance(AT + ROOM.graceMs);
    expect(e.hidersInPlay()).not.toContain(m[0]);
  });
});

describe("caught and freed", () => {
  it("the results tell who was caught and freed, but not of one that was caught again", () => {
    const { e, m, cage, line } = seeking(4);
    cage(m[0]!, START + 3000);
    cage(m[1]!, START + 3000);
    setFree(e, m[2]!, START + 9000);
    Object.assign(m[1]!, { role: "ghost", caughtAt: 12_000 });
    e.advance(START + e.state.seekingMs);
    expect(m.map((p) => line(p).freed)).toEqual([true, undefined, undefined, undefined]);
    expect(line(m[1]!).caughtAt).toBe(12_000);
  });
});

describe("colours and bot names", () => {
  const joinAny = (e: RoomEngine, conn: string, color: number, anyColor?: true) => e.join(conn, { t: "join", v: PROTOCOL_VERSION, name: conn, color, anyColor }, T0);

  it("who has not picked a colour gets a free one, who has is asked again", () => {
    const e = newRoom();
    const colors = ["a", "b", "c"].map((c) => e.player(joinAny(e, c, 0, true).playerId!)!.color);
    expect(new Set(colors).size).toBe(3);
    drain(e);
    expect(joinAny(e, "d", 0).ok).toBe(false);
    expect(sent(e, "d")).toContainEqual({ t: "error", code: "color_taken", taken: [...colors].sort((x, y) => x - y) });
  });

  it("bots have different names whatever comes and goes", () => {
    const e = newRoom();
    join(e, "c1", "A", 1, T0, { ticket: "ticket" });
    for (const n of [9, 3, 9, 1, 8, 2, 9]) {
      e.setBotCount(n, T0);
      const names = e.bots().map((b) => b.botName!);
      expect(new Set(names).size, String(n)).toBe(n);
      expect(names.every((x) => x >= 1 && x <= BOTS.names)).toBe(true);
    }
  });
});

describe("the bots that come with a start", () => {
  it("Next of the host brings them too, a guest's does not, and both keep to what a room can hold", () => {
    const { e, cat, m } = seeking(2);
    e.advance(START + e.state.seekingMs);
    const at = START + e.state.seekingMs + 100;
    e.message(m[0]!.id, { t: "next", bots: 5 }, at);
    expect([e.bots().length, m[0]!.next]).toEqual([0, true]);
    e.message(m[1]!.id, { t: "next" }, at);
    e.message(cat.id, { t: "next", bots: 40 }, at);
    expect([e.state.phase, e.bots().length]).toEqual(["hiding", ROOM.maxPlayers - 3]);
  });
  it("a start that cannot be changes nothing", () => {
    const e = newRoom();
    const id = join(e, "c", "A", 1, T0, { ticket: "ticket" })!;
    e.message(id, { t: "settings", bots: 2 }, T0);
    e.message(id, { t: "start", bots: 0 }, T0 + 1);
    expect([e.state.phase, e.state.settings.bots, sent(e, "c").at(-1)]).toEqual(["lobby", 2, { t: "error", code: "not_allowed" }]);
  });
});
