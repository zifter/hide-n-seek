import { describe, expect, it } from "vitest";
import { Harness } from "./harness";

describe("rooms: create, join, host ticket, capacity (game-rooms)", () => {
  it("the creator with the ticket becomes host after 9 friends joined first; a 10th friend is rejected", () => {
    const h = new Harness();
    for (let i = 0; i < 9; i++) expect(h.join(`f${i}`, i).ok).toBe(true);
    expect(h.s.hostId).toBeNull();
    expect(h.join("late", 9)).toMatchObject({ ok: false, code: "room_full" });
    expect(h.join("creator", 10, "ticket-hash").ok).toBe(true);
    expect(h.s.hostId).toBe(h.id("creator"));
    expect(h.s.ticket).toBeNull();
    expect(h.last("f0", "roomState")!.room.players.find((p) => p.host)!.name).toBe("creator");
  });

  it("a reused ticket gives no host role", () => {
    const h = new Harness();
    h.join("creator", 0, "ticket-hash");
    expect(h.join("copycat", 1, "ticket-hash").ok).toBe(true);
    expect(h.s.hostId).toBe(h.id("creator"));
  });

  it("an 11th player is rejected as room full", () => {
    const h = new Harness();
    h.join("c", 0, "ticket-hash");
    for (let i = 1; i < 10; i++) expect(h.join(`p${i}`, i).ok).toBe(true);
    expect(h.join("p10", 10)).toMatchObject({ ok: false, code: "room_full" });
  });

  it("color taken: the join is rejected with the current taken colors", () => {
    const h = new Harness();
    h.join("a", 3, "ticket-hash");
    expect(h.join("b", 3)).toEqual({ ok: false, code: "color_taken", params: { taken: [3] } });
    expect(h.join("b", 4).ok).toBe(true);
  });

  it("dedupes names and rejects empty names", () => {
    const h = new Harness();
    h.join("Masha", 0, "ticket-hash");
    h.join("masha", 1);
    expect(h.s.players.map((p) => p.name)).toEqual(["Masha", "masha 2"]);
    expect(h.join("   ", 2)).toMatchObject({ ok: false, code: "name_invalid" });
  });

  it("an unused room is deleted after 2 minutes", () => {
    const h = new Harness();
    h.advanceBy(120_000);
    expect(h.e.live()).toBeNull();
    expect(h.e.lookup(h.t).exists).toBe(false);
  });

  it("lookup returns phase, count and taken colors", () => {
    const h = new Harness();
    h.join("a", 2, "ticket-hash");
    expect(h.e.lookup(h.t)).toEqual({ exists: true, phase: "lobby", playerCount: 1, takenColors: [2] });
  });

  it("create refuses an existing room", () => {
    const h = new Harness();
    expect(h.e.create("ABCD", h.t, "x")).toBe(false);
  });
});

describe("sessions: takeover, fencing, grace, host succession", () => {
  it("takeover with the same token closes the old socket with 4001", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    const r = h.rejoin("a");
    expect(r).toMatchObject({ ok: true, epoch: 2 });
    expect(h.closes).toEqual([{ id: h.id("a"), epoch: 1, code: 4001 }]);
    // A late close of the replaced socket (epoch 1) does not start a grace period.
    h.e.disconnect(h.t, h.id("a"), 1);
    expect(h.s.players[0]!.connected).toBe(true);
    expect(h.s.players[0]!.graceUntil).toBeNull();
  });

  it("a tokenless join from a second tab is a new player", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    expect(h.join("a", 1).ok).toBe(true);
    expect(h.s.players).toHaveLength(2);
  });

  it("host reloads within grace and stays host; after grace the earliest connected becomes host", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    h.join("b", 1);
    h.join("c", 2);
    h.drop("a");
    h.advanceBy(10_000);
    h.rejoin("a");
    expect(h.s.hostId).toBe(h.id("a"));
    h.drop("a");
    h.advanceBy(30_000);
    expect(h.s.hostId).toBe(h.id("b"));
    expect(h.msgs("c", "notice").some((n) => n.code === "left")).toBe(true);
  });

  it("everyone offline, host expires, then a non-host reconnects within grace and becomes host", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    h.join("b", 1);
    h.drop("a");
    h.advanceBy(5_000);
    h.drop("b");
    h.advanceBy(26_000); // a's grace expired, b still in grace
    expect(h.s.hostId).toBeNull();
    h.rejoin("b");
    expect(h.s.hostId).toBe(h.id("b"));
  });

  it("a rejoin welcome seeds the last accepted position and asks for a resync mid-round", () => {
    const h = new Harness();
    h.startWith(["a", "b"]);
    h.toSeeking();
    const hider = h.s.round!.hiderOrder[0]!;
    const name = [...h.ids.entries()].find(([, id]) => id === hider)![0];
    const pos = h.e.vol.pos[hider]!.pos;
    h.drop(name);
    h.advanceBy(3000);
    h.clear();
    h.rejoin(name);
    const w = h.last(name, "welcome")!;
    expect(w.seed!.p).toEqual(pos.map((x) => Math.round(x * 100) / 100));
    expect(h.msgs(name, "resync")).toHaveLength(1);
    // Answering the resync from the seeded position passes the movement check.
    h.advanceBy(100);
    h.move(name, w.seed!.p);
    expect(h.msgs(name, "correction")).toHaveLength(0);
  });

  it("room expiry: deleted 10 minutes after the last player disconnects", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    h.drop("a");
    h.advanceBy(599_000);
    expect(h.e.live()).not.toBeNull();
    h.advanceBy(1_000);
    expect(h.e.live()).toBeNull();
  });
});

describe("profile write throttle (review)", () => {
  it("accepts one profile change per 2 s; a flood causes no extra state changes", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    const json = () => JSON.stringify(h.s);
    h.send("a", { t: "setProfile", name: "Masha" });
    expect(h.s.players[0]!.name).toBe("Masha");
    const before = json();
    for (let i = 0; i < 50; i++) {
      h.t += 10;
      h.send("a", { t: "setProfile", name: `n${i}` });
    }
    expect(json()).toBe(before);
    expect(h.last("a", "error")!.code).toBe("not_allowed");
    h.t += 2000;
    h.send("a", { t: "setProfile", color: 5 });
    expect(h.s.players[0]!.color).toBe(5);
  });
});

describe("volatile deadlines are sent directly (review)", () => {
  it("after a miss the seeker gets a roomState with the cooldown end", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    h.toSeeking();
    h.place(seeker, [0, 0, 14], 0);
    h.clear();
    h.send(seeker, { t: "swingStart", yaw: 0 });
    const resolveAt = h.t + 150;
    h.run(200);
    const rs = h.msgs(seeker, "roomState");
    expect(rs.length).toBeGreaterThan(0);
    expect(rs[rs.length - 1]!.room.self.swingReadyAt).toBe(resolveAt + 1000);
  });
});
