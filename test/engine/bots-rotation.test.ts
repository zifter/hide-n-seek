import { describe, expect, it } from "vitest";
import { ROOM, ROUND } from "../../src/shared/constants";
import { join, newRoom, T0 } from "./helpers";

function playRound(e: ReturnType<typeof newRoom>, host: string, t: number): { seeker: string; t: number } {
  if (e.state.phase !== "hiding") e.message(host, { t: "start" }, t);
  const seeker = e.seeker()!;
  const id = seeker.bot ? "bot" : seeker.id;
  const end = t + ROUND.hidingMs + e.state.seekingMs;
  e.advance(end);
  return { seeker: id, t: end };
}

describe("seeker rotation with bots (owner rule: alone with bots, bots take turns)", () => {
  it("a host alone with 3 bots in take-turns mode seeks once every 4 rounds", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    e.message(a, { t: "settings", bots: 3 }, T0);
    let t = T0;
    const seekers: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = playRound(e, a, t);
      seekers.push(r.seeker);
      t = r.t + 10;
    }
    expect(seekers).toEqual([a, "bot", "bot", "bot", a, "bot", "bot", "bot"]);
  });

  it("two humans with bots that may not seek alternate between the humans", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "B", 2)!;
    e.message(a, { t: "settings", bots: 3 }, T0);
    let t = T0;
    const seekers: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = playRound(e, a, t);
      seekers.push(r.seeker);
      t = r.t + 10;
    }
    expect(seekers).toEqual([a, b, a, b]);
  });
});

describe("solo (spec solo-play)", () => {
  it("as the seeker: the creator's join adds the bots and starts hiding at once", () => {
    const e = newRoom({ role: "seeker", bots: 5, difficulty: "normal" });
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    expect(e.state.phase).toBe("hiding");
    expect(e.bots()).toHaveLength(5);
    expect(e.seeker()!.id).toBe(a);
  });

  it("as a mouse: a bot seeks and the player is a mouse every round", () => {
    const e = newRoom({ role: "mouse", bots: 3, difficulty: "easy" });
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    let t = T0;
    for (let i = 0; i < 3; i++) {
      expect(e.seeker()!.bot).toBe(true);
      expect(e.player(a)!.role).toBe("hider");
      t += ROUND.hidingMs + e.state.seekingMs;
      e.advance(t);
      t += ROUND.resultsWithBotsMs;
      e.advance(t);
    }
  });

  it("take turns with 3 bots: the player and each bot seek once in four rounds", () => {
    const e = newRoom({ role: "turns", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const seekers = new Set<string>();
    let t = T0;
    for (let i = 0; i < 4; i++) {
      seekers.add(e.seeker()!.id);
      t += ROUND.hidingMs + e.state.seekingMs;
      e.advance(t);
      t += ROUND.resultsWithBotsMs;
      e.advance(t);
    }
    expect(seekers.size).toBe(4);
  });

  it("starts the next round by itself a few seconds after the results, and Start skips the wait", () => {
    const e = newRoom({ role: "mouse", bots: 2, difficulty: "normal" });
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    let t = T0 + ROUND.hidingMs + e.state.seekingMs;
    e.advance(t);
    expect(e.state.phase).toBe("results");
    expect(e.state.results!.autoNextAt).toBe(t + ROUND.resultsWithBotsMs);
    e.advance(t + ROUND.resultsWithBotsMs);
    expect(e.state.phase).toBe("hiding");
    expect(e.state.round).toBe(2);
    t = t + ROUND.resultsWithBotsMs + ROUND.hidingMs + e.state.seekingMs;
    e.advance(t);
    expect(e.state.phase).toBe("results");
    e.message(a, { t: "start" }, t + 500);
    expect(e.state.phase).toBe("hiding");
    expect(e.state.round).toBe(3);
  });

  it("change settings: new settings and the next round in one request", () => {
    const e = newRoom({ role: "mouse", bots: 2, difficulty: "normal" });
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const t = T0 + ROUND.hidingMs + e.state.seekingMs;
    e.advance(t);
    e.message(a, { t: "soloNext", solo: { role: "seeker", bots: 4, difficulty: "hard" } }, t + 100);
    expect(e.state.phase).toBe("hiding");
    expect(e.bots()).toHaveLength(4);
    expect(e.state.settings.difficulty).toBe("hard");
    expect(e.seeker()!.id).toBe(a);
  });

  it("a friend joining a full solo room takes the newest bot's place", () => {
    const e = newRoom({ role: "mouse", bots: 9, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const t = T0 + ROUND.hidingMs + e.state.seekingMs;
    e.advance(t);
    const newest = e.bots().at(-1)!.id;
    const colorFree = [...Array(12).keys()].find((c) => !e.players.some((p) => p.color === c))!;
    expect(join(e, "c2", "Friend", colorFree, t + 100)).toBeDefined();
    expect(e.player(newest)).toBeUndefined();
    expect(e.players).toHaveLength(ROOM.maxPlayers);
  });

  it("a creator who never arrives leaves no bots, and the room expires", () => {
    const e = newRoom({ role: "mouse", bots: 5, difficulty: "normal" });
    e.advance(T0 + ROOM.hostTicketMs);
    expect(e.bots()).toHaveLength(0);
    expect(e.expired).toBe(true);
  });

  it("the only human leaving a round with bots ends it with no points; the bots go and the room empties", () => {
    const e = newRoom({ role: "mouse", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const t = T0 + ROUND.hidingMs + 10_000;
    e.advance(t);
    e.disconnect("c1", t);
    e.advance(t + ROOM.graceMs);
    // Spec round-lifecycle: the room returns to the lobby with no players, and its expiry runs.
    expect(e.state.phase).toBe("lobby");
    expect(e.players).toHaveLength(0);
    expect(e.state.emptyUntil).toBe(t + ROOM.graceMs + ROOM.emptyRoomExpiryMs);
  });
});
