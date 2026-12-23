// The cage and the net gun in one round (OpenSpec cage-rescue and net-gun).
import { describe, expect, it } from "vitest";
import { cageExits } from "../../src/shared/cage";
import { CAGE, NET, NET_GUN, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const START = T0 + ROUND.hidingMs;

/** A cat with a net gun and three mice: the first sits in the cage, the second stands at it, the third is out of the way. */
function scene() {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", cage: true, netGun: true, economy: true, finale: false });
  const [cat, inside, friend, other] = [0, 1, 2, 3].map((i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player, Player];
  expect(e.start(T0)).toBe(true);
  e.advance(START);
  const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], air: false });
  cat.items = [{ item: "netgun", paid: 6 }];
  put(other, [500, 0, 500]);
  put(friend, cageExits(e.map)[0]!.pos);
  const swing = (p: Player, at: number) => {
    put(cat, [p.pos[0] - 0.6, p.pos[1], p.pos[2]]);
    cat.nextSwingAt = 0;
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, at);
    e.advance(at + NET.windUpMs);
  };
  put(inside, [400, 0, 400]);
  swing(inside, START + 1000);
  expect(inside.role).toBe("caged");
  /** Straight down at the feet of `p`, who is under the net within a tenth of a second. */
  const shoot = (p: Player, at: number) => {
    put(cat, [p.pos[0], p.pos[1], p.pos[2]]);
    e.message(cat.id, { t: "use", item: "netgun", yaw: 0, pitch: -1.5 }, at);
  };
  const run = (from: number, to: number, step = 10) => {
    for (let t = from; t <= to; t += step) e.advance(t);
  };
  return { e, cat, inside, friend, other, put, swing, shoot, run };
}

describe("the cage and the net gun", () => {
  it("a net flies past a mouse just freed, and gets it when its two seconds are over", () => {
    const { e, inside, friend, other, put, shoot, run } = scene();
    e.message(friend.id, { t: "open" }, START + 2000);
    const free = START + 2000 + CAGE.openMs;
    run(START + 2000, free);
    expect([inside.role, inside.safeUntil]).toEqual(["hider", free + CAGE.safeMs]);
    put(friend, other.pos);
    shoot(inside, free + 100);
    run(free + 100, free + 1000);
    expect(inside.netUntil ?? null).toBeNull();
    // On its way when they end: what counts is when it touches.
    shoot(inside, free + CAGE.safeMs - 20);
    run(free + CAGE.safeMs - 20, free + CAGE.safeMs + 500);
    expect(inside.netUntil).toBeGreaterThanOrEqual(free + CAGE.safeMs + NET_GUN.holdMs);
  });

  it("a net over the mouse at the door just before it is open keeps the cage shut, whatever the ticks", () => {
    for (const step of [10, 50, 400]) {
      const { e, inside, friend, shoot, run } = scene();
      e.message(friend.id, { t: "open" }, START + 2000);
      const open = START + 2000 + CAGE.openMs;
      run(START + 2000, open - 200, 50);
      shoot(friend, open - 100);
      run(open - 100 + step, open + 500, step);
      expect(friend.netUntil, `${step}`).toBeGreaterThan(open);
      expect([inside.role, friend.opening], `${step}`).toEqual(["caged", null]);
    }
  });

  it("a net that comes just after the cage is open holds the friend, not the mice that came out", () => {
    const { e, inside, friend, shoot, run } = scene();
    e.message(friend.id, { t: "open" }, START + 2000);
    const open = START + 2000 + CAGE.openMs;
    run(START + 2000, open);
    shoot(friend, open + 10);
    run(open + 10, open + 500);
    expect([inside.role, inside.netUntil ?? null, (friend.netUntil ?? 0) > open]).toEqual(["hider", null, true]);
  });

  it("a mouse caught under a net is free of it in the cage; the second time it is a ghost, and with nobody free the round ends", () => {
    const { e, inside, friend, other, put, shoot, swing, run } = scene();
    e.message(friend.id, { t: "open" }, START + 2000);
    const free = START + 2000 + CAGE.openMs;
    run(START + 2000, free + CAGE.safeMs + 100, 50);
    put(friend, [300, 0, 300]);
    shoot(inside, free + 3000);
    run(free + 3000, free + 3300);
    expect(inside.netUntil).toBeGreaterThan(free + 3300);
    swing(inside, free + 3400);
    expect(inside.role).toBe("ghost");
    shoot(friend, free + 5000);
    run(free + 5000, free + 5300);
    swing(friend, free + 5400);
    expect([friend.role, friend.netUntil, e.state.phase]).toEqual(["caged", null, "seeking"]);
    swing(other, free + 7000);
    expect(e.state.phase).toBe("results");
    expect(e.state.results!.outcome).toBe("seeker");
  });

  it("a mouse in the cage that loses its connection is still there when it comes back, and can be freed", () => {
    const { e, inside, friend } = scene();
    const token = inside.token;
    e.disconnect("c1", START + 2000);
    e.advance(START + 4000);
    join(e, "c9", "P1", 1, START + 4500, { token });
    expect([inside.role, inside.conn]).toEqual(["caged", "c9"]);
    e.message(friend.id, { t: "open" }, START + 5000);
    e.advance(START + 5000 + CAGE.openMs);
    expect(inside.role).toBe("hider");
  });
});
