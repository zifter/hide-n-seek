import { describe, expect, it } from "vitest";
import { forward } from "../../src/shared/physics";
import type { Vec3 } from "../../src/shared/map";
import { Harness } from "./harness";

/** Puts `hider` d meters in front of the seeker standing in the open garden. */
function face(h: Harness, seeker: string, hider: string, d = 1.2, sideways = 0) {
  const s: Vec3 = [0, 0, 10];
  h.place(seeker, s, 0);
  const [fx, fz] = forward(0);
  h.place(hider, [s[0] + fx * d + sideways, 0, s[2] + fz * d]);
}

describe("round state machine (round-lifecycle)", () => {
  it("start needs the host and two connected players; non-host start is ignored", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    h.send("a", { t: "start" });
    expect(h.s.phase).toBe("lobby");
    h.join("b", 1);
    h.send("b", { t: "start" });
    expect(h.s.phase).toBe("lobby");
    h.send("a", { t: "start" });
    expect(h.s.phase).toBe("hiding");
  });

  it("hiders spawn at distinct spawn points; the seeker is frozen at the seeker spawn during hiding", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c", "d"]);
    const hiders = h.s.round!.hiderOrder.map((id) => h.e.vol.pos[id]!.pos.join(","));
    expect(new Set(hiders).size).toBe(3);
    h.advanceBy(100);
    h.move(seeker, [-1.5, 0, 3.0]);
    expect(h.last(seeker, "correction")!.reason).toBe("frozen");
    expect(h.e.vol.pos[h.id(seeker)]!.pos).toEqual([-1.5, 0, 4.5]);
  });

  it("the seeker gets no hider states in hiding (welcome on rejoin and snapshots)", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    h.tick();
    expect(h.last(seeker, "snapshot")!.players.map((p) => p[0])).toEqual([h.id(seeker)]);
    h.drop(seeker);
    h.rejoin(seeker);
    h.tick();
    expect(h.last(seeker, "snapshot")!.players.map((p) => p[0])).toEqual([h.id(seeker)]);
    const w = JSON.stringify(h.last(seeker, "welcome"));
    for (const hid of h.s.round!.hiderOrder) {
      const [x, , z] = h.e.vol.pos[hid]!.pos;
      expect(w).not.toContain(`${x},0,${z}`); // ids and names are public, positions are not
    }
  });

  it("a late joiner becomes a restricted spectator and gets no hider states", () => {
    const h = new Harness();
    h.startWith(["a", "b", "c"]);
    h.toSeeking();
    h.join("late", 7);
    h.tick();
    const seekerId = h.s.round!.seekerId;
    expect(h.last("late", "snapshot")!.players.map((p) => p[0])).toEqual([seekerId]);
    expect(h.s.round!.spectators).toContain(h.id("late"));
    expect(h.last("late", "roomState")!.room.self.role).toBe("spectator");
  });

  it("four players: seeking lasts 120 s; seven: 150 s; ten players: 200 s", () => {
    const h = new Harness();
    h.startWith(["a", "b", "c", "d"]);
    h.toSeeking();
    expect(h.s.phaseEndsAt! - h.t).toBe(120_000);
    const m = new Harness();
    m.startWith("abcdefg".split(""));
    m.toSeeking();
    expect(m.s.phaseEndsAt! - m.t).toBe(150_000);
    const t = new Harness();
    t.startWith("abcdefghij".split(""));
    t.toSeeking();
    expect(t.s.phaseEndsAt! - t.t).toBe(200_000);
  });

  it("results, next round with the next seeker and scores carried over, back to lobby", () => {
    const h = new Harness();
    const first = h.startWith(["a", "b", "c"]);
    h.toSeeking();
    h.advanceBy(120_000);
    expect(h.s.phase).toBe("results");
    expect(h.last("b", "results")!.outcome).toBe("hiders");
    const scores = h.s.players.map((p) => p.score);
    h.send("a", { t: "nextRound" });
    expect(h.s.phase).toBe("hiding");
    const second = [...h.ids.entries()].find(([, id]) => id === h.s.round!.seekerId)![0];
    expect(second).not.toBe(first);
    expect(h.s.players.map((p) => p.score)).toEqual(scores);
    h.toSeeking();
    h.advanceBy(120_000);
    h.send("b", { t: "toLobby" }); // not host
    expect(h.s.phase).toBe("results");
    h.send("a", { t: "toLobby" });
    expect(h.s.phase).toBe("lobby");
  });

  it("players in grace at round start sit out", () => {
    const h = new Harness();
    h.join("a", 0, "ticket-hash");
    h.join("b", 1);
    h.join("c", 2);
    h.drop("c");
    h.send("a", { t: "start" });
    expect(h.s.round!.spectators).toEqual([h.id("c")]);
    h.rejoin("c");
    expect(h.last("c", "roomState")!.room.self.role).toBe("spectator");
  });

  it("a disconnected hider stays catchable at the last accepted position during grace", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    face(h, seeker, hider);
    h.drop(hider);
    h.advanceBy(5_000);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.s.phase).toBe("results");
    expect(h.s.results!.outcome).toBe("seeker");
  });

  it("delivery and catch at once: the earlier event wins (delivery first → catch carries nothing)", () => {
    const h = new Harness({ seed: 3 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [hb, hc] = h.s.round!.hiderOrder;
    const nb = [...h.ids.entries()].find(([, id]) => id === hb)![0];
    h.toSeeking();
    const hole = h.e.map.mouseHoles[0]!.pos;
    // Give hb a piece directly and stand it at the hole edge, the seeker right behind.
    const piece = h.e.vol.pieces[0]!;
    piece.state = "carried";
    piece.carrier = hb!;
    h.place(nb, [hole[0] - 0.7, 0, hole[2]]);
    h.place(seeker, [hole[0] - 1.6, 0, hole[2]], -Math.PI / 2);
    h.send(seeker, { t: "swingStart", yaw: -Math.PI / 2 });
    h.advanceBy(100);
    h.move(nb, [hole[0] - 0.4, 0, hole[2]]); // into the hole zone before the swing resolves
    expect(h.s.round!.deliveries).toHaveLength(1);
    h.run(200);
    expect(h.s.round!.catches).toEqual([{ id: hb, at: expect.any(Number), carrier: false }]);
    expect(hc).toBeDefined();
  });
});

describe("net swing on the server (seeker-tagging)", () => {
  it("broadcasts the swing start before resolving, then catches", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const hider = [...h.ids.keys()].find((n) => n !== seeker)!;
    h.toSeeking();
    face(h, seeker, hider);
    h.clear();
    h.send(seeker, { t: "swingStart", yaw: 0 });
    expect(h.msgs(hider, "swing")).toHaveLength(1);
    expect(h.msgs(hider, "caught")).toHaveLength(0);
    h.run(200);
    const c = h.last(hider, "caught")!;
    expect(c.ids).toEqual([h.id(hider)]);
    expect(c.names).toEqual([hider]);
    expect(c.remaining).toBe(1);
  });

  it("a hider move accepted during the wind-up dodges", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const hider = [...h.ids.keys()].find((n) => n !== seeker)!;
    h.toSeeking();
    face(h, seeker, hider, 1.9);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.advanceBy(100);
    h.move(hider, [0, 0, 10 - 2.2]); // 0.3 m further away: out of reach + tolerance
    h.run(200);
    expect(h.s.round!.catches).toHaveLength(0);
  });

  it("spam swinging: a start 0.4 s after a miss is ignored; ghosts and hiders cannot swing", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const hider = [...h.ids.keys()].find((n) => n !== seeker)!;
    h.toSeeking();
    h.place(seeker, [0, 0, 10], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(150);
    h.advanceBy(250);
    h.clear();
    h.send(seeker, { t: "swingStart", yaw: 0 });
    expect(h.msgs(seeker, "swing")).toHaveLength(0);
    h.send(hider, { t: "swingStart", yaw: 0 });
    expect(h.e.vol.swing.pending).toBeNull();
    h.advanceBy(800);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    expect(h.msgs(seeker, "swing")).toHaveLength(1);
  });

  it("an instant second swing after a catch is ignored until the swing animation ends", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [n1, n2] = [...h.ids.keys()].filter((n) => n !== seeker);
    h.toSeeking();
    face(h, seeker, n1!);
    h.place(n2!, [5, 0, 13]);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(150);
    expect(h.s.round!.catches).toHaveLength(1);
    h.advanceBy(100);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    expect(h.e.vol.swing.pending).toBeNull();
    h.advanceBy(160);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    expect(h.e.vol.swing.pending).not.toBeNull();
  });

  it("a swing started 0.1 s before the deadline catches nobody and does not change the timeout result", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    face(h, seeker, hider);
    h.advanceBy(h.s.phaseEndsAt! - h.t - 100);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.advanceBy(200);
    expect(h.s.results!.outcome).toBe("hiders");
    expect(h.s.results!.entries.find((e) => e.role === "seeker")!.points).toBe(0);
  });

  it("catches two hiders in one swing; a restricted spectator gets no catch position", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c", "d"]);
    const [n1, n2] = [...h.ids.keys()].filter((n) => n !== seeker);
    h.toSeeking();
    h.join("late", 8);
    face(h, seeker, n1!, 1.0, -0.3);
    face(h, seeker, n2!, 1.0, 0.3);
    h.place(seeker, [0, 0, 10], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.last(n1!, "caught")!.ids.sort()).toEqual([h.id(n1!), h.id(n2!)].sort());
    expect(h.last(n1!, "caught")!.pos).not.toBeNull();
    expect(h.last("late", "caught")!.pos).toBeNull();
    expect(h.last("late", "caught")!.names.sort()).toEqual([n1, n2].sort());
  });

  it("a caught hider becomes a ghost that flies and is hidden from the living", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [n1, n2] = [...h.ids.keys()].filter((n) => n !== seeker);
    h.toSeeking();
    face(h, seeker, n1!);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    h.advanceBy(200);
    h.move(n1!, [0, 1.0, 8.8]); // ghosts fly
    expect(h.msgs(n1!, "correction").filter((c) => c.reason !== "spawn")).toHaveLength(0);
    h.tick();
    expect(h.last(n2!, "snapshot")!.players.map((p) => p[0])).not.toContain(h.id(n1!));
    expect(h.last(n1!, "snapshot")!.players.map((p) => p[0])).toContain(h.id(n2!));
  });
});

describe("movement checks in the room", () => {
  it("rejects a teleport with a correction to the last accepted position", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    const before = [...h.e.vol.pos[h.id(hider)]!.pos];
    h.advanceBy(100);
    h.move(hider, [before[0]! + 20 > 13 ? before[0]! - 20 : before[0]! + 20, before[1]!, before[2]!]);
    expect(h.last(hider, "correction")!.p).toEqual(before);
  });
});

describe("late wake across several deadlines", () => {
  it("one advance() past both the hiding and the seeking deadline ends the round without errors", () => {
    const h = new Harness();
    h.startWith(["a", "b", "c"]);
    expect(() => h.advanceBy(10 * 60_000 - 1)).not.toThrow();
    expect(h.s.phase).toBe("results");
    expect(h.s.results!.outcome).toBe("hiders");
    expect(h.e.vol.pieces).toEqual([]);
  });
});

describe("movement tolerance budget and trap anchors (review)", () => {
  it("spending the tolerance on every message cannot add speed", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    h.place(hider, [-12, 0, 0]);
    let corrections = 0;
    for (let i = 0; i < 20; i++) {
      h.t += 100;
      const cur = h.e.vol.pos[h.id(hider)]!.pos;
      h.move(hider, [cur[0] + 0.3 + 0.25, 0, 0]); // 3 m/s * 0.1 s + 0.25 m every message
      if (h.msgs(hider, "correction").some((c) => c.reason === "speed")) corrections++;
    }
    expect(corrections).toBeGreaterThan(0);
    expect(h.e.vol.pos[h.id(hider)]!.pos[0]).toBeLessThan(-12 + 20 * 0.3 + 0.31);
  });

  it("jittered honest updates are accepted (slack refills the budget)", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    h.place(hider, [-12, 0, 0]);
    h.clear();
    for (let i = 0; i < 20; i++) {
      h.t += i % 2 ? 20 : 180; // bunched arrivals, 2.9 m/s on average
      const cur = h.e.vol.pos[h.id(hider)]!.pos;
      h.move(hider, [cur[0] + 0.29, 0, 0]);
    }
    expect(h.msgs(hider, "correction")).toHaveLength(0);
  });

  it("a held hider cannot creep: the trap anchor stays fixed", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    h.place(hider, [0, 0, 12]);
    h.e.vol.heldUntil[h.id(hider)] = h.t + 4000;
    for (let i = 1; i <= 20; i++) {
      h.t += 100;
      h.move(hider, [0.04 * i, 0, 12]);
    }
    expect(h.e.vol.pos[h.id(hider)]!.pos[0]).toBe(0);
  });
});

describe("trap hold deadline is sent directly (review)", () => {
  it("a trapped hider immediately gets a roomState with heldUntil", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    h.place(hider, [0, 0, 12]);
    h.e.vol.traps.push({ id: "t1", pos: [0.6, 0, 12], placedAt: h.t });
    h.clear();
    h.t += 300;
    h.move(hider, [0.6, 0, 12]);
    const rs = h.last(hider, "roomState")!;
    expect(rs.room.self.heldUntil).toBe(h.t + 4000);
  });
});
