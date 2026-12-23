// Ghost pranks (OpenSpec ghost-pranks): who may prank what and when, and who is told.
import { describe, expect, it } from "vitest";
import { LIGHTS, PRANK, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import type { Light } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { isPranked, lampsId, prankTargets, type PrankedObject } from "../../src/shared/pranks";
import { fallWay } from "../../src/shared/topple";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const props = [...propSources(MAP).values()].map((s) => s.placement);
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const alone = props.find((p) => fallWay(MAP, p.slot) !== null && prankTargets(MAP).filter((t) => t.kind === "prop" && apart(t.at[0]!, p.pos) < PRANK.range + 0.3).length === 1)!;
/** A place where only `alone` is in reach. */
const by: Vec3 = [...alone.pos];
const lamp = prankTargets(MAP).find((t) => t.id === lampsId("living"))!.at[0]!;

/** Seeking with a cat (c1), a mouse (c2) and two ghosts (c3, c4). */
function seeking(light: Light = "day", pranks = true) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => light, pranks };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const cat = e.player(join(e, "c1", "Cat", 1, T0, { ticket: "ticket" })!)!;
  const [mouse, ghost, other] = [2, 3, 4].map((i) => e.player(join(e, `c${i}`, `M${i}`, i)!)!) as [typeof cat, typeof cat, typeof cat];
  e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
  expect(e.start(T0)).toBe(true);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  for (const g of [ghost, other]) {
    g.role = "ghost";
    g.caughtAt = 0;
    g.pos = [...by];
  }
  drain(e);
  const views = (conn: string) => sent(e, conn).flatMap((m) => (m.t === "pranks" ? [m.objects] : []));
  const own = (conn: string) => sent(e, conn).flatMap((m) => (m.t === "prank" ? [m] : []));
  const prank = (p: typeof cat, at: number) => e.message(p.id, { t: "prank" }, at);
  return { e, cat, mouse, ghost, other, start, views, own, prank, opts };
}

describe("ghost pranks", () => {
  it("everybody is told of the object, and only the ghost of its own time", () => {
    const { e, ghost, start, views, own, prank } = seeking();
    e.dirty = false;
    prank(ghost, start + 1000);
    expect(e.dirty).toBe(true);
    for (const c of ["c1", "c2", "c3", "c4"]) {
      expect(views(c)).toHaveLength(1);
      expect(views(c)[0]).toEqual([{ id: alone.slot, how: expect.stringMatching(/wobble|fall/), at: expect.any(Number) }]);
      const o = views(c)[0]![0]!;
      expect(o.at).toBe(start + 1000 + (o.how === "wobble" ? PRANK.wobbleLeadMs : 0));
    }
    expect(own("c3")).toEqual([{ t: "prank", readyAt: start + 1000 + PRANK.ghostMs }]);
    for (const c of ["c1", "c2", "c4"]) expect(own(c)).toEqual([]);
    // Nothing anybody else gets has the ghost in it.
    for (const c of ["c1", "c2"]) expect(JSON.stringify(sent(e, c))).not.toContain(`"${ghost.id}"`);
  });

  it("only ghosts prank, only during a round, and only when it is switched on", () => {
    const { e, cat, mouse, ghost, start, prank } = seeking();
    cat.pos = [...by];
    mouse.pos = [...by];
    prank(cat, start + 100);
    prank(mouse, start + 100);
    expect(e.state.pranks!.objects).toEqual([]);
    e.endRound("hiders", start + 200);
    drain(e);
    prank(ghost, start + 300);
    expect(e.out).toEqual([]);
    const off = seeking("day", false);
    off.prank(off.ghost, off.start + 100);
    expect(off.e.out).toEqual([]);
  });

  it("a ghost waits 10 s, the room 3 s, and the room's rest costs a ghost nothing", () => {
    const { e, ghost, other, start, own, prank } = seeking();
    const many = props.find((p) => prankTargets(MAP).filter((t) => t.kind === "prop" && apart(t.at[0]!, p.pos) < PRANK.range).length > 3)!;
    ghost.pos = [...many.pos];
    other.pos = [...many.pos];
    prank(ghost, start);
    prank(other, start + PRANK.roomMs - 1);
    expect(own("c4")).toEqual([{ t: "prank", readyAt: start + PRANK.roomMs - 1, error: "room" }]);
    prank(other, start + PRANK.roomMs);
    expect(own("c4").at(-1)).toEqual({ t: "prank", readyAt: start + PRANK.roomMs + PRANK.ghostMs });
    prank(ghost, start + PRANK.ghostMs - 1);
    expect(own("c3").at(-1)).toEqual({ t: "prank", readyAt: start + PRANK.ghostMs, error: "cooldown" });
    drain(e);
    prank(ghost, start + PRANK.ghostMs);
    expect(own("c3")).toEqual([{ t: "prank", readyAt: start + 2 * PRANK.ghostMs }]);
  });

  it("eight ghosts at once: one prank, and the others keep their own time", () => {
    const { e, ghost, start } = seeking();
    const many = props.find((p) => prankTargets(MAP).filter((t) => t.kind === "prop" && apart(t.at[0]!, p.pos) < PRANK.range).length > 3)!;
    const ghosts = Array.from({ length: 8 }, (_, i) => ({ ...ghost, id: `g${i}`, conn: `g${i}`, pos: [...many.pos] as Vec3 }));
    e.players.push(...ghosts);
    for (const g of ghosts) e.message(g.id, { t: "prank" }, start + 1);
    const answers = ghosts.map((g) => sent(e, g.id).find((m) => m.t === "prank"));
    expect(answers[0]).toEqual({ t: "prank", readyAt: start + 1 + PRANK.ghostMs });
    for (const a of answers.slice(1)) expect(a).toEqual({ t: "prank", readyAt: start + 1, error: "room" });
    expect(e.state.pranks!.objects).toHaveLength(1);
  });

  it("nothing in reach, and a mouse in disguise is nothing", () => {
    const { e, mouse, ghost, start, own, views, prank } = seeking();
    const bare = [...MAP.waypoints].map((w) => w.pos).find((p) => prankTargets(MAP).every((t) => t.kind === "lamps" || apart(t.at[0]!, p) > PRANK.range + 0.2))!;
    ghost.pos = [...bare];
    mouse.pos = [...bare];
    mouse.mask = { slot: alone.slot, seed: 1, tail: 0, turn: 0, since: start };
    prank(ghost, start + 1);
    expect(own("c3")).toEqual([{ t: "prank", readyAt: start + 1, error: "nothing" }]);
    for (const c of ["c1", "c2", "c4"]) expect(views(c)).toEqual([]);
    // The own time is not used.
    ghost.pos = [...by];
    prank(ghost, start + 2);
    expect(e.state.pranks!.objects).toHaveLength(1);
  });

  it("the choice is the same with and without a mouse in disguise beside the objects", () => {
    const picks = (masked: boolean) => {
      const { e, mouse, ghost, start, prank } = seeking();
      mouse.pos = [...by];
      if (masked) mouse.mask = { slot: alone.slot, seed: 1, tail: 0, turn: 0, since: start };
      prank(ghost, start + 1);
      return e.state.pranks!.objects;
    };
    expect(picks(true)).toEqual(picks(false));
  });

  it("wobbles and falls both happen, and an object that lies is no target until it stands", () => {
    const { e, ghost, start, prank } = seeking();
    const kinds = new Set<string>();
    let now = start;
    for (let i = 0; i < 12; i++) {
      now = start + i * 3000;
      e.state.pranks!.ready = {};
      const lying = e.state.pranks!.objects.some((o) => isPranked(o, now));
      prank(ghost, now);
      const last = e.state.pranks!.objects.at(-1)!;
      if (lying) expect(last.at).toBeLessThan(now);
      else kinds.add(last.how);
    }
    expect([...kinds].sort()).toEqual(["fall", "wobble"]);
  });

  it("whoever comes back sees what lies, and a ghost its own time; a new round starts clean", () => {
    const { e, mouse, ghost, start, views, own, prank } = seeking();
    prank(ghost, start + 1000);
    const o: PrankedObject = { id: alone.slot, how: "fall", at: start + 1000 };
    e.state.pranks!.objects = [o];
    e.disconnect("c2", start + 2000);
    e.disconnect("c3", start + 2000);
    drain(e);
    join(e, "c5", "x", 5, start + 6000, { token: mouse.token });
    join(e, "c6", "x", 5, start + 6000, { token: ghost.token });
    join(e, "c7", "Late", 6, start + 6000);
    for (const c of ["c5", "c6", "c7"]) expect(views(c)).toEqual([[o]]);
    expect(own("c6")).toEqual([{ t: "prank", readyAt: start + 1000 + PRANK.ghostMs }]);
    expect(own("c5")).toEqual([]);
    e.endRound("hiders", start + 7000);
    expect(e.start(start + 8000)).toBe(true);
    expect(e.state.pranks).toEqual({ objects: [], last: null, ready: {}, told: [] });
  });

  it("a restart of the room keeps what lies and every time", () => {
    const { e, ghost, start, views, prank, opts } = seeking();
    prank(ghost, start + 1000);
    const o: PrankedObject = { id: alone.slot, how: "fall", at: start + 1000 };
    e.state.pranks!.objects = [o, { id: "gone-from-the-map", how: "fall", at: start + 1000 }];
    e.state.checkpointAt = start + 1000;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 2000, new Set(["c1", "c2", "c3", "c4"]), opts);
    const told = (conn: string) => sent(again, conn).flatMap((m) => (m.t === "pranks" ? [m.objects] : []));
    for (const c of ["c1", "c2", "c3", "c4"]) expect(told(c)).toEqual([[o]]);
    again.message(ghost.id, { t: "prank" }, start + 3000);
    expect(sent(again, "c3").at(-1)).toEqual({ t: "prank", readyAt: start + 1000 + PRANK.ghostMs, error: "cooldown" });
    expect(views("c1")).toHaveLength(1);
  });

  it("a restart loses nothing since the room was last written", () => {
    const { e, ghost, start, prank, opts } = seeking();
    e.state.checkpointAt = start;
    // As the room does it: written whenever something has changed.
    let stored = e.serialize();
    e.dirty = false;
    for (const act of [() => e.advance(start + 900), () => prank(ghost, start + 1000), () => e.advance(start + 1100)]) {
      act();
      if (e.dirty) stored = e.serialize();
      e.dirty = false;
    }
    const again = RoomEngine.restore(stored, MAP, start + 1200, new Set(["c1", "c2", "c3", "c4"]), opts);
    expect(again.state.pranks!.objects).toEqual(e.state.pranks!.objects);
    expect(again.state.pranks!.last).toBe(start + 1000);
    expect(again.state.pranks!.ready).toEqual({ [ghost.id]: start + 1000 + PRANK.ghostMs });
  });

  it("a round that began before pranks were switched on has them after the restart", () => {
    const { e, ghost, start, opts } = seeking("day", false);
    expect(e.state.pranks).toBeNull();
    e.state.checkpointAt = start;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 200, new Set(["c1", "c2", "c3", "c4"]), { ...opts, pranks: true });
    again.message(ghost.id, { t: "prank" }, start + 700);
    expect(sent(again, "c3").at(-1)).toMatchObject({ t: "pranks" });
    expect(again.state.pranks!.objects).toHaveLength(1);
    // Between rounds there are none.
    e.endRound("hiders", start + 100);
    expect(RoomEngine.restore(e.serialize(), MAP, start + 200, new Set(["c1"]), { ...opts, pranks: true }).state.pranks).toBeNull();
  });

  it("a round that goes on after pranks were switched off has none", () => {
    const { e, ghost, start, prank, opts } = seeking();
    prank(ghost, start + 1000);
    e.state.checkpointAt = start + 1000;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 1200, new Set(["c1", "c2", "c3", "c4"]), { ...opts, pranks: false });
    again.message(ghost.id, { t: "prank" }, start + 20_000);
    again.advance(start + 20_050);
    expect(again.state.pranks).toBeNull();
    for (const c of ["c1", "c2", "c3", "c4"]) expect(sent(again, c).filter((m) => m.t === "pranks" || m.t === "prank")).toEqual([]);
  });
});

describe("pranks in the evening", () => {
  it("lamps are targets only in the evening and only where they are lit", () => {
    const day = seeking();
    day.ghost.pos = [...lamp];
    day.prank(day.ghost, day.start + 1);
    expect(day.own("c3")[0]!.error).toBe("nothing");

    const { e, ghost, other, start, views, own, prank } = seeking("evening");
    ghost.pos = [...lamp];
    other.pos = [...lamp];
    prank(ghost, start + 1);
    for (const c of ["c1", "c2", "c4"]) expect(views(c)).toEqual([[{ id: "lamps:living", how: "dim", at: start + 1 }]]);
    e.state.lamps!.dark.push({ room: "living", since: start + 5000, until: start + 25_000 });
    prank(other, start + 6000);
    expect(own("c4").at(-1)!.error).toBe("nothing");
  });

  it("in a dark room the cat is told of an object only when it comes near", () => {
    const { e, cat, ghost, start, views, prank } = seeking("evening");
    e.state.lamps!.dark = MAP.rooms.map((r) => ({ room: r.id, since: start, until: start + 60_000 }));
    const at = (d: number): Vec3 => [by[0] + d, by[1], by[2]];
    cat.pos = at(LIGHTS.lantern + 2.5);
    ghost.pos = [...by];
    prank(ghost, start + 1000);
    const o: PrankedObject = { id: alone.slot, how: "fall", at: start + 1000 };
    e.state.pranks!.objects = [o];
    // Everybody else knows; the cat gets no message at all.
    for (const c of ["c2", "c3", "c4"]) expect(views(c)).toHaveLength(1);
    expect(sent(e, "c1").filter((m) => m.t === "pranks" || m.t === "prank")).toEqual([]);
    e.advance(start + 5000);
    expect(views("c1")).toEqual([]);
    cat.pos = at(LIGHTS.lantern - 0.1);
    e.advance(start + 6000);
    e.advance(start + 6050);
    expect(views("c1")).toEqual([[o]]);
    // What it knows is not taken back, nor told again.
    cat.pos = at(LIGHTS.lantern + 2);
    e.advance(start + 7000);
    e.state.lamps!.dark = [];
    e.advance(start + 8000);
    expect(views("c1")).toHaveLength(1);
  });

  it("what the cat knows is what it was sent: nothing new while it is away, and nothing lost at a restart", () => {
    const dark = (start: number) => MAP.rooms.map((r) => ({ room: r.id, since: start, until: start + 90_000 }));
    const o = (start: number): PrankedObject => ({ id: alone.slot, how: "fall", at: start + 1000 });
    // Away while it is light, back in the dark and far from it.
    const a = seeking("evening");
    a.cat.pos = [by[0] + LIGHTS.lantern + 2.5, by[1], by[2]];
    a.e.disconnect("c1", a.start + 500);
    a.e.state.pranks!.objects = [o(a.start)];
    a.e.advance(a.start + 1500);
    a.e.state.lamps!.dark = dark(a.start);
    a.e.advance(a.start + 2000);
    join(a.e, "c9", "x", 5, a.start + 3000, { token: a.cat.token });
    a.e.advance(a.start + 3050);
    expect(a.views("c9")).toEqual([]);

    // Told while it was light: it still knows after the lights went out and the room restarted, and after a reload.
    const b = seeking("evening");
    b.cat.pos = [by[0] + LIGHTS.lantern + 2.5, by[1], by[2]];
    b.e.dirty = false;
    b.e.state.pranks!.objects = [o(b.start)];
    b.e.advance(b.start + 1500);
    expect(b.views("c1")).toEqual([[o(b.start)]]);
    expect(b.e.dirty).toBe(true);
    b.e.state.lamps!.dark = dark(b.start);
    b.e.state.checkpointAt = b.start + 1500;
    const again = RoomEngine.restore(b.e.serialize(), MAP, b.start + 2000, new Set(["c1", "c2", "c3", "c4"]), b.opts);
    expect(sent(again, "c1").flatMap((m) => (m.t === "pranks" ? [m.objects] : []))).toEqual([[o(b.start)]]);
    again.disconnect("c1", b.start + 2500);
    join(again, "c9", "x", 5, b.start + 3000, { token: b.cat.token });
    expect(sent(again, "c9").flatMap((m) => (m.t === "pranks" ? [m.objects] : []))).toEqual([[o(b.start)]]);
  });

  it("the cat is told when the light comes back, and nothing once the object stands again", () => {
    const { e, cat, start, views } = seeking("evening");
    const dark = MAP.rooms.map((r) => ({ room: r.id, since: start, until: start + 90_000 }));
    e.state.lamps!.dark = [...dark];
    cat.pos = [by[0] + 8, by[1], by[2]];
    const o: PrankedObject = { id: alone.slot, how: "fall", at: start + 1000 };
    e.state.pranks!.objects = [o];
    e.advance(start + 2000);
    expect(views("c1")).toEqual([]);
    e.state.lamps!.dark = [];
    e.advance(start + 3000);
    expect(views("c1")).toEqual([[o]]);
    drain(e);
    e.advance(start + 1000 + PRANK.lieMs + PRANK.riseMs);
    expect(views("c1")).toEqual([]);
    expect(e.state.pranks!.objects).toEqual([]);
  });
});
