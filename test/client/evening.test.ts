import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { lightGrid, type LightGrid } from "../../src/client/scene/area-light";
import { createEveningView, lanternAt } from "../../src/client/scene/evening";
import { LAMPS, placeLamp } from "../../src/shared/lamps";
import { ALL_LIT, createRoomLamps, type Darkness, FADE_S, roomIndex } from "../../src/client/scene/room-lamps";
import { SharedMaterials } from "../../src/client/scene/shared-materials";
import { createSwitches, pullPose } from "../../src/client/scene/switches";
import { LIGHTS } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { roomAt } from "../../src/shared/lights";
import { houseById, wholeHouse } from "../../src/shared/maps/house";
import type { RoomId } from "../../src/shared/maps/types";

const map = houseById("house-big-cellar")!;
const grid = lightGrid({ ...map, evening: true });
const cell = (g: LightGrid, p: Vec3) => {
  const [x, y, z] = p.map((v, i) => Math.floor((v - g.min[i]!) / g.cell)) as Vec3;
  return x + g.size[0] * (y + g.size[1] * z);
};
const number = (id: RoomId) => map.rooms.findIndex((r) => r.id === id);
/** How much of the lamp of `from` comes to a place, 0 to 1. */
const spill = (from: RoomId, p: Vec3) => {
  const { cells, rooms, shares } = grid.spill!;
  const at = cell(grid, p);
  const i = cells.findIndex((c, k) => c === at && rooms[k] === number(from));
  return i < 0 ? 0 : shares[i]! / 255;
};

describe("evening light", () => {
  it("is only in the evening", () => {
    const day = lightGrid(map);
    expect(day.rooms).toBeNull();
    expect(day.spill).toBeNull();
  });

  it("knows the room of every place", () => {
    for (const r of map.rooms) {
      const p: Vec3 = [(r.min[0] + r.max[0]) / 2, r.min[1] + 0.4, (r.min[2] + r.max[2]) / 2];
      expect(map.rooms[grid.rooms![cell(grid, p)]!]!.id).toBe(map.rooms[roomIndex(map.rooms, p)]!.id);
    }
  });

  it("comes through a door from the next room, and not through its wall", () => {
    const door = map.cords.find((c) => c.room === "living")!.pos;
    // Beside the cord is the door to the hall; the far corner of the living room is behind the wall.
    const near = Math.max(...[-1.2, -0.8, 0.8, 1.2].map((dx) => spill("hall", [door[0] + dx, 1, door[2] - 0.3])));
    expect(near).toBeGreaterThan(0.1);
    expect(spill("hall", [1, 1, 5.6])).toBeLessThan(near / 2);
    // Never through a floor.
    expect(spill("boiler", [12.7, 0.3, 2.5])).toBe(0);
  });
});

describe("lamps", () => {
  it("hang inside their rooms, over everybody's heads", () => {
    const { rooms } = wholeHouse();
    for (const r of rooms) {
      expect(LAMPS[r.id].length, r.id).toBeGreaterThan(0);
      for (const l of LAMPS[r.id]) {
        const at = placeLamp(r, l);
        at.forEach((v, i) => expect(v >= r.min[i]! && v <= r.max[i]! + 1e-6, `${r.id} ${at}`).toBe(true));
        expect(at[1] - r.min[1]).toBeGreaterThan(1.9);
      }
    }
  });
});

describe("rooms going dark", () => {
  const setup = () => {
    const sent: { colors: readonly (readonly number[])[]; lantern: readonly number[] }[] = [];
    const lamps = createRoomLamps(new Scene(new NullEngine()), map, (colors, lantern) => void sent.push({ colors, lantern }));
    const run = (dark: Darkness, s: number) => {
      for (let t = 0; t < s; t += 0.05) lamps.update(dark, 0.05);
    };
    return { sent, lamps, run };
  };
  const inRoom = (id: RoomId): Vec3 => {
    const r = map.rooms[number(id)]!;
    return [(r.min[0] + r.max[0]) / 2, r.min[1] + 0.7, (r.min[2] + r.max[2]) / 2];
  };
  const dark = (rooms: RoomId[], at: Vec3): Darkness => ({ rooms: new Set(rooms), viewer: null, lantern: { pos: at, reach: 5 } });

  it("costs nothing while all lamps are on", () => {
    const { sent, run } = setup();
    run(ALL_LIT, 0.1);
    const before = sent.length;
    run(dark([], inRoom("living")), 1);
    expect(sent.length).toBe(before);
  });

  it("goes out softly, one room and no other", () => {
    const { sent, run } = setup();
    run(ALL_LIT, 0.1);
    const full = sent.at(-1)!.colors;
    run(dark(["kitchen"], inRoom("kitchen")), FADE_S / 2);
    const half = sent.at(-1)!.colors[number("kitchen")]![0]!;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(full[number("kitchen")]![0]!);
    run(dark(["kitchen"], inRoom("kitchen")), FADE_S);
    expect(sent.at(-1)!.colors[number("kitchen")]).toEqual([0, 0, 0]);
    expect(sent.at(-1)!.colors[number("hall")]).toEqual(full[number("hall")]);
  });

  it("lights the lantern in and near a dark room only", () => {
    const { lamps, run } = setup();
    run(dark(["vault"], inRoom("kitchen")), 1);
    expect(lamps.lantern).toBe(0);
    run(dark(["vault"], inRoom("vault")), 1);
    expect(lamps.lantern).toBe(1);
    run(dark([], inRoom("vault")), 1);
    expect(lamps.lantern).toBe(0);
  });

  it("takes the lantern from room to room without a jump", () => {
    const { sent, run } = setup();
    run(dark(["hall", "living"], inRoom("hall")), 1);
    const from = sent.length;
    run(dark(["hall", "living"], inRoom("living")), 1);
    const steps = sent.slice(from).map((s) => s.lantern);
    expect(steps.length).toBeGreaterThan(3);
    steps.forEach((s) => expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(1));
    steps.forEach((s, i) => i && expect(Math.abs(s[number("living")]! - steps[i - 1]![number("living")]!)).toBeLessThan(0.3));
    expect(steps.at(-1)![number("living")]).toBe(1);
  });
});

describe("the cat's lantern", () => {
  it("never hangs in or behind a wall", () => {
    const wall = { min: [2, 0, 0], max: [2.2, 3, 5] } as const;
    const boxes = [{ min: [...wall.min] as Vec3, max: [...wall.max] as Vec3 }];
    expect(lanternAt({ pos: [0, 0, 2], yaw: Math.PI / 2 }, boxes)[0]).toBeCloseTo(0.45);
    const close = lanternAt({ pos: [1.7, 0, 2], yaw: Math.PI / 2 }, boxes);
    expect(close[0]).toBeGreaterThanOrEqual(1.7);
    expect(close[0]).toBeLessThan(2);
  });
});

describe("cords and fuse box", () => {
  it("goes down and comes back up", () => {
    expect([pullPose(0), pullPose(1)]).toEqual([0, 0]);
    expect(pullPose(0.09)).toBeCloseTo(1);
  });

  it("hangs them up in an evening round, in the rooms that are seen, and moves the one that was pulled", () => {
    const scene = new Scene(new NullEngine());
    const motion = { time: 0, on: true, light: false };
    const switches = createSwitches(scene, { assets: {} }, new SharedMaterials(scene, undefined), motion);
    let shown = ALL_LIT;
    const view = createEveningView((d) => void (shown = d), switches);
    const slots = () => scene.transformNodes.filter((n) => n.name.startsWith("switch-"));
    view.round(map, "day");
    expect(slots()).toHaveLength(0);
    view.round(map, "evening");
    expect(slots()).toHaveLength(map.cords.length + (map.fuseBox ? 1 : 0));
    switches.look(new Set<RoomId>(["kitchen"]), 0);
    expect(slots().filter((s) => s.isEnabled()).map((s) => s.name)).toEqual(["switch-cord-kitchen"]);

    const pull = (id: string) => slots().find((s) => s.name === `switch-${id}`)!.getChildMeshes().find((m) => m.name === "pull")!;
    const lights = { dark: [{ room: "kitchen" as const, since: 0, until: 20_000 }], resting: [], fuse: null };
    view.set(lights, { kind: "back", id: "cord-hall", at: 0 }, 0);
    view.set(lights, { kind: "off", id: "cord-kitchen", at: 0 }, 0);
    switches.look(null, 0.09);
    expect(pull("cord-kitchen").position.y).toBeCloseTo(-0.06);
    expect(pull("cord-hall").position.y).toBeCloseTo(0);
    motion.on = false;
    switches.look(null, 0.01);
    expect(pull("cord-kitchen").position.y).toBeCloseTo(0);

    const cat = { id: "cat", pos: map.catSpawn.pos, yaw: 0 };
    view.frame({ serverNow: 0, role: "seeker", eye: [0, 1, 0], cat });
    expect([...shown.rooms]).toEqual(["kitchen"]);
    expect(shown.viewer).toMatchObject({ role: "cat", sight: LIGHTS.lantern });
    // It shines at least as far as the server lets the cat see.
    expect(shown.lantern!.reach).toBeGreaterThan(LIGHTS.lantern);
    view.frame({ serverNow: 0, role: "ghost", eye: [0, 1, 0], cat: null });
    expect(shown).toMatchObject({ viewer: null, lantern: null });
    view.round(null, "day");
    expect(slots()).toHaveLength(0);
    expect(shown).toBe(ALL_LIT);
    view.dispose();
  });
});

it("agrees with the server about the room of every cord", () => {
  for (const c of map.cords) {
    const p: Vec3 = [c.pos[0] + Math.sin(c.yaw) * 0.4, c.pos[1] + 0.7, c.pos[2] + Math.cos(c.yaw) * 0.4];
    expect(map.rooms[roomIndex(map.rooms, p)]!.id).toBe(roomAt(map, [p[0], c.pos[1], p[2]]));
  }
});
