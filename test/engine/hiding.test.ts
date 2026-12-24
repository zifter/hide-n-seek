// The record of who hid where (OpenSpec hiding-places): what it keeps, and that nothing of it is told before the end.
import { describe, expect, it } from "vitest";
import { cageExits } from "../../src/shared/cage";
import { ECONOMY, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { HIDING, type HidingStory } from "../../src/shared/hiding";
import { FLAT } from "../../src/shared/maps/flat";
import type { SoloSettings } from "../../src/shared/protocol";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, goOn, join, sent, T0 } from "./helpers";

const FAR: Vec3 = [7, 0, 8];
const HOME: Vec3 = [2, 0, 4.5];

function round(names = ["A", "B", "C"], opts: { hiding?: boolean; economy?: boolean; cage?: boolean } = {}) {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, ...opts });
  names.forEach((name, i) => join(e, `c${i}`, name, i, T0, i === 0 ? { ticket: "ticket" } : {}));
  e.message(e.state.hostId!, { t: "start" }, T0);
  let now = T0 + ROUND.hidingMs;
  e.advance(now);
  const cat = e.seeker()!;
  const [mouse, other] = e.hidersInPlay() as [Player, Player];
  cat.pos = [...FAR];
  mouse.pos = [...HOME];
  if (other) other.pos = [12, 0, 4.5];
  /** Lets `s` seconds go by; `each` moves whom it likes, at every step. */
  const go = (s: number, each: (k: number) => void = () => {}) => {
    const steps = Math.round(s * 20);
    for (let i = 1; i <= steps; i++) (each(i / steps), e.advance((now += 50)));
  };
  /** The cat walks by at this distance and away again. */
  const walkBy = (d: number, near: () => void = () => {}) => go(4, (k) => ((cat.pos = [HOME[0] - 3.5 + 7 * k, 0, HOME[2] - d]), Math.abs(k - 0.5) < 0.02 && near()));
  const end = (): HidingStory | undefined => {
    while (e.state.phase === "seeking") e.advance((now += 50));
    expect(e.state.phase).toBe("results");
    return sent(e, "c1").flatMap((m) => (m.t === "hiding" ? [m.story] : []))[0];
  };
  return { e, cat, mouse, other, go, walkBy, end, now: () => now };
}
const of = (s: HidingStory | undefined, p: Player) => s!.mice.find((m) => m.id === p.id)!;

describe("the hiding places of a round", () => {
  it("are told to everybody once it is over, and not a word of them before", () => {
    const { e, mouse, cat, go, end } = round();
    drain(e);
    go(30);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "hiding")).toBe(false);
    expect(e.serialize()).not.toContain('"places"');
    const story = end();
    expect(e.out.filter((o) => "msg" in o && o.msg.t === "hiding")).toEqual([{ to: "all", msg: { t: "hiding", story } }]);
    expect(story!.mice.map((m) => m.id)).not.toContain(cat.id);
    expect(story).toMatchObject({ round: 1 });
    expect(story!.partial).toBeUndefined();
    expect(of(story, mouse).places[0]!.pos).toEqual(HOME);
    expect(Math.abs(of(story, mouse).places[0]!.ms - e.state.seekingMs)).toBeLessThan(300);
  });

  it("go on for a mouse that a friend lets out of the cage; the cage itself is no hiding place", () => {
    const { e, cat, mouse, other, go, end, now } = round(["A", "B", "C"], { cage: true });
    go(20);
    // Caught at home, over the house where nothing else is in reach.
    cat.pos = [HOME[0] - 0.6, HOME[1], HOME[2]];
    e.startSwing(cat, Math.PI / 2, now());
    go(1);
    expect(mouse.role).toBe("caged");
    cat.pos = [...FAR];
    const seat = [...mouse.pos];
    go(10);
    Object.assign(other, { pos: [...cageExits(e.map)[0]!.pos], groundY: 0 });
    e.message(other.id, { t: "open" }, now());
    go(5);
    expect(mouse.role).toBe("hider");
    mouse.pos = [9, 0, 1];
    go(15);
    const { places } = of(end(), mouse);
    expect(places.map((p) => p.pos)).toContainEqual(HOME);
    expect(places.map((p) => p.pos)).toContainEqual([9, 0, 1]);
    expect(places.some((p) => Math.hypot(p.pos[0] - seat[0]!, p.pos[2] - seat[2]!) < 0.3 && p.pos[1] > 0.1)).toBe(false);
  });

  it("are the longest ones, the time in one place counts together, and a short stop is none", () => {
    const { mouse, go, end } = round();
    const at = (p: Vec3, s: number) => ((mouse.pos = p), go(s));
    at(HOME, 10);
    at([5.5, 0, 1.5], 3);
    at([9, 0, 1], 6);
    at([2.3, 0, 4.4], 5);
    at([12, 0, 4.5], 30);
    at([5, 0, 5], 5);
    // To the end of the 100 s.
    at([11, 0, 8], 42);
    const places = of(end(), mouse).places;
    expect(places).toHaveLength(HIDING.told);
    expect(places.map((p) => p.pos)).toEqual([[11, 0, 8], [12, 0, 4.5], HOME]);
    expect(places.slice(1).map((p) => Math.round(p.ms / 1000))).toEqual([30, 15]);
  });

  it("name the object it was for most of the time there", () => {
    const { mouse, other, go, end } = round();
    const [slot, { kind }] = [...propSources(FLAT)][0]!;
    const be = (p: Player, on: boolean) => (p.mask = on ? { slot, seed: 1, tail: 0, turn: 0, since: 1e15 } : null);
    be(mouse, true);
    be(other, true);
    go(20);
    be(mouse, false);
    be(other, false);
    go(5);
    // One goes elsewhere, the other stays as a mouse for the rest of the round.
    mouse.pos = [9, 0, 1];
    const story = end();
    expect(of(story, mouse).places.map((p) => p.as)).toEqual([undefined, kind]);
    expect(of(story, other).places.map((p) => p.as)).toEqual([undefined]);
  });

  it("stay few in the longest round of ten", () => {
    const { e, go, end } = round(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]);
    // Everybody has a new place every five seconds.
    let k = 0;
    while (k < 40) (k++, e.hidersInPlay().forEach((m, i) => (m.pos = [1 + ((k * 1.7 + i) % 12), 0, 1 + ((k * 1.1 + i * 0.7) % 8)])), go(5));
    const story = end()!;
    expect(story.mice).toHaveLength(9);
    expect(JSON.stringify(story).length).toBeLessThan(3500);
  });
});

describe("the closest pass of the cat", () => {
  it("is the nearest one it made without noticing", () => {
    const { mouse, other, go, walkBy, end } = round();
    go(5);
    walkBy(1.2);
    walkBy(0.6);
    walkBy(0.9);
    const story = end();
    expect(of(story, mouse).near!.d).toBeCloseTo(0.6, 1);
    expect(of(story, other).near).toBeUndefined();
  });

  it("is none when it swung the net there, nor the walk to the catch", () => {
    const { e, cat, mouse, go, walkBy, end, now } = round();
    go(5);
    walkBy(1.5);
    walkBy(0.7, () => e.startSwing(cat, Math.PI, now()));
    // It swung the other way.
    expect(e.hidersInPlay()).toContain(mouse);
    expect(of(end(), mouse).near!.d).toBeCloseTo(1.5, 1);

    const b = round(["A", "B"]);
    b.go(5);
    b.go(2, (k) => (b.cat.pos = [HOME[0], 0, HOME[2] - 3 + 2 * k]));
    b.e.startSwing(b.cat, 0, b.now());
    b.go(1);
    expect(b.e.state.phase).toBe("results");
    const story = sent(b.e, "c1").flatMap((m) => (m.t === "hiding" ? [m.story] : []))[0];
    expect(of(story, b.mouse).near).toBeUndefined();
    expect(of(story, b.mouse).places).toHaveLength(1);
  });

  it("is none while the cat is still there at the end, with or without a swing on its way", () => {
    for (const swing of [false, true]) {
      const { e, cat, mouse, go, now, end } = round(["A", "B"]);
      while (now() < e.state.deadline! - 2000) go(1);
      go(1.9, (k) => (cat.pos = [HOME[0], 0, HOME[2] - 3 + 2.4 * k]));
      if (swing) e.startSwing(cat, 0, now());
      expect(of(end(), mouse).near).toBeUndefined();
    }
  });

  it("is none for a mouse on the run, nor through a wall", () => {
    const a = round();
    a.go(6, (k) => ((a.mouse.pos = [1 + 6 * k, 0, 4.5]), (a.cat.pos = [0.2 + 6 * k, 0, 4.5])));
    a.cat.pos = [...FAR];
    expect(of(a.end(), a.mouse).near).toBeUndefined();
    const b = round();
    b.mouse.pos = [2, 0, 5.7];
    b.go(5);
    b.go(4, (k) => (b.cat.pos = [6 * k, 0, 6.4]));
    b.cat.pos = [...FAR];
    expect(of(b.end(), b.mouse).near).toBeUndefined();
  });
});

describe("who is told, and when not", () => {
  it("tells a player who comes back or joins on the results, and forgets it with the next round", () => {
    const { e, end, now } = round();
    const story = end();
    drain(e);
    join(e, "late", "Late", 9, now() + 500);
    expect(sent(e, "late").filter((m) => m.t === "hiding")).toEqual([{ t: "hiding", story }]);
    goOn(e, now() + 1000);
    expect(e.state.phase).toBe("hiding");
    drain(e);
    join(e, "later", "Later", 10, now() + 1500);
    expect(sent(e, "later").some((m) => m.t === "hiding")).toBe(false);
  });

  it("says that the beginning is missing after a restart in the round, and nothing after one on the results", () => {
    const { e, mouse, go, end, now } = round();
    // Also a moment after Go.
    go(1);
    e.state.checkpointAt = now();
    const conns = new Set(["c0", "c1", "c2"]);
    const again = RoomEngine.restore(e.serialize(), FLAT, now() + 1000, conns, { botsEnabled: true });
    again.advance(now() + 6000);
    again.advance(again.state.deadline!);
    const story = sent(again, "c1").flatMap((m) => (m.t === "hiding" ? [m.story] : []))[0];
    expect(story).toMatchObject({ round: 1, partial: true });
    expect(story!.mice.map((m) => m.id)).toContain(mouse.id);
    end();
    const later = RoomEngine.restore(e.serialize(), FLAT, now() + 100, conns, { botsEnabled: true });
    drain(later);
    join(later, "x", "X", 9, now() + 200);
    expect(later.state.phase).toBe("results");
    expect(sent(later, "x").some((m) => m.t === "hiding")).toBe(false);
  });

  it("is silent when it is switched off", () => {
    const { go, end } = round(undefined, { hiding: false });
    go(5);
    expect(end()).toBeUndefined();
  });
});

describe("alone with bots", () => {
  const solo: SoloSettings = { role: "mouse", bots: 2, difficulty: "easy" };
  it("the next round waits while they are open, also in a room without coins, at most as long as for the shop", () => {
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, solo).state, FLAT, { botsEnabled: true, random: () => "tok", economy: false });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    for (let t = T0 + ROUND.hidingMs; t < T0 + ROUND.hidingMs + 10_000; t += 100) e.advance(t);
    const end = e.state.deadline!;
    e.advance(end);
    e.message(me, { t: "shop", open: true }, end + 3000);
    e.advance(end + ECONOMY.openShopMs - 1);
    expect(e.state.phase).toBe("results");
    e.advance(end + ECONOMY.openShopMs);
    expect(e.state.phase).toBe("hiding");
  });

  it("keeps waiting through a restart, and goes on when they are closed", () => {
    const opts = { botsEnabled: true, random: () => "tok", economy: false };
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, solo).state, FLAT, opts);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    for (let t = T0 + ROUND.hidingMs; e.state.phase !== "results"; t += 100) e.advance(t);
    const end = e.state.endedAt!;
    e.message(me, { t: "shop", open: true }, end + 2000);
    const again = RoomEngine.restore(e.serialize(), FLAT, end + 8000, new Set(["c1"]), opts);
    expect([again.state.phase, again.state.deadline]).toEqual(["results", end + ECONOMY.openShopMs]);
    again.message(me, { t: "shop", open: false }, end + 12_000);
    expect(again.state.phase).toBe("hiding");
  });
});
