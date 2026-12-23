// The light cords and the fuse box on the maps (OpenSpec lights-out).
import { describe, expect, it } from "vitest";
import { BODY, LIGHTS } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { cordAt, isDark, reaches, roomAt } from "../../src/shared/lights";
import { lightOf } from "../../src/shared/lights-switch";
import { houseNamed, houseRoomAt, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { LightSwitch, MapDef } from "../../src/shared/maps/types";
import { clearWalk, linksFor } from "../../src/shared/nav";
import { bodyBlocked } from "../../src/shared/physics";

/** The flights between two rooms, four waypoints each, with the room below and the one above. */
const FLIGHTS = [["P-stair", "boiler", "pantry"], ["V-stair", "vault", "stairs"], ["A-up-e", "landing", "attic"], ["A-up-w", "library", "attic"]] as const;
const maps = [...HOUSE_VARIANTS.map((v) => houseNamed(`house:${v.id}`)), wholeHouse()];
const from = (s: LightSwitch, d: number): Vec3 => [s.pos[0] + Math.sin(s.yaw) * d, s.pos[1], s.pos[2] + Math.cos(s.yaw) * d];

describe("the cords and the fuse box", () => {
  it.each(maps.map((m) => [m.id, m] as const))("%s: one cord in every room and one box, where a mouse and a cat get at them", (_id, map: MapDef) => {
    expect(map.cords.map((c) => c.room).sort()).toEqual(map.rooms.map((r) => r.id).sort());
    expect(map.fuseBox).not.toBeNull();
    const all = [...map.cords, map.fuseBox!];
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      expect(roomAt(map, from(s, 0.3)), s.id).toBe(s.room);
      // On a wall, as high as the cat, and free in front.
      const wall = map.boxes.filter((b) => b.kind === "wall" && b.slot === `walls-${s.room}`);
      for (const h of [0.05, 0.5, 1, 1.5]) {
        const [x, , z] = from(s, -0.01);
        expect(wall.some((b) => [x, s.pos[1] + h, z].every((v, i) => v >= b.min[i]! - 1e-6 && v <= b.max[i]! + 1e-6)), `${s.id} at ${h}`).toBe(true);
      }
      const near = map.waypoints.find((w) => w.id === s.near)!;
      expect(near, s.near).toBeDefined();
      for (const tag of ["mouse", "cat"] as const) {
        const at = from(s, BODY[tag].radius + 0.15);
        expect(bodyBlocked(map.boxes, at, BODY[tag]), `${tag} at ${s.id}`).toBe(false);
        expect(reaches(map.boxes, at, s), `${tag} at ${s.id}`).toBe(true);
        expect(linksFor(map, tag).get(near.id)!.length, near.id).toBeGreaterThan(0);
        expect(clearWalk(map, tag, near.pos, at), `${tag} from ${near.id} to ${s.id}`).toBe(true);
      }
      // One key for all of them: nothing else to take or pull is in reach with it.
      for (const o of [...map.cheeseSpots, ...all.filter((x) => x !== s)].filter((o) => roomAt(map, o.pos) === s.room)) expect(Math.hypot(o.pos[0] - s.pos[0], (o.pos[1] - s.pos[1]) * 2, o.pos[2] - s.pos[2]), `${s.id} and ${o.id}`).toBeGreaterThan(1.2);
    }
  });

  it("are not reached through a wall or from another floor", () => {
    const map = wholeHouse();
    const living = map.cords.find((c) => c.id === "cord-living")!;
    // Right behind it, in the hall.
    expect(cordAt(map, from(living, -0.3))).toBeNull();
    expect(cordAt(map, [living.pos[0], living.pos[1] + 2.88, living.pos[2] - 0.3])?.id).not.toBe("cord-living");
    expect(cordAt(map, from(living, 0.3))).toBe(living);
    expect(cordAt(map, from(living, LIGHTS.range + 0.05))).toBeNull();
  });
});

describe("the room a body is in", () => {
  it("is known at every waypoint, and on stairs and in doorways too", () => {
    const map = wholeHouse();
    for (const w of map.waypoints) {
      const known = FLIGHTS.some(([way]) => w.id.startsWith(way)) ? null : houseRoomAt(w.pos);
      if (known) expect(roomAt(map, w.pos), w.id).toBe(known);
      else expect(roomAt(map, w.pos), w.id).not.toBeNull();
    }
    // Where the boxes of the boiler room and the vault overlap.
    expect(roomAt(map, [12, -2.88, 8])).toBe("vault");
    expect(isDark({ dark: [{ room: "vault", since: 0, until: 1 }] }, map, [12, -2.88, 8])).toBe(true);
    expect(isDark({ dark: [{ room: "vault", since: 0, until: 1 }] }, map, [12, -2.88, 6])).toBe(false);
    expect(isDark({ dark: [] }, map, [12, -2.88, 8])).toBe(false);
  });
});

describe("a flight of stairs", () => {
  it("belongs to the nearer storey, and a high shelf to the room it stands in", () => {
    for (const [way, low, high] of FLIGHTS) {
      const steps = [1, 2, 3, 4].map((n) => wholeHouse().waypoints.find((w) => w.id === `${way}${n}`)!);
      expect(steps.map((w) => roomAt(wholeHouse(), w.pos)), way).toEqual([low, low, high, high]);
    }
    for (const map of maps) for (const s of map.hidingSpots) expect(roomAt(map, s.pos), `${map.id} ${s.id}`).toBe(s.room);
  });
});

describe("which rounds are in the evening", () => {
  it("none while the switch is off, else every second one after a first by day", () => {
    const four = (on: boolean, dev?: string) => [1, 2, 3, 4].map((n) => lightOf(n, on, dev));
    expect(four(false, "")).toEqual(["day", "day", "day", "day"]);
    expect(four(true, "")).toEqual(["day", "evening", "day", "evening"]);
    expect(four(false, "turns")).toEqual(["day", "evening", "day", "evening"]);
    expect(four(true, "day")).toEqual(["day", "day", "day", "day"]);
    expect(four(false, "evening")).toEqual(["evening", "evening", "evening", "evening"]);
  });
});
