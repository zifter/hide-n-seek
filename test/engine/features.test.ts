import { describe, expect, it } from "vitest";
import type { Vec3 } from "../../src/shared/map";
import { Harness } from "./harness";

const names = (h: Harness, seeker: string) => [...h.ids.keys()].filter((n) => n !== seeker);
// Living room near the TV stand: book3 at (2, 0, -1) and slipper3 at (3, 0, -5)
const NEAR_BOOK: Vec3 = [2.6, 0, -1.2];

describe("disguise in the room (hider-disguise)", () => {
  it("first transform, no-charge rejection, recharge after 60 s", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.place(b!, NEAR_BOOK);
    h.advanceBy(10_000); // during hiding
    h.send(b!, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(b!)]!.disguise?.prop).toBe("book");
    expect(h.last(b!, "poof")!.into).toBe("book");
    h.advanceBy(1000);
    h.send(b!, { t: "undisguise" });
    h.advanceBy(1000);
    h.send(b!, { t: "disguise" });
    expect(h.last(b!, "error")!.code).toBe("disguise_no_charge");
    h.advanceBy(58_000);
    h.send(b!, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(b!)]!.disguise).not.toBeNull();
  });

  it("the seeker's request is ignored; a double tap spends one charge", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    h.send(seeker, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(seeker)]).toBeUndefined();
    h.place(b!, NEAR_BOOK);
    h.send(b!, { t: "disguise" });
    h.send(b!, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(b!)]!.charges).toBe(0);
    expect(h.last(b!, "error")!.code).toBe("disguise_busy");
  });

  it("auto-return at 45 s; a swing catches a disguised hider; disguised speed is checked", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.toSeeking();
    h.place(b!, NEAR_BOOK);
    h.send(b!, { t: "disguise" });
    h.advanceBy(100);
    h.move(b!, [NEAR_BOOK[0] + 0.2, 0, NEAR_BOOK[2]]); // 2 m/s > 1.2 m/s disguised + tolerance? 0.2 m in 0.1 s
    expect(h.msgs(b!, "correction").filter((c) => c.reason !== "spawn").length).toBe(0); // within the 0.3 m tolerance
    h.advanceBy(100);
    h.move(b!, [NEAR_BOOK[0] + 0.7, 0, NEAR_BOOK[2]]);
    expect(h.last(b!, "correction")!.reason).toBe("speed");
    h.run(45_000);
    expect(h.s.round!.hiders[h.id(b!)]!.disguise).toBeNull();
    // Swing at a disguised c
    h.place(c!, [-0.5, 0, 12]);
    h.e.state!.round!.hiders[h.id(c!)]!.charges = 1;
    h.e.state!.round!.hiders[h.id(c!)]!.changingUntil = 0;
    // c needs a prop nearby: put c next to slipper3 (3, 0, -5)
    h.place(c!, [3.5, 0, -5]);
    h.send(c!, { t: "disguise" });
    expect(h.s.round!.hiders[h.id(c!)]!.disguise?.prop).toBe("slipper");
    h.place(seeker, [3.5, 0, -3.8], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.s.round!.hiders[h.id(c!)]!.status).toBe("caught");
    expect(h.s.round!.hiders[h.id(c!)]!.disguise).toBeNull();
  });

  it("a disguised slide into another disguise is corrected", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.toSeeking();
    h.place(b!, [2.6, 0, -1.2]);
    h.place(c!, [2.6, 0, -1.6]);
    h.send(b!, { t: "disguise" });
    h.send(c!, { t: "disguise" });
    h.advanceBy(400);
    h.move(c!, [2.6, 0, -1.3]);
    expect(h.last(c!, "correction")!.reason).toBe("overlap");
  });

  it("transform at a spot already taken by another disguise: no room", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.place(b!, NEAR_BOOK);
    h.place(c!, [NEAR_BOOK[0] + 0.05, 0, NEAR_BOOK[2]]);
    h.send(b!, { t: "disguise" });
    h.send(c!, { t: "disguise" });
    expect(h.last(c!, "error")!.code).toBe("disguise_no_room");
    expect(h.s.round!.hiders[h.id(c!)]!.charges).toBe(1);
  });

  it("the poof goes only to those who see the hider (not the seeker during hiding)", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.place(b!, NEAR_BOOK);
    h.send(b!, { t: "disguise" });
    expect(h.msgs(c!, "poof")).toHaveLength(1);
    expect(h.msgs(seeker, "poof")).toHaveLength(0);
  });
});

describe("ghost pranks in the room", () => {
  function withGhost() {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [g, b] = names(h, seeker);
    h.toSeeking();
    h.place(g!, [0, 0, 10]);
    h.place(seeker, [0, 0, 11.2], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.s.round!.hiders[h.id(g!)]!.status).toBe("caught");
    h.join("late", 9);
    return { h, seeker, g: g!, b: b! };
  }

  it("a prank reaches the seeker, hiders and restricted spectators; spam is rejected", () => {
    const { h, seeker, g, b } = withGhost();
    h.place(g, [-9.0, 0.9, 2.2]); // pantry shelf (jar1)
    h.clear();
    h.send(g, { t: "prank" });
    for (const n of [seeker, b, "late", g]) expect(h.msgs(n, "objectEvent"), n).toHaveLength(1);
    const target = h.msgs(seeker, "objectEvent")[0]!.id;
    h.advanceBy(4000);
    h.send(g, { t: "prank" });
    expect(h.last(g, "error")).toMatchObject({ code: "prank_cooldown" });
    // The target is one of the objects near the pantry shelf (drawn from the round seed).
    expect(h.e.vol.objects[target]).toBeDefined();
  });

  it("living players cannot prank; nothing nearby is rejected", () => {
    const { h, g, b } = withGhost();
    h.send(b, { t: "prank" });
    expect(h.msgs(b, "objectEvent")).toHaveLength(0);
    h.place(g, [0, 6, 14]);
    h.send(g, { t: "prank" });
    expect(h.last(g, "error")!.code).toBe("prank_nothing_near");
  });

  it("a reconnecting hider sees a fallen object; objects reset next round", () => {
    const { h, g, b } = withGhost();
    h.place(g, [-9.6, 0.43, 4.5]); // only jar2 in range
    h.send(g, { t: "prank" }); // wobble
    h.advanceBy(10_000);
    h.send(g, { t: "prank" }); // fall
    h.advanceBy(5_000);
    h.drop(b);
    h.rejoin(b);
    expect(h.last(b, "welcome")!.objects).toEqual([{ id: "jar2", anim: "fall", startAt: expect.any(Number) }]);
    h.advanceBy(200_000);
    h.send([...h.ids.keys()][0]!, { t: "nextRound" });
    expect(h.e.vol.objects).toEqual({});
  });
});

describe("cheese heist in the room", () => {
  function seeking(seed = 5) {
    const h = new Harness({ seed });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.toSeeking();
    return { h, seeker, b: b!, c: c! };
  }
  const near = (p: Vec3): Vec3 => [p[0] + 0.4, p[1], p[2]];

  it("3 pieces appear at seeking start; take with continuous stillness; carry speed limit; drop", () => {
    const { h, b } = seeking();
    expect(h.e.vol.pieces).toHaveLength(3);
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(500);
    h.move(b, [piece.pos[0] + 0.45, piece.pos[1], piece.pos[2]]);
    h.advanceBy(500);
    h.send(b, { t: "takeCommit" });
    expect(piece.state).toBe("carried");
    h.advanceBy(100);
    const p = h.e.vol.pos[h.id(b)]!.pos;
    h.move(b, [p[0] + 1.6, p[1], p[2]]); // 0.6 s credit capped at 0.5 s: 1.6 m > 2.25 m/s * 0.5 s + 0.3 (walking would allow 1.8)
    expect(h.last(b, "correction")!.reason).toBe("speed");
    h.send(b, { t: "disguise" });
    expect(h.last(b, "error")!.code).toBe("disguise_carrying");
    h.send(b, { t: "dropCheese" });
    expect(piece.state).toBe("dropped");
    expect(h.s.players.every((x) => x.score === 0)).toBe(true);
  });

  it("moving more than 0.2 m cancels the take", () => {
    const { h, b } = seeking();
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(500);
    h.move(b, [piece.pos[0] + 0.4, piece.pos[1], piece.pos[2] + 0.25]);
    h.advanceBy(500);
    h.send(b, { t: "takeCommit" });
    expect(piece.state).toBe("home");
  });

  it("a caught carrier drops the cheese and the seeker gets the recovery point; the piece returns after 20 s", () => {
    const { h, seeker, b } = seeking();
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b, { t: "takeCommit" });
    const p = h.e.vol.pos[h.id(b)]!.pos;
    h.place(seeker, [p[0], p[1], p[2] + 1.0], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(piece.state).toBe("dropped");
    expect(h.s.round!.catches[0]!.carrier).toBe(true);
    h.run(20_000);
    expect(piece.state).toBe("home");
  });

  it("a disconnecting carrier drops the cheese at once", () => {
    const { h, b } = seeking();
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b, { t: "takeCommit" });
    h.drop(b);
    expect(piece.state).toBe("dropped");
  });

  it("delivery: counted once, charge refilled, everyone sees 'N of 3', spectators get no positions", () => {
    const { h, b, c } = seeking();
    h.join("late", 9);
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b, { t: "takeCommit" });
    expect(h.last("late", "cheeseEvent")).toMatchObject({ kind: "pickup", by: null, pos: null });
    const hole = h.e.map.mouseHoles[0]!.pos;
    h.place(b, [hole[0] - 0.6, hole[1], hole[2]]);
    h.e.state!.round!.hiders[h.id(b)]!.charges = 0;
    h.advanceBy(100);
    h.move(b, [hole[0] - 0.4, hole[1], hole[2]]);
    expect(piece.state).toBe("delivered");
    expect(h.s.round!.deliveries).toHaveLength(1);
    expect(h.s.round!.hiders[h.id(b)]!.charges).toBe(1);
    expect(h.last(c, "cheeseEvent")).toMatchObject({ kind: "deliver", delivered: 1 });
    expect(h.last("late", "notice")).toEqual({ v: 2, t: "notice", code: "deliveredAnon", params: { n: 1, of: 3 } }); // no courier name
  });

  it("third delivery: cheese victory", () => {
    const { h, b } = seeking();
    const hole = h.e.map.mouseHoles[0]!.pos;
    for (const piece of h.e.vol.pieces) {
      h.place(b, near(piece.pos));
      h.send(b, { t: "takeStart", piece: piece.id });
      h.advanceBy(1000);
      h.send(b, { t: "takeCommit" });
      h.place(b, [hole[0] - 0.6, hole[1], hole[2]]);
      h.advanceBy(100);
      h.move(b, [hole[0] - 0.4, hole[1], hole[2]]);
    }
    expect(h.s.phase).toBe("results");
    expect(h.s.results!.outcome).toBe("cheese");
  });

  it("restricted spectators see no carriers in snapshots", () => {
    const { h, b } = seeking();
    h.join("late", 9);
    const piece = h.e.vol.pieces[0]!;
    h.place(b, near(piece.pos));
    h.send(b, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b, { t: "takeCommit" });
    h.tick();
    const snap = h.last("late", "snapshot")!;
    expect(snap.cheese.find((x) => x.id === piece.id)).toBeUndefined(); // absent, not "carried"
    expect(snap.cheese.every((x) => x.state === "home" || x.state === "delivered")).toBe(true);
    expect(snap.players.map((p) => p[0])).not.toContain(h.id(b));
  });
});

describe("spectator cheese events (review)", () => {
  it("a spectator gets the pickup from a home spot and the delivery, but no drop and no pickup of a dropped piece", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    h.join("late", 9);
    const piece = h.e.vol.pieces[0]!;
    const take = () => {
      h.place(b!, [piece.pos[0] + 0.4, piece.pos[1], piece.pos[2]]);
      h.send(b!, { t: "takeStart", piece: piece.id });
      h.advanceBy(1000);
      h.send(b!, { t: "takeCommit" });
    };
    take();
    h.send(b!, { t: "dropCheese" });
    take(); // pickup of the dropped piece
    const kinds = h.msgs("late", "cheeseEvent").map((m) => m.kind);
    expect(kinds).toEqual(["pickup"]);
    expect(h.msgs("late", "cheeseEvent").every((m) => m.pos === null && m.by === null)).toBe(true);
    expect(h.msgs(b!, "cheeseEvent").map((m) => m.kind)).toEqual(["pickup", "drop", "pickup"]);
  });
});

describe("restricted spectators across every message type (re-review)", () => {
  it("learn nothing about carriers, couriers, hider positions or disguises", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = names(h, seeker);
    h.place(c!, [2.6, 0, -1.2]);
    h.send(c!, { t: "disguise" }); // poof during hiding
    h.toSeeking();
    h.join("late", 9);
    h.send(c!, { t: "undisguise" });
    const [p1, p2] = h.e.vol.pieces;
    const take = (n: string, piece: typeof p1) => {
      h.place(n, [piece!.pos[0] + 0.4, piece!.pos[1], piece!.pos[2]]);
      h.send(n, { t: "takeStart", piece: piece!.id });
      h.advanceBy(1000);
      h.send(n, { t: "takeCommit" });
    };
    // c delivers a piece
    take(c!, p2);
    const hole = h.e.map.mouseHoles[0]!.pos;
    h.place(c!, [hole[0] - 0.6, hole[1], hole[2]]);
    h.advanceBy(100);
    h.move(c!, [hole[0] - 0.4, hole[1], hole[2]]);
    // a trap catches c, then b carries cheese and is caught alone (solo catch)
    h.e.vol.traps.push({ id: "t9", pos: [hole[0] - 1.2, hole[1], hole[2]], placedAt: h.t });
    h.advanceBy(300);
    h.move(c!, [hole[0] - 1.2, hole[1], hole[2]]);
    take(b!, p1);
    const bp = h.e.vol.pos[h.id(b!)]!.pos;
    h.place(seeker, [bp[0], bp[1], bp[2] + 1.0], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(300);
    h.tick();
    expect(h.s.round!.catches[0]).toMatchObject({ id: h.id(b!), carrier: true });
    expect(h.msgs(seeker, "caught")[0]!.carrier).toBe(true); // the seeker still learns it

    const msgs = h.inbox.get(h.id("late"))!;
    const hiderIds = [h.id(b!), h.id(c!)];
    const allowed = new Set(["welcome", "roomState", "phase", "snapshot", "swing", "caught", "cheeseEvent", "notice", "itemEvent", "objectEvent", "results", "error", "resync"]);
    for (const m of msgs) {
      expect(allowed.has(m.t), m.t).toBe(true);
      switch (m.t) {
        case "snapshot":
          expect(m.players.map((p) => p[0])).toEqual([h.id(seeker)]);
          expect(m.cheese.every((x) => x.state === "home" || x.state === "delivered")).toBe(true);
          break;
        case "welcome":
          expect(m.cheese.every((x) => x.state === "home" || x.state === "delivered")).toBe(true);
          break;
        case "caught":
          expect(m.pos).toBeNull();
          expect(m.carrier).toBe(false);
          break;
        case "cheeseEvent":
          expect(m.by).toBeNull();
          if (m.kind !== "return") expect(m.pos).toBeNull();
          expect(["pickup", "deliver", "return"]).toContain(m.kind);
          break;
        case "notice":
          expect(m.code).not.toBe("delivered");
          if (m.code === "deliveredAnon") expect(m.params).toEqual({ n: 1, of: 3 });
          break;
        case "itemEvent":
          expect(m.target).toBeUndefined();
          break;
        case "roomState":
          expect(m.room.self.role).toBe("spectator");
          break;
        default:
          break;
      }
      // No hider position anywhere: no message carries any hider's current coordinates
      if (m.t !== "roomState" && m.t !== "welcome") for (const id of hiderIds) expect(JSON.stringify(m).includes(`"${id}"`) && m.t !== "caught", `${m.t} mentions a hider`).toBe(false);
    }
    expect(msgs.some((m) => m.t === "notice" && m.code === "deliveredAnon")).toBe(true);
    expect(msgs.some((m) => m.t === "caught")).toBe(true);
  });
});
