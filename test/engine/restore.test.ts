import { describe, expect, it } from "vitest";
import { BODY, Posture } from "../../src/shared/constants";
import { HOUSE } from "../../src/shared/map";
import { bodyBlocked } from "../../src/shared/physics";
import { fitPose, normalizePosture } from "../../src/shared/pose";
import { Harness } from "./harness";

const names = (h: Harness, seeker: string) => [...h.ids.keys()].filter((n) => n !== seeker);

/** Simulates a cold restart: state + checkpoint only, no sockets. */
function coldRestart(h: Harness, ckptAt = h.t) {
  const state = structuredClone(h.e.state!);
  const ck = h.e.checkpoint(ckptAt);
  h.e.restore(state, ck, new Map(), h.t);
  return { state: h.e.state!, vol: h.e.vol };
}

describe("restart and reconcile (design D4, D15, D17)", () => {
  it("a disguise survives a cold restart with the same object and start time", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.place(b!, [2.6, 0, -1.2]);
    h.send(b!, { t: "disguise" });
    const d = structuredClone(h.s.round!.hiders[h.id(b!)]!.disguise);
    h.t += 2000;
    const { state } = coldRestart(h);
    expect(state.round!.hiders[h.id(b!)]!.disguise).toEqual(d);
  });

  it("a disguise older than 45 s ends at once after a restart", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.place(b!, [2.6, 0, -1.2]);
    h.send(b!, { t: "disguise" });
    h.toSeeking();
    h.t += 16_000; // 46 s after the transform
    h.e.restore(structuredClone(h.e.state!), h.e.checkpoint(h.t - 2000), new Map(), h.t);
    h.e.tick(h.t);
    expect(h.e.state!.round!.hiders[h.id(b!)]!.disguise).toBeNull();
  });

  it("a restart during a take cancels it and the piece stays where it was", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    const piece = h.e.vol.pieces[0]!;
    h.place(b!, [piece.pos[0] + 0.4, piece.pos[1], piece.pos[2]]);
    h.send(b!, { t: "takeStart", piece: piece.id });
    expect(Object.keys(h.e.vol.takes)).toHaveLength(1);
    const { vol } = coldRestart(h);
    expect(vol.takes).toEqual({});
    expect(vol.pieces[0]!.state).toBe("home");
  });

  it("a restart right after a delivery, with an older checkpoint showing the piece carried, keeps it delivered and counted once", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    const piece = h.e.vol.pieces[0]!;
    h.place(b!, [piece.pos[0] + 0.4, piece.pos[1], piece.pos[2]]);
    h.send(b!, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b!, { t: "takeCommit" });
    const olderCkpt = h.e.checkpoint(h.t); // shows the piece carried
    const hole = h.e.map.mouseHoles[0]!.pos;
    h.place(b!, [hole[0] - 0.6, hole[1], hole[2]]);
    h.advanceBy(100);
    h.move(b!, [hole[0] - 0.4, hole[1], hole[2]]);
    expect(h.s.round!.deliveries).toHaveLength(1);
    const cheeseBefore = h.s.round!.hiders[h.id(b!)]!.cheesePts;
    h.t += 1000;
    h.e.restore(structuredClone(h.e.state!), olderCkpt, new Map(), h.t);
    expect(h.e.vol.pieces[0]!.state).toBe("delivered");
    expect(h.e.state!.round!.deliveries).toHaveLength(1);
    expect(h.e.state!.round!.hiders[h.id(b!)]!.cheesePts).toBe(cheeseBefore);
  });

  it("a hider who does not return stays catchable at the checkpoint position; rejoining players resync", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    h.place(b!, [0, 0, 9]);
    h.place(seeker, [0, 0, 10.2], 0);
    const ck = h.e.checkpoint(h.t);
    h.t += 4000;
    h.e.restore(structuredClone(h.e.state!), ck, new Map(), h.t);
    expect(h.e.state!.players.every((p) => !p.connected)).toBe(true);
    h.rejoin(seeker);
    expect(h.msgs(seeker, "resync").length).toBeGreaterThan(0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.e.state!.round!.hiders[h.id(b!)]!.status).toBe("caught");
  });
});

describe("volatile features cause no state writes", () => {
  it("pickups and drops change no persisted state; pranks neither", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, g] = names(h, seeker);
    h.toSeeking();
    const json = () => JSON.stringify(h.e.state);
    const piece = h.e.vol.pieces[0]!;
    h.place(b!, [piece.pos[0] + 0.4, piece.pos[1], piece.pos[2]]);
    const before = json();
    h.send(b!, { t: "takeStart", piece: piece.id });
    h.advanceBy(1000);
    h.send(b!, { t: "takeCommit" });
    expect(piece.state).toBe("carried");
    h.send(b!, { t: "dropCheese" });
    expect(json()).toBe(before);
    // Make g a ghost, then prank.
    h.e.state!.round!.hiders[h.id(g!)]!.status = "caught";
    const before2 = json();
    h.place(g!, [-9.0, 0.9, 2.2]);
    h.send(g!, { t: "prank" });
    expect(h.msgs(g!, "objectEvent")).toHaveLength(1);
    expect(json()).toBe(before2);
  });

  it("a swing at a hider whose disguise just expired tests the mouse body", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    h.place(b!, [2.6, 0, -1.2]);
    h.send(b!, { t: "disguise" });
    const since = h.s.round!.hiders[h.id(b!)]!.disguise!.since;
    // Seeker 1.3 m away; the swing resolves 50 ms after the 45 s expiry, before any tick.
    h.place(seeker, [2.6, 0, 0.1], 0);
    h.t = since + 45_000 - 100;
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.t = since + 45_050;
    h.e.runTimers(h.t);
    expect(h.e.state!.round!.hiders[h.id(b!)]!.status).toBe("caught");
    expect(h.e.state!.round!.catches[0]!.id).toBe(h.id(b!));
  });
});

describe("cold restart from stored state in each phase", () => {
  it("hiding: everyone into grace; results: players into grace, results kept; a restricted spectator too", () => {
    const h = new Harness();
    h.startWith(["a", "b", "c"]);
    h.join("late", 7);
    h.t += 2000;
    h.e.restore(structuredClone(h.e.state!), h.e.checkpoint(h.t - 1000), new Map(), h.t);
    expect(h.e.state!.phase).toBe("hiding");
    expect(h.e.state!.players.every((p) => !p.connected && p.graceUntil === h.t + 30_000)).toBe(true);
    expect(h.e.state!.round!.spectators).toContain(h.id("late"));

    const r = new Harness();
    r.startWith(["a", "b"]);
    r.toSeeking();
    r.advanceBy(100_000);
    expect(r.s.phase).toBe("results");
    r.t += 1000;
    r.e.restore(structuredClone(r.e.state!), null, new Map(), r.t);
    expect(r.e.state!.phase).toBe("results");
    expect(r.e.state!.results!.outcome).toBe("hiders");
    expect(r.e.state!.players.every((p) => !p.connected)).toBe(true);
    expect(r.e.state!.emptyExpiresAt).toBe(r.t + 600_000);
  });

  it("the third delivery at 179.9 s beats the 180 s deadline: cheese victory", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    const hole = h.e.map.mouseHoles[0]!.pos;
    const r = h.s.round!;
    r.deliveries.push({ piece: "cheese1", courier: h.id(b!), at: h.t }, { piece: "cheese2", courier: h.id(b!), at: h.t });
    h.e.vol.pieces[0]!.state = "delivered";
    h.e.vol.pieces[1]!.state = "delivered";
    const piece = h.e.vol.pieces[2]!;
    piece.state = "carried";
    piece.carrier = h.id(b!);
    h.t = h.s.phaseEndsAt! - 200;
    h.place(b!, [hole[0] - 0.6, hole[1], hole[2]]);
    h.t += 100; // 179.9 s
    h.move(b!, [hole[0] - 0.4, hole[1], hole[2]]);
    expect(h.e.state!.results!.outcome).toBe("cheese");
  });
});

describe("stale checkpoint carriers (review: cheese trapped forever)", () => {
  function setup() {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c", "d"]);
    const [b, c, d] = names(h, seeker);
    h.toSeeking();
    const pieces = h.e.vol.pieces;
    for (const [i, n] of [b, c, d].entries()) {
      pieces[i]!.state = "carried";
      pieces[i]!.carrier = h.id(n!);
    }
    const stale = h.e.checkpoint(h.t); // shows all three carried
    return { h, b: b!, c: c!, d: d!, stale };
  }

  it("drops cheese of a carrier who disconnected after the checkpoint, at the newer disconnect position", () => {
    const { h, b, stale } = setup();
    h.t += 2000;
    h.place(b, [0.5, 0, 1]);
    h.drop(b); // disconnect writes lastPos (0.5, 0, 1), newer than the checkpoint
    h.t += 1000;
    h.e.restore(structuredClone(h.e.state!), stale, new Map(), h.t);
    const piece = h.e.vol.pieces.find((p) => p.carrier === null && p.id === stale.pieces[0]!.id)!;
    expect(piece.state).toBe("dropped");
    expect(piece.pos).toEqual([0.5, 0, 1]);
    expect(piece.returnAt).toBe(h.t + 20_000);
  });

  it("drops cheese of a carrier caught after the checkpoint or who left the room", () => {
    const { h, c, d, stale } = setup();
    h.s.round!.hiders[h.id(c)]!.status = "caught";
    h.s.players = h.s.players.filter((p) => p.id !== h.id(d));
    h.t += 1000;
    h.e.restore(structuredClone(h.e.state!), stale, new Map(), h.t);
    expect(h.e.vol.pieces[1]!.state).toBe("dropped");
    expect(h.e.vol.pieces[2]).toMatchObject({ state: "dropped", carrier: null });
    expect(h.e.vol.pieces.every((p) => p.state !== "carried")).toBe(true);
    h.t += 21_000;
    h.e.tick(h.t);
    expect(h.e.vol.pieces[1]!.state).toBe("home");
  });

  it("keeps cheese with a carrier whose socket is still live (hibernation wake)", () => {
    const { h, b, stale } = setup();
    const live = new Map([[h.id(b), { epoch: h.s.players.find((p) => p.id === h.id(b))!.epoch }]]);
    h.e.restore(structuredClone(h.e.state!), stale, live, h.t + 500);
    expect(h.e.vol.pieces[0]!.state).toBe("carried");
  });
});

describe("restored drops keep the carrier id (re-review)", () => {
  it("a carrier caught within 1 s of a restore drop still gives the seeker the recovery point", () => {
    const h = new Harness({ seed: 5 });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    h.place(b!, [0, 0, 9]);
    const piece = h.e.vol.pieces[0]!;
    piece.state = "carried";
    piece.carrier = h.id(b!);
    const ck = h.e.checkpoint(h.t);
    h.t += 1000;
    h.e.restore(structuredClone(h.e.state!), ck, new Map(), h.t);
    expect(h.e.vol.pieces[0]!.state).toBe("dropped");
    expect(h.e.vol.lastDropAt[h.id(b!)]).toBe(h.t);
    expect(h.e.vol.lastDropAt.null).toBeUndefined();
    h.rejoin(seeker);
    h.place(seeker, [0, 0, 10.2], 0);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(200);
    expect(h.e.state!.round!.catches[0]).toMatchObject({ id: h.id(b!), carrier: true });
  });
});

describe("state from before remove-crouch", () => {
  it("restore normalizes the old crouching posture and moves a body that no longer fits to a free standing place", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b", "c"]);
    const [b] = names(h, seeker);
    h.toSeeking();
    const sid = h.id(seeker);
    const bid = h.id(b!);
    const ck = h.e.checkpoint(h.t);
    // An old (v1) seeker crouched under the MVP kitchen table (top 0.77 m, x -6..-4, z -6..-5):
    // the 1.0 m seeker body does not fit there.
    ck.pos[sid] = [-5, 0, -5.5, 0, 1 as never];
    ck.pos[bid] = [2.6, 0, -1.2, 0, 1 as never];
    const state = structuredClone(h.e.state!);
    const p = state.players.find((x) => x.id === bid)!;
    p.lastPosture = 1 as never;
    // Hibernation wake: every socket is live, so snapshots go out afterwards.
    const live = new Map(state.players.map((x) => [x.id, { epoch: x.epoch, pos: [2.6, 0, -1.2] as [number, number, number], at: 0, yaw: 0, posture: 1 as never }]));
    h.e.restore(state, ck, live, h.t);
    for (const ps of Object.values(h.e.vol.pos)) expect([Posture.standing, Posture.airborne]).toContain(ps.posture);
    for (const pl of h.e.state!.players) expect([Posture.standing, Posture.airborne]).toContain(pl.lastPosture);
    const sp = h.e.vol.pos[sid]!.pos;
    expect(bodyBlocked(HOUSE.boxes, sp, BODY.seeker.radius, BODY.seeker.height)).toBe(false);
    expect(Math.hypot(sp[0] + 5, sp[2] + 5.5)).toBeLessThan(1.5); // nearest free place, not the spawn
    expect(h.e.vol.pos[bid]!.pos).toEqual([2.6, 0, -1.2]); // a fitting pose is kept
    // Snapshots never carry the old value.
    h.clear();
    h.run(500);
    const snaps = [...h.inbox.values()].flat().flatMap((m) => (m.t === "snapshot" ? m.players : []));
    expect(snaps.length).toBeGreaterThan(0);
    for (const sp2 of snaps) expect(sp2[6]).not.toBe(1);
  });

  it("fitPose keeps a fitting position and finds the nearest free one otherwise; normalizePosture maps 1 to standing", () => {
    expect(normalizePosture(1)).toBe(Posture.standing);
    expect(normalizePosture(2)).toBe(Posture.airborne);
    expect(normalizePosture("x")).toBe(Posture.standing);
    expect(fitPose(HOUSE, BODY.hider, [2.6, 0, -1.2])).toEqual([2.6, 0, -1.2]);
    const out = fitPose(HOUSE, BODY.seeker, [-5, 0, -5.5])!;
    expect(bodyBlocked(HOUSE.boxes, out, BODY.seeker.radius, BODY.seeker.height)).toBe(false);
    expect(out[1]).toBeCloseTo(0, 3);
  });

  it("fitPose ranks free spots by settled 3D distance: a v1 mouse under the attic rail stays in the attic", () => {
    // A v1 mouse walked crouched under the MVP attic stair rail. The nearest free column horizontally
    // drops to the stairs 2.6 m below; a standing spot on the attic floor is 0.19 m away.
    const at: [number, number, number] = [-4.63, 3, -0.62];
    expect(bodyBlocked(HOUSE.boxes, at, BODY.hider.radius, BODY.hider.height)).toBe(true);
    const out = fitPose(HOUSE, BODY.hider, at)!;
    expect(bodyBlocked(HOUSE.boxes, out, BODY.hider.radius, BODY.hider.height)).toBe(false);
    expect(out[1]).toBeCloseTo(3, 3);
    expect(Math.hypot(out[0] - at[0], out[1] - at[1], out[2] - at[2])).toBeLessThan(0.25);
  });
});
