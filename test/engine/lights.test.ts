// Switching the light off and on in an evening round (OpenSpec lights-out).
import { describe, expect, it } from "vitest";
import { LIGHTS, PROTOCOL_VERSION, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import type { Light, LightsEvent, LightsView } from "../../src/shared/lights";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import type { MapDef } from "../../src/shared/maps/types";
import { CLOSE } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const cord = (room: string) => MAP.cords.find((c) => c.room === room)!;
const before = (room: string, d = 0.35): Vec3 => {
  const c = cord(room);
  return [c.pos[0] + Math.sin(c.yaw) * d, c.pos[1], c.pos[2] + Math.cos(c.yaw) * d];
};

const BOX = MAP.fuseBox!;
const atBox: Vec3 = [BOX.pos[0] + Math.sin(BOX.yaw) * 0.35, BOX.pos[1], BOX.pos[2] + Math.cos(BOX.yaw) * 0.35];

/** A room with a cat (c1) and two mice (c2, c3) at the start of seeking. */
function seeking(light: Light = "evening", map: MapDef = MAP) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => light };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, map, null).state, map, opts);
  const cat = e.player(join(e, "c1", "Cat", 1, T0, { ticket: "ticket" })!)!;
  const mouse = e.player(join(e, "c2", "A", 2)!)!;
  const friend = e.player(join(e, "c3", "B", 3)!)!;
  e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
  expect(e.start(T0)).toBe(true);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  expect(e.state.phase).toBe("seeking");
  drain(e);
  const put = (p: typeof cat, pos: Vec3) => (p.pos = [...pos] as Vec3);
  put(cat, before("garden"));
  put(mouse, before("living"));
  put(friend, before("kitchen"));
  const lights = (conn = "c1") => sent(e, conn).flatMap((m) => (m.t === "lights" ? [m as { lights: LightsView; event?: LightsEvent }] : []));
  return { e, cat, mouse, friend, start, put, lights, opts };
}

describe("light cords", () => {
  it("a mouse puts out the light in its room, everybody hears of it, and it comes back by itself", () => {
    const { e, mouse, start, lights } = seeking();
    e.message(mouse.id, { t: "pull", id: "cord-living" }, start + 1000);
    const until = start + 1000 + LIGHTS.darkMs;
    for (const c of ["c1", "c2", "c3"]) expect(lights(c)).toEqual([{ t: "lights", lights: { dark: [{ room: "living", since: start + 1000, until }], resting: [], fuse: "ready" }, event: { kind: "off", id: "cord-living", at: start + 1000 } }]);
    drain(e);
    e.advance(until - 1);
    expect(lights()).toEqual([]);
    // Seen late, it still came back in time.
    e.advance(until + 40);
    expect(lights()).toEqual([{ t: "lights", lights: { dark: [], resting: [{ id: "cord-living", until: until + LIGHTS.restMs }], fuse: "ready" }, event: { kind: "back", id: "cord-living", at: until } }]);
  });

  it("the cat puts it on again with the same cord, and the cord then rests", () => {
    const { e, cat, mouse, start, put, lights } = seeking();
    const pull = (p: typeof cat, at: number) => e.message(p.id, { t: "pull", id: "cord-living" }, at);
    // The light is on: nothing for the cat to do.
    put(cat, before("living", 0.6));
    pull(cat, start + 500);
    pull(mouse, start + 1000);
    pull(mouse, start + 1500);
    expect(lights().map((m) => m.event!.kind)).toEqual(["off"]);
    pull(cat, start + 3000);
    expect(lights().at(-1)).toMatchObject({ lights: { dark: [], resting: [{ id: "cord-living", until: start + 3000 + LIGHTS.restMs }] }, event: { kind: "on" } });
    pull(mouse, start + 3000 + LIGHTS.restMs - 1);
    expect(lights()).toHaveLength(2);
    pull(mouse, start + 3000 + LIGHTS.restMs);
    expect(lights().at(-1)!.event!.kind).toBe("off");
  });

  it("two rooms can be dark at once", () => {
    const { e, mouse, friend, start } = seeking();
    e.message(mouse.id, { t: "pull", id: "cord-living" }, start + 1000);
    e.message(friend.id, { t: "pull", id: "cord-kitchen" }, start + 2000);
    expect(e.state.lamps!.dark.map((d) => d.room)).toEqual(["living", "kitchen"]);
    e.advance(start + 1000 + LIGHTS.darkMs);
    expect(e.state.lamps!.dark.map((d) => d.room)).toEqual(["kitchen"]);
  });

  it("does nothing out of reach, for an object, for paws with cheese, for the caught, or while mice hide", () => {
    const { e, mouse, friend, start, put, lights } = seeking();
    const pull = (id = "cord-living") => e.message(mouse.id, { t: "pull", id }, start + 1000);
    put(mouse, before("living", LIGHTS.range + 0.1));
    pull();
    put(mouse, before("living"));
    pull("cord-kitchen");
    pull("cord-attic");
    pull("nothing");
    mouse.mask = { slot: MAP.placements[0]!.slot, seed: 1, tail: 0, turn: 0, since: start } as never;
    pull();
    mouse.mask = null;
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: mouse.id });
    pull();
    Object.assign(e.state.cheese[0]!, { state: "home", carrier: null });
    mouse.role = "ghost";
    pull();
    mouse.role = "hider";
    e.state.phase = "hiding";
    pull();
    e.state.phase = "seeking";
    expect(lights()).toEqual([]);
    pull();
    expect(lights()).toHaveLength(1);
    expect(friend.role).toBe("hider");
  });

  it("whoever joins or comes back learns what is dark; the next round starts with all lamps on", () => {
    const { e, mouse, start, lights } = seeking();
    e.message(mouse.id, { t: "pull", id: "cord-living" }, start + 1000);
    drain(e);
    join(e, "c4", "Late", 4, start + 2000);
    join(e, "c5", "Back", 2, start + 2000, { token: mouse.token });
    for (const c of ["c4", "c5"]) expect(lights(c)[0]!.lights.dark).toHaveLength(1);
    e.endRound("hiders", start + 3000);
    expect(e.state.lamps).toBeNull();
    drain(e);
    e.start(start + 4000);
    expect(lights("c5")).toEqual([{ t: "lights", lights: { dark: [], resting: [], fuse: "ready" } }]);
  });

  it("a restart of the room keeps the dark and its end", () => {
    const { e, mouse, start, opts } = seeking();
    e.message(mouse.id, { t: "pull", id: "cord-living" }, start + 1000);
    e.state.checkpointAt = start + 1000;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 2000, new Set(["c1", "c2", "c3"]), opts);
    expect(again.state.lamps!.dark).toEqual([{ room: "living", since: start + 1000, until: start + 1000 + LIGHTS.darkMs }]);
    again.advance(start + 1000 + LIGHTS.darkMs);
    expect(again.state.lamps!.dark).toEqual([]);
  });
});

describe("the fuse box", () => {
  it("puts out every room for a time, once per round", () => {
    const { e, mouse, start, put, lights } = seeking();
    const pull = (at: number, id = BOX.id) => e.message(mouse.id, { t: "pull", id }, at);
    pull(start + 500);
    expect(lights()).toEqual([]);
    put(mouse, atBox);
    pull(start + 1000);
    const until = start + 1000 + LIGHTS.fuseMs;
    expect(lights().at(-1)).toEqual({ t: "lights", lights: { dark: MAP.rooms.map((r) => ({ room: r.id, since: start + 1000, until })), resting: [], fuse: "out" }, event: { kind: "fuse", id: BOX.id, at: start + 1000 } });
    e.advance(until);
    expect(lights().at(-1)).toEqual({ t: "lights", lights: { dark: [], resting: [], fuse: "used" }, event: { kind: "back", id: BOX.id, at: until } });
    pull(until + 1000);
    expect(lights()).toHaveLength(2);
    // A new round, a new fuse.
    e.endRound("hiders", until + 2000);
    e.start(until + 3000);
    expect(lights().at(-1)!.lights.fuse).toBe("ready");
  });

  it("is not for the cat, an object or full paws", () => {
    const { e, cat, mouse, start, put, lights } = seeking();
    for (const p of [cat, mouse]) put(p, atBox);
    e.message(cat.id, { t: "pull", id: BOX.id }, start + 1000);
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: mouse.id });
    e.message(mouse.id, { t: "pull", id: BOX.id }, start + 1000);
    expect(lights()).toEqual([]);
  });

  it("lets no cord work meanwhile, and leaves a room dark whose cord still keeps it so", () => {
    const { e, cat, mouse, friend, start, put, lights } = seeking();
    put(mouse, atBox);
    e.message(friend.id, { t: "pull", id: "cord-kitchen" }, start + 1000);
    e.message(mouse.id, { t: "pull", id: BOX.id }, start + 8000);
    const until = start + 8000 + LIGHTS.fuseMs;
    expect(lights().at(-1)!.lights.dark.find((d) => d.room === "kitchen")).toEqual({ room: "kitchen", since: start + 1000, until });
    drain(e);
    put(cat, before("kitchen", 0.6));
    put(friend, before("hall"));
    e.message(cat.id, { t: "pull", id: "cord-kitchen" }, start + 9000);
    e.message(friend.id, { t: "pull", id: "cord-hall" }, start + 9000);
    expect(lights()).toEqual([]);
    // The kitchen's own time runs out in the dark: nobody hears it.
    e.advance(start + 1000 + LIGHTS.darkMs);
    expect(lights()).toHaveLength(1);
    expect(lights()[0]!.event).toBeUndefined();
    e.advance(until);
    expect(lights().at(-1)!.lights).toMatchObject({ dark: [], fuse: "used" });
  });

  it("a cord pulled before it keeps its room dark for its own time, whichever ends first", () => {
    for (const gap of [4000, 5000, 6000]) {
      const { e, mouse, friend, start, put, lights } = seeking();
      put(mouse, atBox);
      e.message(friend.id, { t: "pull", id: "cord-kitchen" }, start + 1000);
      e.message(mouse.id, { t: "pull", id: BOX.id }, start + 1000 + gap);
      const [own, house] = [start + 1000 + LIGHTS.darkMs, start + 1000 + gap + LIGHTS.fuseMs];
      e.advance(house);
      expect(lights().at(-1)!.lights, `${gap}`).toMatchObject({ dark: own > house ? [{ room: "kitchen", until: own }] : [], fuse: "used" });
      e.advance(Math.max(own, house));
      expect(lights().at(-1)!.lights.dark, `${gap}`).toEqual([]);
    }
  });

  it("hides far mice from the cat in every room, also after a restart of the room", () => {
    const { e, cat, mouse, friend, start, put, opts } = seeking();
    put(mouse, atBox);
    put(friend, [-3, 0, 2]);
    put(cat, [2, 0, 2]);
    e.message(mouse.id, { t: "pull", id: BOX.id }, start + 1000);
    e.advance(start + 1100);
    expect(e.statesFor(cat)).toEqual([]);
    expect(e.statesFor(friend)).toHaveLength(2);
    e.state.checkpointAt = start + 1100;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 2000, new Set(["c1", "c2", "c3"]), opts);
    expect(again.statesFor(again.seeker()!)).toEqual([]);
    again.advance(start + 1000 + LIGHTS.fuseMs);
    expect(again.statesFor(again.seeker()!)).toHaveLength(2);
  });
});

describe("what the cat is sent in the dark", () => {
  /** The living room (8 by 6 m) is dark, the cat in its middle, a mouse `d` metres away in a straight line. */
  function dark(d: number) {
    const s = seeking();
    s.put(s.mouse, before("living"));
    s.e.message(s.mouse.id, { t: "pull", id: "cord-living" }, s.start + 1000);
    s.put(s.cat, [1.2, 0, 3]);
    s.put(s.mouse, [1.2 + d, 0, 3]);
    let now = s.start + 1000;
    /** The next moment, and whom the cat's snapshot has. */
    const seen = () => {
      s.e.advance((now += 100));
      return s.e.statesFor(s.cat).map((x) => x.id);
    };
    return { ...s, seen, tick: () => s.e.advance((now += 100)) };
  }

  it("has no mouse beyond the lantern, disguised or not, while the others are sent it", () => {
    const { e, mouse, friend, seen } = dark(LIGHTS.lantern + 1.5);
    expect(seen()).toEqual([friend.id]);
    mouse.mask = { slot: MAP.placements[0]!.slot, seed: 1, tail: 0, turn: 0, since: 0 } as never;
    expect(seen()).toEqual([friend.id]);
    expect(e.statesFor(friend).map((x) => x.id)).toContain(mouse.id);
    // The caught see everything, and a rejoining cat no more than before.
    friend.role = "ghost";
    expect(e.statesFor(friend).map((x) => x.id)).toContain(mouse.id);
    join(e, "c9", "Cat", 1, T0 + ROUND.hidingMs + 2000, { token: e.seeker()!.token });
    const hello = sent(e, "c9").find((m) => m.t === "welcome") as { states: { id: string }[] };
    expect(hello.states.map((x) => x.id)).not.toContain(mouse.id);
  });

  it("has a mouse near by, and keeps it a little past the edge", () => {
    const { mouse, put, seen } = dark(5);
    const to = (d: number) => (put(mouse, [1.2 + d, 0, 3]), seen().includes(mouse.id));
    expect(seen()).not.toContain(mouse.id);
    expect(to(LIGHTS.lantern + LIGHTS.lanternEdge / 2)).toBe(false);
    expect(to(2)).toBe(true);
    expect(to(LIGHTS.lantern + LIGHTS.lanternEdge / 2)).toBe(true);
    expect(to(LIGHTS.lantern + LIGHTS.lanternEdge + 0.1)).toBe(false);
    expect(to(LIGHTS.lantern + LIGHTS.lanternEdge / 2)).toBe(false);
  });

  it("goes by the room of the mouse, and is all of it again with the light", () => {
    const { e, cat, mouse, put, seen, start } = dark(5);
    // From the lit kitchen into the dark living room, and from the dark into the light.
    put(cat, [9, 0, 3]);
    put(mouse, [4, 0, 3]);
    expect(seen()).not.toContain(mouse.id);
    put(cat, [4, 0, 3]);
    put(mouse, [9, 0, 3]);
    expect(seen()).toContain(mouse.id);
    put(cat, [6, 0, 3]);
    put(mouse, [0.5, 0, 3]);
    expect(seen()).not.toContain(mouse.id);
    e.advance(start + 1000 + LIGHTS.darkMs);
    expect(e.statesFor(cat).map((x) => x.id)).toContain(mouse.id);
  });

  it("tells it nothing of cheese carried or dropped there, until it comes near", () => {
    const { e, cat, mouse, put, tick } = dark(5);
    const piece = e.state.cheese[0]!;
    const knows = (p: typeof cat) => e.cheeseFor(p).pieces.some((x) => x.id === piece.id);
    const told = () => sent(e, "c1").filter((m) => m.t === "cheese").at(-1) as { cheese: { pieces: { id: string }[] } } | undefined;
    Object.assign(piece, { state: "carried", carrier: mouse.id });
    tick();
    expect([knows(cat), knows(mouse)]).toEqual([false, true]);
    drain(e);
    e.drop(mouse, T0 + ROUND.hidingMs + 1100);
    expect(sent(e, "c2").some((m) => m.t === "cheese" && m.event?.kind === "dropped")).toBe(true);
    expect(told()).toBeUndefined();
    drain(e);
    tick();
    expect(told()).toBeUndefined();
    put(cat, [piece.pos[0] - 1, 0, piece.pos[2]]);
    tick();
    expect(told()!.cheese.pieces.map((x) => x.id)).toContain(piece.id);
  });
});

describe("cheese in the dark", () => {
  it("a delivery names the courier to the cat only if it sees it", () => {
    for (const near of [false, true]) {
      const { e, cat, mouse, start, put } = seeking();
      const hole = MAP.mouseHoles[0]!.pos;
      put(mouse, atBox);
      e.message(mouse.id, { t: "pull", id: BOX.id }, start + 1000);
      put(cat, near ? [hole[0] + 1.5, hole[1], hole[2]] : before("kitchen"));
      put(mouse, hole);
      Object.assign(e.state.cheese[0]!, { state: "carried", carrier: mouse.id });
      e.advance(start + 1100);
      drain(e);
      (e as unknown as { deliverAt(p: typeof mouse, now: number): void }).deliverAt(mouse, start + 1200);
      const told = (conn: string) => sent(e, conn).flatMap((m) => (m.t === "cheese" && m.event ? [m] : []));
      expect(told("c1")).toMatchObject([{ cheese: { delivered: 1 } }]);
      expect(told("c1")[0]!.event).toEqual({ kind: "delivered", ...(near ? { by: mouse.id } : {}) });
      expect(told("c3")[0]!.event).toEqual({ kind: "delivered", by: mouse.id });
    }
  });

  it("a pickup from its spot there is not told to the cat, nor is an old place in the dark", () => {
    const { e, cat, mouse, friend, put, start } = seeking();
    const piece = e.state.cheese[0]!;
    put(cat, [1.2, 0, 3]);
    piece.pos = [5.2, 0, 3];
    put(mouse, [5.2, 0, 3]);
    e.advance(start + 100);
    const seenBy = (p: typeof cat) => e.cheeseFor(p).pieces.find((x) => x.id === piece.id);
    expect(seenBy(cat)).toBeDefined();
    e.state.lamps!.dark.push({ room: "living", since: start + 100, until: start + 20_100 });
    e.advance(start + 200);
    expect([seenBy(cat), !!seenBy(friend)]).toEqual([undefined, true]);
    drain(e);
    e.message(mouse.id, { t: "take", piece: piece.id }, start + 300);
    e.advance(start + 1400);
    expect(piece.state).toBe("carried");
    expect(sent(e, "c1").filter((m) => m.t === "cheese")).toEqual([]);
    expect(sent(e, "c3").some((m) => m.t === "cheese" && m.event?.kind === "taken")).toBe(true);
    // The carrier comes into the lantern's light: with the place where it is, not the one where the cheese lay.
    put(mouse, [4, 0, 3]);
    e.advance(start + 1500);
    expect(seenBy(cat)).toMatchObject({ by: mouse.id, pos: [4, 0, 3] });
  });
});

describe("the light of a round", () => {
  it("asks a page of the version before evening rounds to reload, also one that comes back with its seat", () => {
    const { e, mouse, start } = seeking();
    e.disconnect("c2", start + 100);
    drain(e);
    const back = (v: number) => e.join("again", { t: "join", v, name: mouse.name, color: mouse.color, token: mouse.token }, start + 200).ok;
    expect(back(8)).toBe(false);
    expect(e.out).toContainEqual({ close: "again", code: CLOSE.reload, reason: "reload" });
    expect(back(PROTOCOL_VERSION)).toBe(true);
  });

  it("is said early with the map of the round, and the lamps are only there in the evening", () => {
    const { e, mouse, start, lights } = seeking("day");
    expect(e.view()).toMatchObject({ light: "day", nextLight: "day" });
    e.message(mouse.id, { t: "pull", id: "cord-living" }, start + 1000);
    expect(lights()).toEqual([]);
    let n = 0;
    const turns = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `t${++n}`, light: (round) => (round % 2 ? "day" : "evening") });
    join(turns, "c1", "Cat", 1, T0, { ticket: "ticket" });
    join(turns, "c2", "A", 2);
    expect(turns.view()).toMatchObject({ light: "day", nextLight: "day" });
    turns.start(T0);
    expect(turns.view()).toMatchObject({ light: "day", nextLight: "day" });
    turns.endRound("hiders", T0 + 1000);
    expect(turns.view()).toMatchObject({ light: "day", nextLight: "evening" });
    turns.start(T0 + 2000);
    expect(turns.view()).toMatchObject({ light: "evening", nextLight: "evening" });
  });

  it("is always day on a map without cords", () => {
    expect(seeking("evening", { ...FLAT, cheeseSpots: MAP.cheeseSpots } as MapDef).e.view().light).toBe("day");
  });

  it("is the evening in every second round of the live game", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `t${++n}` });
    join(e, "c1", "Cat", 1, T0, { ticket: "ticket" });
    join(e, "c2", "A", 2);
    const lights: string[] = [];
    for (let i = 0; i < 4; i++) {
      e.start(T0 + i * 2000);
      lights.push(e.view().light!);
      e.endRound("hiders", T0 + i * 2000 + 1000);
    }
    expect(lights).toEqual(["day", "evening", "day", "evening"]);
  });
});
