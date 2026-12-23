// The cage on every map (OpenSpec cage-rescue): it stands free, nobody starts beside it, and a mouse can come and go two ways.
import { describe, expect, it } from "vitest";
import { BODY, CAGE, ROOM } from "../../src/shared/constants";
import { atCage, cageExits, mapWithCage, toCage } from "../../src/shared/cage";
import type { Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import { houseById } from "../../src/shared/maps/house";
import { houseId, HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { linksFor, walkLink } from "../../src/shared/nav";
import { bodyBlocked } from "../../src/shared/physics";

const PLAYERS = { S: 5, M: 8, L: 10 } as const;
const MAPS = [{ map: FLAT, mice: ROOM.maxPlayers - 1 }, ...HOUSE_VARIANTS.map((v) => ({ map: houseById(houseId(v))!, mice: PLAYERS[v.size] - 1 }))];

describe.each(MAPS.map((x) => [x.map.id, x] as const))("the cage on %s", (_, { map, mice }) => {
  const m = mapWithCage(map, true);
  const site = m.cage!;
  const box = m.boxes.at(-1)!;
  const way = new Map(m.waypoints.map((w) => [w.id, w.pos]));
  const from = (p: Vec3) => (Math.abs(p[1] - site.pos[1]) < 1 ? toCage(site, p) : Infinity);

  it("stands in no furniture and on the floor, with room in front of its door", () => {
    const inside = map.boxes.filter((b) => b.min.every((v, i) => v < box.max[i]! - 1e-6 && b.max[i]! > box.min[i]! + 1e-6));
    expect(inside).toEqual([]);
    const [fx, fz] = [Math.sin(site.yaw), Math.cos(site.yaw)];
    for (let d = CAGE.size / 2 + BODY.mouse.radius + 0.01; d <= CAGE.size / 2 + 0.6; d += 0.05) expect(bodyBlocked(m.boxes, [site.pos[0] + fx * d, site.pos[1], site.pos[2] + fz * d], BODY.mouse)).toBe(false);
    expect(bodyBlocked(m.boxes, [site.pos[0], site.pos[1], site.pos[2]], BODY.mouse)).toBe(true);
  });

  it("leaves every way of bots and mice open", () => {
    for (const l of m.links) {
      const [a, b] = [way.get(l.a)!, way.get(l.b)!];
      if (Math.min(from(a), from(b)) > 4) continue;
      for (const tag of l.bodies) expect(walkLink(m, tag, a, b, !!l.jump).ok, `${l.a} ${l.b} ${tag}`).toBe(true);
    }
  });

  it("is far from every start of a mouse and from the holes, and enough starts are left", () => {
    expect(m.mouseSpawns.length).toBeGreaterThanOrEqual(mice);
    for (const s of m.mouseSpawns) expect(from(s.pos) + CAGE.size / 2).toBeGreaterThan(2);
    for (const h of m.mouseHoles) expect(from(h.pos)).toBeGreaterThan(2.5);
    for (const s of m.hidingSpots) expect(from(s.pos)).toBeGreaterThan(0.45);
    expect(from(m.catSpawn.pos)).toBeGreaterThan(1.5);
  });

  it("freed mice stand where they can open it from and go away, at more than one side", () => {
    const exits = cageExits(m);
    expect(exits.length).toBeGreaterThanOrEqual(5);
    const sides = new Set(exits.map(({ pos: [x, , z] }) => (Math.abs(x - site.pos[0]) > Math.abs(z - site.pos[2]) ? (x > site.pos[0] ? "e" : "w") : z > site.pos[2] ? "n" : "s")));
    expect(sides.size).toBeGreaterThanOrEqual(2);
    for (const { pos } of exits) {
      expect(atCage(m, pos)).toBe(true);
      expect(m.waypoints.some((w) => from(w.pos) < 9 && walkLink(m, "mouse", pos, w.pos, false).ok)).toBe(true);
    }
  });

  it("no single place closes the way to it: there are two ways to come and go", () => {
    const adj = linksFor(m, "mouse");
    const far = (id: string) => Math.hypot(...way.get(id)!.map((v, i) => v - site.pos[i]!));
    const door = cageExits(m)[0]!.pos;
    const near = m.waypoints.filter((w) => from(w.pos) < 9 && walkLink(m, "mouse", door, w.pos, false).ok).sort((a, b) => far(a.id) - far(b.id))[0]!.id;
    for (const shut of m.waypoints) {
      if (shut.id === near || far(shut.id) > 6) continue;
      const seen = new Set([near, shut.id]);
      const queue = [near];
      let out = false;
      for (let id = queue.pop(); id; id = queue.pop()) {
        out ||= far(id) > 6;
        for (const { to } of adj.get(id) ?? []) if (!seen.has(to)) seen.add(to), queue.push(to);
      }
      expect(out, `without ${shut.id}`).toBe(true);
    }
  });

  it("its bars stop a body but not a look, and the map without it is the one it was", () => {
    const [x, y, z] = site.pos;
    expect(lineOfSight([x - 0.7, y + 0.5, z], [x + 0.7, y + 0.5, z], [box])).toBe(true);
    expect(mapWithCage(map, true)).toBe(m);
    expect(mapWithCage(m, true)).toBe(m);
    expect(mapWithCage(m, false)).toBe(map);
    expect(mapWithCage(map, false)).toBe(map);
  });
});
