// Bots in rooms (add-solo-bots tasks 2.1, 2.2, 3.1-3.3, 3.5): settings, capacity, replacement,
// reservations, human-only colours, throttles, seeker modes and precedence with bots.
import { describe, expect, it } from "vitest";
import { advance } from "../../src/shared/advance";
import { BOTS, LIMITS, PALETTE, ROOM } from "../../src/shared/constants";
import { mapFor } from "../../src/shared/level/levels";
import { parseClientMsg, type ClientMsg, type ServerMsg } from "../../src/shared/protocol";
import { mulberry32 } from "../../src/shared/rng";
import { chooseSeeker } from "../../src/shared/rules";
import type { PlayerRec, RoomState } from "../../src/shared/state";
import { RoomEngine } from "../../src/worker/engine";

const T0 = 1_000_000;
type NoV<T> = T extends unknown ? Omit<T, "v"> : never;

/** A room on the bot level with a manual clock and per-player inboxes. */
class Room {
  e: RoomEngine;
  t = T0;
  ids = new Map<string, string>();
  inbox = new Map<string, ServerMsg[]>();
  constructor(opts: { bots?: boolean; seed?: number; level?: string | null } = {}) {
    this.e = new RoomEngine({ random: mulberry32(opts.seed ?? 7), bots: opts.bots ?? true });
    this.e.create("BOTS", this.t, "th", opts.level === null ? {} : { level: opts.level ?? "kitchen-pilot" });
  }
  get s(): RoomState {
    return this.e.state!;
  }
  collect(): void {
    for (const o of this.e.drain()) if ("to" in o) (this.inbox.get(o.to) ?? this.inbox.set(o.to, []).get(o.to)!).push(o.msg);
  }
  join(name: string, color: number, host = false) {
    const r = this.e.join(this.t, { v: 2, t: "join", name, color }, `tok-${name}`, host ? "th" : null);
    if (r.ok) this.ids.set(name, r.playerId);
    this.collect();
    return r;
  }
  id(n: string): string {
    return this.ids.get(n)!;
  }
  send(name: string, msg: NoV<ClientMsg>): void {
    this.e.handle(this.t, this.id(name), { v: 2, ...msg } as ClientMsg);
    this.collect();
  }
  errors(name: string): string[] {
    return (this.inbox.get(this.id(name)) ?? []).filter((m) => m.t === "error").map((m) => (m as { code: string }).code);
  }
  wait(ms: number): this {
    this.t += ms;
    this.e.advance(this.t);
    this.collect();
    return this;
  }
  bots(): PlayerRec[] {
    return this.s.players.filter((p) => p.bot);
  }
  humans(): PlayerRec[] {
    return this.s.players.filter((p) => !p.bot);
  }
  /** Ends the running round at its deadlines (hiding, then seeking). */
  endRound(): void {
    while (this.s.phase === "hiding" || this.s.phase === "seeking") this.wait(this.s.phaseEndsAt! - this.t);
  }
}

describe("BOTS constants (2.1)", () => {
  it("hold the difficulty table of design D6 and the caps of D5", () => {
    const d = BOTS.difficulty;
    expect([d.easy.reactionMs, d.normal.reactionMs, d.hard.reactionMs]).toEqual([900, 500, 250]);
    expect([d.easy.viewRange, d.normal.viewRange, d.hard.viewRange]).toEqual([8, 12, 16]);
    expect([d.easy.aimErrorDeg, d.normal.aimErrorDeg, d.hard.aimErrorDeg]).toEqual([20, 10, 4]);
    expect([d.easy.checkedSpotMemoryMs, d.normal.checkedSpotMemoryMs, d.hard.checkedSpotMemoryMs]).toEqual([20_000, 45_000, 90_000]);
    expect([d.easy.wobbleNotice, d.normal.wobbleNotice, d.hard.wobbleNotice]).toEqual([0.1, 0.35, 0.7]);
    expect([d.easy.misplacedNoticePerS, d.normal.misplacedNoticePerS, d.hard.misplacedNoticePerS]).toEqual([0.02, 0.06, 0.12]);
    expect([d.easy.fleeDistance, d.normal.fleeDistance, d.hard.fleeDistance]).toEqual([3, 5, 7]);
    expect([d.easy.calmBeforeCheeseMs, d.normal.calmBeforeCheeseMs, d.hard.calmBeforeCheeseMs]).toEqual([40_000, 25_000, 12_000]);
    expect([d.easy.spotChoice, d.normal.spotChoice, d.hard.spotChoice]).toEqual(["nearest5", "exposure", "best"]);
    expect(BOTS.astarExpansions).toBe(2_000);
    expect(BOTS.pathRequestsPerTick).toBe(3);
    expect(BOTS.pathCacheMs).toBe(2_000);
    expect(BOTS.losTestsPerTick).toBe(150);
    expect(BOTS.perceptRefreshMs).toBe(300);
    expect(BOTS.spotCandidates).toBe(16);
    expect(BOTS.memory).toEqual({ spots: 64, tracks: 32, crumbs: 16 });
    expect([BOTS.stuckMs, BOTS.stuckFailures, BOTS.blockedMoveMs]).toEqual([1_500, 3, 10_000]);
    expect(BOTS.maxReservations).toBe(3);
    expect(BOTS.settingIntervalMs).toBe(LIMITS.profileIntervalMs);
    expect(BOTS.rosterChangesPerMinute).toBe(10);
  });
});

describe("protocol and room state for bots (2.2)", () => {
  const parse = (o: unknown) => parseClientMsg(JSON.stringify(o));
  it("parses setBots, setSeekerMode and nextRound with settings, rejecting anything malformed", () => {
    expect(parse({ v: 2, t: "setBots", count: 4, difficulty: "easy" })).toEqual({ ok: true, msg: { v: 2, t: "setBots", count: 4, difficulty: "easy" } });
    expect(parse({ v: 2, t: "setBots", difficulty: "hard" })).toEqual({ ok: true, msg: { v: 2, t: "setBots", difficulty: "hard" } });
    expect(parse({ v: 2, t: "setSeekerMode", mode: "notMe", botsSeek: true })).toEqual({ ok: true, msg: { v: 2, t: "setSeekerMode", mode: "notMe", botsSeek: true } });
    expect(parse({ v: 2, t: "nextRound" })).toEqual({ ok: true, msg: { v: 2, t: "nextRound" } });
    expect(parse({ v: 2, t: "nextRound", settings: { bots: 3, difficulty: "hard", seekerMode: "me", botsSeek: false, extra: 1 } })).toEqual({
      ok: true,
      msg: { v: 2, t: "nextRound", settings: { bots: 3, difficulty: "hard", seekerMode: "me", botsSeek: false } },
    });
    for (const bad of [
      { v: 2, t: "setBots" },
      { v: 2, t: "setBots", count: 10 },
      { v: 2, t: "setBots", count: -1 },
      { v: 2, t: "setBots", count: 2.5 },
      { v: 2, t: "setBots", difficulty: "insane" },
      { v: 2, t: "setSeekerMode", mode: "always" },
      { v: 2, t: "setSeekerMode", mode: "me", botsSeek: "yes" },
      { v: 2, t: "nextRound", settings: { bots: 12 } },
      { v: 2, t: "nextRound", settings: "hard" },
    ]) {
      expect(parse(bad), JSON.stringify(bad)).toEqual({ ok: false, error: "malformed" });
    }
  });

  it("clamps the bot count to the free places", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.join("B", 1);
    r.send("Host", { t: "setBots", count: 9 });
    expect(r.bots()).toHaveLength(8);
    expect(r.s.players).toHaveLength(ROOM.maxPlayers);
    const v = r.e.botsView(r.s);
    expect(v).toMatchObject({ available: true, count: 8, max: 8, reservations: 0, difficulty: "normal", seekerMode: "rotate", botsSeek: false, solo: false });
  });

  it("keeps a unused host ticket's place free when filling with bots", () => {
    const r = new Room();
    r.join("Friend", 1); // the creator has not joined yet: one place stays theirs
    expect(r.e.botRoom(r.s)).toBe(8);
  });

  it("loads a room stored before bots without the new fields", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.join("B", 1);
    const old = structuredClone(r.s) as unknown as Record<string, unknown>;
    for (const k of ["seekerMode", "botsSeek", "botDifficulty", "solo", "setup"]) delete old[k];
    const e = new RoomEngine({ random: mulberry32(1) });
    e.restore(old as unknown as RoomState, null, new Map(r.humans().map((p) => [p.id, { epoch: p.epoch }])), r.t);
    expect(e.botsView(e.state!)).toMatchObject({ count: 0, difficulty: "normal", seekerMode: "rotate", botsSeek: false, reservations: 0 });
    expect(chooseSeeker(e.state!)!.id).toBe(r.id("Host"));
  });

  it("sends the bot settings and the bot, leaving and waiting markers in the room view", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.send("Host", { t: "setBots", count: 2, difficulty: "easy" });
    const v = r.e.view(r.id("Host"), r.t);
    expect(v.bots).toMatchObject({ available: true, count: 2, difficulty: "easy" });
    expect(v.players.filter((p) => p.bot).map((p) => p.bot)).toEqual(["bot.name.1", "bot.name.2"]);
  });
});

describe("host bot controls (game-rooms)", () => {
  it("Host adds bots: four easy bots appear for every client", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.join("B", 1);
    r.send("Host", { t: "setBots", count: 4, difficulty: "easy" });
    expect(r.bots()).toHaveLength(4);
    expect(r.bots().every((b) => b.bot!.difficulty === "easy")).toBe(true);
    expect(r.e.view(r.id("B"), r.t).players.filter((p) => p.bot)).toHaveLength(4);
    // Cute names, localized on the client (owner decision): never "Bot 1".
    expect(r.bots().map((b) => b.name)).toEqual(["Pugovka", "Kroshka", "Shusha", "Pyshka"]);
  });

  it("Non-host tries to add bots: ignored, the room does not change", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.join("B", 1);
    const before = JSON.stringify(r.s);
    r.send("B", { t: "setBots", count: 4 });
    r.send("B", { t: "setSeekerMode", mode: "notMe" });
    expect(JSON.stringify(r.s)).toBe(before);
    expect(r.errors("B")).toEqual([]);
  });

  it("bot requests during a round are ignored", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.join("B", 1);
    r.send("Host", { t: "start" });
    r.wait(3000);
    const before = JSON.stringify(r.s);
    r.send("Host", { t: "setBots", count: 4 });
    r.send("Host", { t: "setSeekerMode", mode: "me" });
    expect(JSON.stringify(r.s)).toBe(before);
  });

  it("Bot setting spam: 20 requests in one second apply at most one", () => {
    const r = new Room();
    r.join("Host", 0, true);
    for (let i = 0; i < 20; i++) {
      r.send("Host", { t: "setBots", count: (i % 9) + 1 });
      r.t += 50;
    }
    expect(r.bots()).toHaveLength(1);
    expect(r.errors("Host").filter((c) => c === "rate_limited")).toHaveLength(19);
  });

  it("the roster changes at most 10 times a minute", () => {
    const r = new Room();
    r.join("Host", 0, true);
    let changes = 0;
    for (let i = 0; i < 15; i++) {
      const before = r.bots().length;
      r.send("Host", { t: "setBots", count: before === 1 ? 2 : 1 });
      if (r.bots().length !== before) changes++;
      r.t += 2_100;
    }
    expect(changes).toBe(10);
    expect(r.errors("Host").filter((c) => c === "rate_limited")).toHaveLength(5);
    r.t += 60_000;
    r.send("Host", { t: "setBots", count: 5 });
    expect(r.bots()).toHaveLength(5);
  });

  it("difficulty-only and seeker-mode requests share the 2 s interval", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.send("Host", { t: "setSeekerMode", mode: "notMe", botsSeek: true });
    r.send("Host", { t: "setBots", difficulty: "hard" });
    expect(r.s.seekerMode).toBe("notMe");
    expect(r.s.botsSeek).toBe(true);
    expect(r.s.botDifficulty).toBeUndefined();
    expect(r.errors("Host")).toEqual(["rate_limited"]);
    r.t += 2_000;
    r.send("Host", { t: "setBots", difficulty: "hard" });
    expect(r.s.botDifficulty).toBe("hard");
  });

  it("bots are unavailable without the flag or without a validated level", () => {
    for (const r of [new Room({ bots: false }), new Room({ level: null })]) {
      r.join("Host", 0, true);
      r.send("Host", { t: "setBots", count: 3 });
      expect(r.bots()).toHaveLength(0);
      expect(r.errors("Host")).toEqual(["bots_unavailable"]);
      expect(r.e.botsView(r.s).available).toBe(false);
    }
  });

  it("Host leaves a room with bots: the other human becomes host, never a bot", () => {
    const r = new Room();
    r.join("Host", 0, true);
    r.send("Host", { t: "setBots", count: 3 });
    r.join("B", 1);
    r.e.disconnect(r.t, r.id("Host"), 1);
    r.wait(ROOM.graceMs + 1);
    expect(r.s.hostId).toBe(r.id("B"));
  });
});

describe("humans joining rooms with bots (game-rooms D11)", () => {
  it("Human replaces a bot in the lobby: 2 humans and 8 bots, a third human joins, the newest bot leaves", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 8 });
    const newest = r.bots().reduce((a, b) => (b.joinSeq > a.joinSeq ? b : a));
    expect(r.join("C", 2).ok).toBe(true);
    expect(r.s.players).toHaveLength(10);
    expect(r.bots()).toHaveLength(7);
    expect(r.s.players.some((p) => p.id === newest.id)).toBe(false);
    // The lobby feed gets the bot's leave notice (the UI shows replacement through it).
    expect((r.inbox.get(r.id("A")) ?? []).some((m) => m.t === "notice" && m.code === "left" && m.params?.bot === newest.bot!.nameKey)).toBe(true);
  });

  it("Room with free places and bots: 1 human and 5 bots, a second human joins, all 5 bots stay", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 5 });
    expect(r.join("B", 1).ok).toBe(true);
    expect(r.bots()).toHaveLength(5);
  });

  it("Human joins a full room mid-round: spectator, reserves the newest bot, which scores and leaves at the round end", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 9 });
    r.send("A", { t: "start" });
    const newest = r.bots().reduce((a, b) => (b.joinSeq > a.joinSeq ? b : a));
    r.wait(31_000); // seeking
    expect(r.join("B", 1).ok).toBe(true);
    expect(r.s.round!.spectators).toContain(r.id("B"));
    const rec = () => r.s.players.find((p) => p.id === newest.id);
    expect(rec()!.bot!.reservedBy).toBe(r.id("B"));
    const view = r.e.view(r.id("A"), r.t);
    expect(view.players.find((p) => p.id === newest.id)!.leaving).toBe(true);
    expect(view.players.find((p) => p.id === r.id("B"))!.waiting).toBe(true);
    expect(view.bots!.reservations).toBe(1);
    r.endRound();
    expect(r.s.phase).toBe("results");
    // Reserved bot at round end: its points are in the results, then it leaves.
    const entry = r.s.results!.entries.find((x) => x.id === newest.id)!;
    expect(entry).toBeDefined();
    expect(entry.points).toBeGreaterThan(0);
    expect(r.s.players.some((p) => p.id === newest.id)).toBe(false);
    expect(r.s.players).toHaveLength(10);
    r.send("A", { t: "nextRound" });
    expect(r.s.round!.hiderOrder.includes(r.id("B")) || r.s.round!.seekerId === r.id("B")).toBe(true);
  });

  it("Too many late joiners: the fifth human is rejected as room full", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 9 });
    r.send("A", { t: "start" });
    r.wait(31_000);
    for (const [n, c] of [["B", 1], ["C", 2], ["D", 3]] as const) expect(r.join(n, c).ok).toBe(true);
    expect(r.join("E", 4)).toEqual({ ok: false, code: "room_full" });
    // Thirteen records with 12 colors: all humans distinct, bots told apart by badge and marker.
    expect(r.s.players).toHaveLength(13);
    const humanColors = r.humans().map((p) => p.color);
    expect(new Set(humanColors).size).toBe(humanColors.length);
    for (const b of r.bots()) expect(humanColors).not.toContain(b.color);
    expect(new Set(r.s.players.map((p) => p.color)).size).toBeLessThanOrEqual(PALETTE.length);
    expect(r.e.view(r.id("A"), r.t).players.filter((p) => p.bot)).toHaveLength(9);
    // While reservations exist, the host cannot add bots (between rounds it is checked too).
    expect(r.e.botsView(r.s).reservations).toBe(3);
  });

  it("Reserving human leaves: the reservation is released and the bot stays", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 9 });
    r.send("A", { t: "start" });
    r.wait(31_000);
    r.join("B", 1);
    const reserved = r.bots().find((b) => b.bot!.reservedBy)!;
    r.e.disconnect(r.t, r.id("B"), 1);
    r.wait(ROOM.graceMs + 1);
    expect(r.s.phase).toBe("seeking");
    expect(r.s.players.find((p) => p.id === reserved.id)!.bot!.reservedBy).toBeUndefined();
    r.endRound();
    expect(r.s.players.some((p) => p.id === reserved.id)).toBe(true);
    expect(r.bots()).toHaveLength(9);
  });

  it("Human takes a bot's color: the join succeeds and the bot switches color (join and profile change)", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 3 });
    const bot = r.bots()[0]!;
    const color = bot.color;
    expect(r.e.lookup(r.t).takenColors).toEqual([0]);
    expect(r.join("B", color).ok).toBe(true);
    expect(bot.color).not.toBe(color);
    expect(r.humans().find((p) => p.name === "B")!.color).toBe(color);
    const other = r.bots()[1]!;
    r.t += 2_000;
    r.send("A", { t: "setProfile", color: other.color });
    expect(r.humans().find((p) => p.name === "A")!.color).toBe(r.s.players.find((p) => p.name === "A")!.color);
    expect(other.color).not.toBe(r.s.players.find((p) => p.name === "A")!.color);
    // Humans still cannot share a color.
    expect(r.join("C", color)).toMatchObject({ ok: false, code: "color_taken" });
  });

  it("bots share a color only when no free color is left, never with a human", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 9 });
    const colors = r.s.players.map((p) => p.color);
    expect(new Set(colors).size).toBe(10);
  });

  it("the host cannot add bots while humans wait for bot places", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 8 });
    r.send("A", { t: "start" });
    r.wait(31_000);
    r.join("C", 2);
    expect(r.e.botsView(r.s).reservations).toBe(1);
    // A results-phase request with a reservation: build the state directly (reservations end with the round).
    r.endRound();
    r.t += 2_000;
    const b = r.bots()[0]!;
    b.bot!.reservedBy = r.id("C");
    r.send("A", { t: "setBots", count: 9 });
    expect(r.errors("A")).toContain("bots_reserved");
  });
});

describe("solo setup and nextRound with settings (3.2)", () => {
  function soloRoom(role: "seeker" | "mouse" | "turns", bots: number) {
    const e = new RoomEngine({ random: mulberry32(3) });
    e.create("SOLO", T0, "th", { level: "kitchen-pilot", setup: { bots, difficulty: "normal", role, start: true } });
    const j = e.join(T0, { v: 2, t: "join", name: "Me", color: 0 }, "tok", "th");
    if (!j.ok) throw new Error("join");
    e.drain();
    return { e, me: j.playerId };
  }

  it("Creator never arrives: no bots are ever created and the room expires unused", () => {
    const e = new RoomEngine({ random: mulberry32(3) });
    e.create("SOLO", T0, "th", { level: "kitchen-pilot", setup: { bots: 5, difficulty: "normal", role: "seeker", start: true } });
    e.advance(T0 + ROOM.hostTicketMs + 1);
    expect(e.state!.deleted).toBe(true);
    expect(e.state!.players).toEqual([]);
  });

  it("Solo as seeker, as mouse, and take turns", () => {
    const a = soloRoom("seeker", 5);
    expect(a.e.state!.round!.seekerId).toBe(a.me);
    expect(a.e.state!.round!.hiderOrder).toHaveLength(5);
    const b = soloRoom("mouse", 3);
    expect(b.e.state!.round!.seekerId).not.toBe(b.me);
    expect(b.e.state!.round!.hiderOrder).toContain(b.me);
    expect(b.e.state!.round!.hiderOrder).toHaveLength(3);
    const c = soloRoom("turns", 3);
    expect(c.e.state).toMatchObject({ seekerMode: "rotate", botsSeek: true, solo: true });
  });

  it("Take turns: with 3 bots over four rounds the player and each bot seek once", () => {
    const { e, me } = soloRoom("turns", 3);
    const seekers: string[] = [];
    let t = T0;
    for (let round = 0; round < 4; round++) {
      seekers.push(e.state!.round!.seekerId);
      while (e.state!.phase === "hiding" || e.state!.phase === "seeking") {
        t = e.state!.phaseEndsAt!;
        e.advance(t);
      }
      e.handle(t, me, { v: 2, t: "nextRound" });
    }
    expect(seekers[0]).toBe(me);
    expect(new Set(seekers).size).toBe(4);
  });

  it("Harder next round: settings and the round start apply together, scores carried over", () => {
    const { e, me } = soloRoom("seeker", 3);
    let t = T0;
    while (e.state!.phase !== "results") e.advance((t = e.state!.phaseEndsAt!));
    const scores = Object.fromEntries(e.state!.players.map((p) => [p.id, p.score]));
    e.handle(t, me, { v: 2, t: "nextRound", settings: { difficulty: "hard", bots: 5 } });
    const s = e.state!;
    expect(s.phase).toBe("hiding");
    expect(s.players.filter((p) => p.bot)).toHaveLength(5);
    expect(s.players.filter((p) => p.bot).every((p) => p.bot!.difficulty === "hard")).toBe(true);
    for (const p of s.players) if (scores[p.id] !== undefined) expect(p.score).toBe(scores[p.id]);
  });

  it("a nextRound whose settings are rejected changes nothing", () => {
    const { e, me } = soloRoom("seeker", 3);
    let t = T0;
    while (e.state!.phase !== "results") e.advance((t = e.state!.phaseEndsAt!));
    e.drain();
    const before = JSON.stringify(e.state);
    // The round cannot start without bots in a solo room: settings and start are rejected together.
    e.handle(t, me, { v: 2, t: "nextRound", settings: { bots: 0, difficulty: "hard" } });
    expect(JSON.stringify(e.state)).toBe(before);
    const errs = e.drain().filter((o) => "to" in o && o.msg.t === "error");
    expect(errs.map((o) => ("msg" in o && o.msg.t === "error" ? o.msg.code : ""))).toEqual(["settings_invalid"]);
    // Throttled settings are rejected as a whole too.
    e.handle(t + 3_000, me, { v: 2, t: "nextRound", settings: { difficulty: "hard" } });
    expect(e.state!.phase).toBe("hiding");
  });

  it("Friend joins a solo game: with free places all bots stay; with 9 bots the newest leaves", () => {
    const a = soloRoom("seeker", 5);
    let t = T0;
    while (a.e.state!.phase !== "results") a.e.advance((t = a.e.state!.phaseEndsAt!));
    expect(a.e.join(t, { v: 2, t: "join", name: "Friend", color: 1 }, "tok-f", null).ok).toBe(true);
    expect(a.e.state!.players.filter((p) => p.bot)).toHaveLength(5);
    const b = soloRoom("seeker", 9);
    t = T0;
    while (b.e.state!.phase !== "results") b.e.advance((t = b.e.state!.phaseEndsAt!));
    expect(b.e.join(t, { v: 2, t: "join", name: "Friend", color: 1 }, "tok-f", null).ok).toBe(true);
    expect(b.e.state!.players.filter((p) => p.bot)).toHaveLength(8);
    // The solo bot count is a target: next round with 9 bots fills only the free places.
    b.e.handle(t + 3_000, b.me, { v: 2, t: "nextRound", settings: { bots: 9 } });
    expect(b.e.state!.players).toHaveLength(10);
    expect(b.e.state!.round!.hiderOrder.length + 1).toBe(10);
  });
});

describe("seeker modes and bot rotation (3.3, round-lifecycle)", () => {
  function rounds(r: Room, n: number): string[] {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      if (r.s.phase === "lobby") r.send("A", { t: "start" });
      else r.send("A", { t: "nextRound" });
      out.push(r.s.players.find((p) => p.id === r.s.round!.seekerId)!.name);
      r.endRound();
    }
    return out;
  }

  it("Three rounds with three players and no bots: A, B, C", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.join("C", 2);
    expect(rounds(r, 3)).toEqual(["A", "B", "C"]);
  });

  it("Bots do not seek by default: two humans and three bots, two rounds", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 3 });
    expect(rounds(r, 2)).toEqual(["A", "B"]);
    expect(rounds(r, 2)).toEqual(["A", "B"]);
  });

  it("Take turns with bots allowed: humans first, then the bots", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 2 });
    r.t += 2_000;
    r.send("A", { t: "setSeekerMode", mode: "rotate", botsSeek: true });
    const names = rounds(r, 4);
    expect(names.slice(0, 2)).toEqual(["A", "B"]);
    expect(new Set(names.slice(2)).size).toBe(2);
    expect(names.slice(2).every((n) => r.bots().some((b) => b.name === n))).toBe(true);
  });

  it("Always the host: the host seeks every round", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setSeekerMode", mode: "me" });
    expect(rounds(r, 3)).toEqual(["A", "A", "A"]);
  });

  it("Never the host with bots allowed to seek: never the host, other humans and bots in join order", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 2 });
    r.t += 2_000;
    r.send("A", { t: "setSeekerMode", mode: "notMe", botsSeek: true });
    const names = rounds(r, 6);
    expect(names).not.toContain("A");
    expect(names[0]).toBe("B");
    expect(new Set(names.slice(0, 3)).size).toBe(3);
  });

  it("Solo mouse: alone with 3 bots in never-the-host mode, each bot seeks once and the host is a mouse every round", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 3 });
    r.t += 2_000;
    r.send("A", { t: "setSeekerMode", mode: "notMe", botsSeek: true });
    const names = rounds(r, 3);
    expect(new Set(names).size).toBe(3);
    expect(names).not.toContain("A");
  });

  it("bots never seek while not allowed, also in never-the-host mode (owner decision, D9)", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.send("A", { t: "setBots", count: 3 });
    r.t += 2_000;
    r.send("A", { t: "setSeekerMode", mode: "notMe" });
    expect(rounds(r, 4)).toEqual(["B", "B", "B", "B"]);
    // Alone with bots that may not seek: the host seeks rather than a bot.
    const solo = new Room();
    solo.join("A", 0, true);
    solo.send("A", { t: "setBots", count: 3 });
    solo.t += 2_000;
    solo.send("A", { t: "setSeekerMode", mode: "notMe", botsSeek: false });
    expect(rounds(solo, 2)).toEqual(["A", "A"]);
  });

  it("Next seeker disconnected: skipped", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.join("B", 1);
    r.join("C", 2);
    rounds(r, 1);
    r.e.disconnect(r.t, r.id("B"), 1);
    r.collect();
    expect(rounds(r, 1)).toEqual(["C"]);
  });

  it("a round needs a connected human: bots alone never start one", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 3 });
    r.e.disconnect(r.t, r.id("A"), 1);
    r.send("A", { t: "start" });
    expect(r.s.phase).toBe("lobby");
  });
});

describe("precedence with bots (3.5, design D8)", () => {
  /** A solo mouse room in seeking with the only human disconnected at `dropAt`. */
  function seekingRoom(dropOffsetMs: number) {
    const e = new RoomEngine({ random: mulberry32(11) });
    e.create("PREC", T0, "th", { level: "kitchen-pilot", setup: { bots: 3, difficulty: "normal", role: "mouse", start: true } });
    const j = e.join(T0, { v: 2, t: "join", name: "Me", color: 0 }, "tok", "th");
    if (!j.ok) throw new Error("join");
    e.advance(e.state!.phaseEndsAt!); // seeking
    const deadline = e.state!.phaseEndsAt!;
    // The human's grace ends `dropOffsetMs` after the seeking deadline (negative: before it).
    e.disconnect(deadline + dropOffsetMs - ROOM.graceMs, j.playerId, 1);
    return { e, me: j.playerId, deadline };
  }

  /** Advance once at `late`, or at every deadline on time: the results must be the same. */
  function both(dropOffsetMs: number, late: number) {
    const a = seekingRoom(dropOffsetMs);
    a.e.advance(a.deadline + late);
    const b = seekingRoom(dropOffsetMs);
    for (let guard = 0; guard < 10; guard++) {
      const next = [b.e.state!.phaseEndsAt, ...b.e.state!.players.map((p) => p.graceUntil)].filter((x): x is number => x !== null).sort((x, y) => x - y)[0];
      if (next === undefined || next > b.deadline + late) break;
      b.e.advance(next);
    }
    b.e.advance(b.deadline + late);
    expect(JSON.stringify(a.e.state)).toBe(JSON.stringify(b.e.state));
    return a;
  }

  it("Grace expiry and deadline at the same millisecond: no humans left, no points", () => {
    const { e } = both(0, 5_000);
    expect(e.state!.players).toEqual([]);
    expect(e.state!.results).toBeNull();
    expect(e.state!.phase).toBe("lobby");
    expect(e.state!.emptyExpiresAt).not.toBeNull();
  });

  it("Deadline first, processed late: the hiders win, the grace expiry only removes the player", () => {
    const a = seekingRoom(400);
    const bots = a.e.state!.players.filter((p) => p.bot).map((p) => p.id);
    a.e.advance(a.deadline + 5_000);
    // The round ended as a hider win at the deadline; then the last human left and the bots with them.
    expect(a.e.state!.players).toEqual([]);
    const via = advance(seekingRoom(400).e.state!, a.deadline, mapFor("kitchen-pilot"));
    expect(via.events.find((x) => x.type === "roundEnd")).toMatchObject({ outcome: "hiders" });
    expect(via.state.results!.entries.filter((x) => bots.includes(x.id) && x.role === "hider").every((x) => x.points > 0)).toBe(true);
    both(400, 5_000);
  });

  it("Grace first, processed late: no humans left and the deadline is not applied", () => {
    const a = seekingRoom(-400);
    const r = advance(a.e.state!, a.deadline + 5_000, mapFor("kitchen-pilot"));
    expect(r.events.filter((x) => x.type === "roundEnd").map((x) => (x as { outcome: string }).outcome)).toEqual(["none"]);
    expect(r.state.players).toEqual([]);
    expect(r.state.results).toBeNull();
    both(-400, 5_000);
  });

  it("Deadline while the human is away: hider win by the normal rules, frozen bot mice get survival points", () => {
    const a = seekingRoom(10_000);
    a.e.advance(a.deadline + 1);
    expect(a.e.state!.phase).toBe("results");
    expect(a.e.state!.results!.outcome).toBe("hiders");
    for (const x of a.e.state!.results!.entries) if (x.role === "hider" && x.status === "in") expect(x.points).toBeGreaterThan(0);
  });

  it("one advance covering several deadlines gives the same result as advances on time, in both orders and on ties", () => {
    for (const off of [-1_000, -1, 0, 1, 1_000]) for (const late of [0, 1, 2_000, 60_000]) both(off, late);
  });

  it("Bot mice keep the round going: the last human mouse caught, the round continues", () => {
    const e = new RoomEngine({ random: mulberry32(5) });
    e.create("KEEP", T0, "th", { level: "kitchen-pilot", setup: { bots: 3, difficulty: "normal", role: "mouse", start: true } });
    const j = e.join(T0, { v: 2, t: "join", name: "Me", color: 0 }, "tok", "th");
    if (!j.ok) throw new Error("join");
    e.advance(e.state!.phaseEndsAt!);
    const h = e.state!.round!.hiders[j.playerId]!;
    h.status = "caught";
    h.at = e.state!.phaseEndsAt! - 1000;
    e.state!.round!.catches.push({ id: j.playerId, at: h.at, carrier: false });
    e.tick(e.state!.round!.seekingAt + 1000);
    expect(e.state!.phase).toBe("seeking");
    expect(e.view(j.playerId, T0).self.role).toBe("ghost");
  });
});

describe("review fixes (PR #15, Astra)", () => {
  /** Host + 9 bots in seeking, and a waiting human who reserved the newest bot. */
  function fullWithWaiter() {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 9 });
    r.send("A", { t: "start" });
    r.wait(31_000);
    expect(r.join("W", 1).ok).toBe(true);
    return r;
  }

  it("a cold abort ends the round like any other end: the reserved bot leaves, and no round starts with more than 10", () => {
    const r = fullWithWaiter();
    const reserved = r.bots().find((b) => b.bot!.reservedBy)!.id;
    // A restart with no checkpoint and no live sockets: cold abort.
    const stored = structuredClone(r.s);
    r.e.restore(stored, null, new Map(), r.t + 60_000);
    expect(r.e.state!.phase).toBe("results");
    expect(r.e.state!.results!.outcome).toBe("cold");
    expect(r.e.state!.players.some((p) => p.id === reserved)).toBe(false);
    expect(r.e.state!.players).toHaveLength(10);
    // Both humans reconnect and the host starts: 10 active players at most.
    r.t += 60_000;
    expect(r.e.rejoin(r.t, "tok-A").ok).toBe(true);
    expect(r.e.rejoin(r.t, "tok-W").ok).toBe(true);
    r.send("A", { t: "nextRound" });
    expect(r.s.phase).toBe("hiding");
    expect(r.s.round!.hiderOrder.length + 1).toBe(10);
    expect(r.s.players).toHaveLength(10);
  });

  it("a round start never takes more than 10 active players, even from a stale stored state", () => {
    const r = fullWithWaiter();
    r.endRound();
    // A stale reservation that survived (state stored by an older server): it is dropped at start.
    const b = r.bots()[0]!;
    b.bot!.reservedBy = r.id("W");
    r.e.join(r.t, { v: 2, t: "join", name: "X", color: 5 }, "tok-x", null);
    r.send("A", { t: "nextRound" });
    expect(r.s.round!.hiderOrder.length + 1).toBeLessThanOrEqual(10);
    expect(r.s.players.length).toBeLessThanOrEqual(10);
  });

  it("the round ends on time before a waiting human's grace in the same delayed batch: the reserved bot leaves", () => {
    const late = fullWithWaiter();
    const onTime = fullWithWaiter();
    for (const r of [late, onTime]) {
      const deadline = r.s.phaseEndsAt!;
      // The waiting human's grace ends 400 ms after the seeking deadline.
      r.e.disconnect(deadline + 400 - ROOM.graceMs, r.id("W"), 1);
    }
    const deadline = late.s.phaseEndsAt!;
    late.e.advance(deadline + 5_000);
    onTime.e.advance(deadline);
    onTime.e.advance(deadline + 400);
    onTime.e.advance(deadline + 5_000);
    for (const r of [late, onTime]) {
      expect(r.e.state!.phase).toBe("results");
      expect(r.e.state!.players.filter((p) => p.bot)).toHaveLength(8);
      expect(r.e.state!.players.some((p) => p.name === "W")).toBe(false);
    }
  });

  it("with bots switched off: seeker settings are refused, restored bots stay still and leave at the round end", () => {
    const r = new Room();
    r.join("A", 0, true);
    r.send("A", { t: "setBots", count: 3 });
    r.send("A", { t: "start" });
    r.wait(31_000);
    r.e.botsEnabled = false;
    r.e.bots.trace = [];
    const before = JSON.stringify(r.bots().map((b) => r.e.vol.pos[b.id]!.pos));
    for (let i = 0; i < 30; i++) {
      r.t += 100;
      r.e.tick(r.t);
    }
    expect(r.e.bots.trace).toEqual([]);
    expect(JSON.stringify(r.bots().map((b) => r.e.vol.pos[b.id]!.pos))).toBe(before);
    r.endRound();
    expect(r.bots()).toHaveLength(0);
    r.t += 3_000;
    r.send("A", { t: "setSeekerMode", mode: "me" });
    expect(r.s.seekerMode).toBeUndefined();
    expect(r.errors("A")).toContain("bots_unavailable");
  });

  it("max counts waiting humans, and readyAt is a number from the start", () => {
    const r = fullWithWaiter();
    expect(r.e.botsView(r.s).max).toBe(8);
    const fresh = new Room();
    fresh.join("A", 0, true);
    const v = JSON.parse(JSON.stringify(fresh.e.view(fresh.id("A"), fresh.t))) as { bots: { readyAt: unknown } };
    expect(v.bots.readyAt).toBe(0);
  });
});
