import { describe, expect, it } from "vitest";
import { NET, ROOM, ROUND } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import { CLOSE } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, newRoom, sent, T0 } from "./helpers";

describe("rooms (spec game-rooms)", () => {
  it("the ticket holder becomes host even after a friend joined first; the friend cannot start meanwhile", () => {
    const e = newRoom();
    const friend = join(e, "c1", "Friend", 1)!;
    join(e, "c3", "Other", 3);
    expect(e.state.hostId).toBeNull();
    e.message(friend, { t: "start" }, T0 + 10);
    expect(e.state.phase).toBe("lobby");
    const host = join(e, "c2", "Host", 2, T0 + 20, { ticket: "ticket" })!;
    expect(e.state.hostId).toBe(host);
  });

  it("if the creator never comes, the first friend hosts when the ticket expires", () => {
    const e = newRoom();
    const friend = join(e, "c1", "Friend", 1)!;
    expect(e.nextDeadline()).toBe(T0 + ROOM.hostTicketMs);
    e.advance(T0 + ROOM.hostTicketMs);
    expect(e.state.hostId).toBe(friend);
    expect(e.expired).toBe(false);
  });

  it("dedupes names and refuses a taken colour", () => {
    const e = newRoom();
    join(e, "c1", "Masha", 1);
    const id = join(e, "c2", "masha", 2)!;
    expect(e.player(id)!.name).toBe("masha 2");
    drain(e);
    expect(join(e, "c3", "Petya", 1)).toBeUndefined();
    expect(sent(e, "c3")).toContainEqual({ t: "error", code: "color_taken", taken: [1, 2] });
  });

  it("keeps a place for the creator until the ticket is used", () => {
    const e = newRoom();
    for (let i = 0; i < 9; i++) join(e, `c${i}`, `P${i}`, i);
    expect(join(e, "c9", "Tenth", 9)).toBeUndefined();
    expect(join(e, "c10", "Host", 10, T0, { ticket: "ticket" })).toBeDefined();
  });

  it("a reconnect with the token takes the slot back and closes the old connection as replaced", () => {
    const e = newRoom();
    const id = join(e, "c1", "A", 1)!;
    const token = e.player(id)!.token;
    drain(e);
    expect(join(e, "c2", "A", 1, T0, { token })).toBe(id);
    expect(e.out).toContainEqual({ close: "c1", code: CLOSE.replaced, reason: "replaced" });
    expect(e.player(id)!.conn).toBe("c2");
  });

  it("an unknown token is refused as expired without taking a seat", () => {
    const e = newRoom();
    join(e, "c1", "A", 1);
    drain(e);
    expect(join(e, "c2", "B", 2, T0, { token: "gone" })).toBeUndefined();
    expect(sent(e, "c2")).toContainEqual({ t: "error", code: "expired" });
    expect(e.players).toHaveLength(1);
  });

  it("a stale connection's close does not start a grace period", () => {
    const e = newRoom();
    const id = join(e, "c1", "A", 1)!;
    join(e, "c2", "A", 1, T0, { token: e.player(id)!.token });
    e.disconnect("c1", T0 + 10);
    expect(e.player(id)!.graceUntil).toBeNull();
  });

  it("asks an old protocol to reload", () => {
    const e = newRoom();
    e.join("c1", { t: "join", v: 0, name: "A", color: 1 }, T0);
    expect(e.out).toContainEqual({ close: "c1", code: CLOSE.reload, reason: "reload" });
  });

  it("only the host starts, and not alone", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    e.message(a, { t: "start" }, T0);
    expect(e.state.phase).toBe("lobby");
    const b = join(e, "c2", "B", 2)!;
    e.message(b, { t: "start" }, T0);
    expect(e.state.phase).toBe("lobby");
    e.message(a, { t: "start" }, T0);
    expect(e.state.phase).toBe("hiding");
  });

  it("passes the host on when the host's grace ends", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "B", 2)!;
    e.disconnect("c1", T0);
    e.advance(T0 + ROOM.graceMs - 1);
    expect(e.state.hostId).toBe(a);
    e.advance(T0 + ROOM.graceMs);
    expect(e.state.hostId).toBe(b);
    expect(e.player(a)).toBeUndefined();
  });

  it("expires a room nobody joined after 2 minutes", () => {
    const e = newRoom();
    e.advance(T0 + ROOM.hostTicketMs);
    expect(e.expired).toBe(true);
  });

  it("keeps an emptied room's code for the expiry time without its bots, and a return cancels it", () => {
    const f = newRoom();
    const a = join(f, "c1", "A", 1, T0, { ticket: "ticket" })!;
    f.setBotCount(3, T0);
    const token = f.player(a)!.token;
    f.disconnect("c1", T0);
    f.advance(T0 + ROOM.graceMs);
    expect(f.expired).toBe(false);
    expect(f.bots()).toHaveLength(0);
    // The expiry counts from the disconnect (spec game-rooms), not from the end of the grace.
    expect(f.nextDeadline()).toBe(T0 + ROOM.emptyRoomExpiryMs);
    f.advance(T0 + ROOM.emptyRoomExpiryMs - 1);
    expect(f.expired).toBe(false);
    f.advance(T0 + ROOM.emptyRoomExpiryMs);
    expect(f.expired).toBe(true);
    // A return within the time keeps the room.
    const g = newRoom();
    const b = join(g, "c1", "B", 1, T0, { ticket: "ticket" })!;
    g.disconnect("c1", T0);
    g.advance(T0 + ROOM.graceMs);
    expect(join(g, "c2", "C", 2, T0 + ROOM.graceMs + 1000)).toBeDefined();
    expect(g.state.emptyUntil).toBeNull();
    void b;
    void token;
  });

  it("passes the host only to a connected human; a returning player fills a vacancy", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "B", 2)!;
    const tokenB = e.player(b)!.token;
    e.disconnect("c2", T0);
    e.disconnect("c1", T0 + 1000);
    // B's grace runs out first; then A's: nobody connected, so no host.
    const c = join(e, "c3", "C", 3, T0 + 2000)!;
    e.disconnect("c3", T0 + 3000);
    e.advance(T0 + 1000 + ROOM.graceMs);
    expect(e.player(a)).toBeUndefined();
    expect(e.state.hostId).toBeNull();
    join(e, "c4", "C", 3, T0 + 1000 + ROOM.graceMs + 10, { token: e.player(c)!.token });
    expect(e.state.hostId).toBe(c);
    void tokenB;
  });
});

describe("rounds (spec round-lifecycle)", () => {
  function three() {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "B", 2)!;
    const c = join(e, "c3", "C", 3)!;
    return { e, a, b, c };
  }

  it("runs hiding for 30 s, then seeking for 100 s with 3 players", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    expect(e.state.deadline).toBe(T0 + ROUND.hidingMs);
    e.advance(T0 + ROUND.hidingMs);
    expect(e.state.phase).toBe("seeking");
    expect(e.state.deadline).toBe(T0 + ROUND.hidingMs + 100_000);
  });

  it("rotates the seeker A, B, C over three rounds", () => {
    const { e, a } = three();
    const seekers: string[] = [];
    let t = T0;
    for (let r = 0; r < 3; r++) {
      e.message(a, { t: "start" }, t);
      seekers.push(e.seeker()!.name);
      t += ROUND.hidingMs + 100_000;
      e.advance(t);
      expect(e.state.phase).toBe("results");
    }
    expect(seekers).toEqual(["A", "B", "C"]);
  });

  it("time out: the hiders win with 6 + 2 points, the seeker scores nothing", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    e.advance(T0 + ROUND.hidingMs + 100_000);
    const r = e.state.results!;
    expect(r.outcome).toBe("hiders");
    for (const l of r.lines) expect(l.round).toBe(l.role === "seeker" ? 0 : 8);
  });

  it("all caught: the seeker wins with 3 per catch plus the bonus", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const t = T0 + ROUND.hidingMs;
    e.advance(t);
    const seeker = e.seeker()!;
    const hiders = e.hidersInPlay();
    // Both mice stand right in front of the cat in the hall.
    hiders[0]!.pos = [7, 0, 7.2];
    hiders[1]!.pos = [7.3, 0, 7.1];
    seeker.pos = [7, 0, 8];
    e.message(seeker.id, { t: "swing", yaw: Math.PI }, t + 1000);
    expect(e.state.phase).toBe("seeking");
    e.advance(t + 1000 + NET.windUpMs);
    expect(e.state.phase).toBe("results");
    const r = e.state.results!;
    expect(r.outcome).toBe("seeker");
    expect(r.lines.find((l) => l.role === "seeker")!.round).toBe(3 * 2 + 2);
    // Caught 1 s into a 100 s seek: no full sixth survived.
    for (const l of r.lines.filter((x) => x.role === "hider")) expect(l.round).toBe(0);
  });

  it("rejects a swing during hiding and a swing inside the miss cooldown", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const seeker = e.seeker()!;
    e.message(seeker.id, { t: "swing", yaw: 0 }, T0 + 1000);
    expect(seeker.swing).toBeNull();
    const t = T0 + ROUND.hidingMs;
    e.message(seeker.id, { t: "swing", yaw: 0 }, t);
    e.advance(t + NET.windUpMs);
    e.message(seeker.id, { t: "swing", yaw: 0 }, t + 400);
    expect(seeker.swing).toBeNull();
    e.message(seeker.id, { t: "swing", yaw: 0 }, t + NET.missCooldownMs);
    expect(seeker.swing).not.toBeNull();
  });

  it("broadcasts the swing start before resolving it, and a dodge in the wind-up counts", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const t = T0 + ROUND.hidingMs;
    e.advance(t);
    const seeker = e.seeker()!;
    const h = e.hidersInPlay()[0]!;
    // The cat faces +x along the hall; the mouse stands at the edge of the reach and backs off at
    // mouse speed during the wind-up.
    seeker.pos = [5, 0, 8];
    h.pos = [6.8, 0, 8];
    h.lastMoveAt = t + 500;
    h.budget = 1;
    drain(e);
    e.message(seeker.id, { t: "swing", yaw: Math.PI / 2 }, t + 500);
    expect(sent(e, "c1")).toContainEqual(expect.objectContaining({ t: "swing", id: seeker.id, yaw: Math.PI / 2 }));
    e.message(h.id, { t: "move", pos: [7.2, 0, 8], yaw: 0, air: false }, t + 550);
    e.message(h.id, { t: "move", pos: [7.7, 0, 8], yaw: 0, air: false }, t + 640);
    expect(h.pos[0]).toBe(7.7);
    e.advance(t + 500 + NET.windUpMs);
    expect(h.role).toBe("hider");
  });

  it("keeps the cat at its spawn during hiding and corrects a teleport", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const seeker = e.seeker()!;
    e.message(seeker.id, { t: "move", pos: [6, 0, 8], yaw: 0, air: false }, T0 + 500);
    expect(seeker.pos).toEqual(FLAT.catSpawn.pos);
    const h = e.hidersInPlay()[0]!;
    const before = [...h.pos];
    drain(e);
    e.message(h.id, { t: "move", pos: [before[0]! + 20, 0, before[2]!], yaw: 0, air: false }, T0 + 600);
    expect(h.pos).toEqual(before);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "correct")).toBe(true);
  });

  it("refuses a move into a wall", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const h = e.hidersInPlay()[0]!;
    h.pos = [2, 0, 5.7];
    h.lastMoveAt = T0;
    e.message(h.id, { t: "move", pos: [2, 0, 5.9], yaw: 0, air: false }, T0 + 200);
    expect(h.pos).toEqual([2, 0, 5.7]);
  });

  it("a hider whose grace ends forfeits; the round ends when nobody is left in play", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const t = T0 + ROUND.hidingMs;
    e.advance(t);
    const hiders = e.hidersInPlay();
    for (const h of hiders) e.disconnect(e.player(h.id)!.conn!, t + 1000);
    e.advance(t + 1000 + ROOM.graceMs);
    expect(e.state.phase).toBe("results");
    expect(e.state.results!.outcome).toBe("empty");
    for (const l of e.state.results!.lines) expect(l.round).toBe(0);
  });

  it("the seeker's grace ending aborts the round: no winner, hiders keep their points so far", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const t = T0 + ROUND.hidingMs;
    e.advance(t);
    const seeker = e.seeker()!;
    e.disconnect(seeker.conn!, t + 30_000);
    e.advance(t + 30_000 + ROOM.graceMs);
    const r = e.state.results!;
    expect(r.outcome).toBe("aborted");
    // 60 s of a 100 s seek: 3 full sixths, no bonus.
    for (const l of r.lines.filter((x) => x.role === "hider")) expect(l.round).toBe(3);
  });

  it("a late joiner watches as a spectator until the next round", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const d = join(e, "c4", "D", 4, T0 + 1000)!;
    expect(e.player(d)!.role).toBe("spectator");
  });

  it("a late joiner cannot tell who was caught, before or after joining again", () => {
    const { e, a } = three();
    e.message(a, { t: "start" }, T0);
    const t = T0 + ROUND.hidingMs;
    e.advance(t);
    join(e, "c4", "D", 4, t);
    const cat = e.seeker()!;
    const [caught, free] = e.hidersInPlay();
    cat.pos = [7, 0, 8];
    caught!.pos = [7, 0, 7.2];
    free!.pos = [1, 0, 1];
    drain(e);
    e.startSwing(cat, Math.PI, t + 1000);
    e.advance(t + 1000 + NET.windUpMs);
    expect(caught!.role).toBe("caged");
    expect(e.state.phase).toBe("seeking");
    const seen = sent(e, "c4");
    expect(seen.some((m) => m.t === "catch")).toBe(false);
    const rooms = seen.filter((m) => m.t === "room");
    expect(rooms.length).toBeGreaterThan(0);
    for (const m of rooms) expect(m.room.players.filter((p) => p.role === "hider")).toHaveLength(2);
    // The players of the round do see it.
    const others = sent(e, cat.conn!);
    expect(others.some((m) => m.t === "catch")).toBe(true);
    expect(others.filter((m) => m.t === "room").at(-1)!.room.players.find((p) => p.id === caught!.id)!.role).toBe("caged");
    drain(e);
    join(e, "c5", "E", 5, t + 2000);
    const w = sent(e, "c5").find((m) => m.t === "welcome")!;
    expect(w.room.players.filter((p) => p.role === "hider")).toHaveLength(2);
    expect(w.states.map((s) => s.id)).toEqual([cat.id]);
  });
});

describe("visibility (spec realtime-sync)", () => {
  it("the seeker sees no mice during hiding; ghosts are hidden from the living", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "B", 2);
    join(e, "c3", "C", 3);
    e.message(a, { t: "start" }, T0);
    const seeker = e.seeker()!;
    expect(e.statesFor(seeker)).toEqual([]);
    e.advance(T0 + ROUND.hidingMs);
    expect(e.statesFor(seeker)).toHaveLength(2);
    const [h1, h2] = e.hidersInPlay();
    h1!.role = "ghost";
    expect(e.statesFor(seeker).map((s) => s.id)).toEqual([h2!.id]);
    expect(e.statesFor(h2!).map((s) => s.id)).toEqual([seeker.id]);
    expect(e.statesFor(h1!).map((s) => s.id).sort()).toEqual([seeker.id, h2!.id].sort());
  });
});

describe("persistence", () => {
  it("restores a room; players without a live socket go into grace", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "B", 2)!;
    const r = RoomEngine.restore(e.serialize(), FLAT, T0 + 5000, new Set(["c1"]));
    expect(r.player(a)!.conn).toBe("c1");
    expect(r.player(b)!.conn).toBeNull();
    expect(r.player(b)!.graceUntil).toBe(T0 + 5000 + ROOM.graceMs);
  });
});
