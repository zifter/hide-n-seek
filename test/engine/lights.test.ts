// Switching the light off and on in an evening round (OpenSpec lights-out).
import { describe, expect, it } from "vitest";
import { LIGHTS, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import type { Light, LightsEvent, LightsView } from "../../src/shared/lights";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import type { MapDef } from "../../src/shared/maps/types";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const cord = (room: string) => MAP.cords.find((c) => c.room === room)!;
const before = (room: string, d = 0.35): Vec3 => {
  const c = cord(room);
  return [c.pos[0] + Math.sin(c.yaw) * d, c.pos[1], c.pos[2] + Math.cos(c.yaw) * d];
};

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
    for (const c of ["c1", "c2", "c3"]) expect(lights(c)).toEqual([{ t: "lights", lights: { dark: [{ room: "living", since: start + 1000, until }], resting: [], fuse: null }, event: { kind: "off", id: "cord-living", at: start + 1000 } }]);
    drain(e);
    e.advance(until - 1);
    expect(lights()).toEqual([]);
    // Seen late, it still came back in time.
    e.advance(until + 40);
    expect(lights()).toEqual([{ t: "lights", lights: { dark: [], resting: [{ id: "cord-living", until: until + LIGHTS.restMs }], fuse: null }, event: { kind: "back", id: "cord-living", at: until } }]);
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
    expect(lights("c5")).toEqual([{ t: "lights", lights: { dark: [], resting: [], fuse: null } }]);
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

describe("the light of a round", () => {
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

  it("is always day on a map without cords, and by default in the live game for now", () => {
    expect(seeking("evening", { ...FLAT, cheeseSpots: MAP.cheeseSpots } as MapDef).e.view().light).toBe("day");
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `t${++n}` });
    join(e, "c1", "Cat", 1, T0, { ticket: "ticket" });
    e.state.round = 1;
    e.advance(T0);
    join(e, "c2", "A", 2);
    expect(e.view().nextLight).toBe("day");
  });
});
