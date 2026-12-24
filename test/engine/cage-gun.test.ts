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

  /**
   * The net touches the friend 30 ms before the cage is open, but by then it is not known yet where the third mouse is, which
   * could have been in its way before. `then`: where that mouse says it is 30 ms after.
   */
  const inDoubt = (then: Vec3 | null, step: number, after?: (s: ReturnType<typeof scene>, open: number) => void) => {
    const s = scene();
    const { e, cat, friend, other, put, run } = s;
    const open = START + 2000 + CAGE.openMs;
    const move = (pos: Vec3, at: number) => e.message(other.id, { t: "move", pos, yaw: 0, air: false }, at);
    e.message(friend.id, { t: "open" }, START + 2000);
    run(START + 2000, open - 200, 50);
    put(other, [1.4, 0, 1.6]);
    move([1.45, 0, 1.6], open - 70);
    put(cat, friend.pos);
    e.message(cat.id, { t: "use", item: "netgun", yaw: Math.PI / 2, pitch: -1.4 }, open - 50);
    const net = e.state.items!.nets![0]!;
    e.out.length = 0;
    e.advance(open);
    after?.(s, open);
    if (then) move(then, open + 30);
    run(open + 30 + step, open + 600, step);
    const news = e.out.flatMap((o) => ("msg" in o ? [o.msg] : [])).flatMap((m) => (m.t === "cage" && m.event ? [m.event.kind] : m.t === "items" && m.event ? [m.event.kind] : []));
    return { ...s, open, net, news };
  };

  it.each([10, 50, 400])("a net over the mouse at the door counts also when only later it is known that it was the first, ticks of %i ms", (step) => {
    for (const then of [[1.5, 0, 1.6] as Vec3, null]) {
      const { inside, friend, open, news } = inDoubt(then, step);
      expect([inside.role, friend.opening, friend.rescues ?? 0]).toEqual(["caged", null, 0]);
      expect(friend.netUntil! - NET_GUN.holdMs).toBeLessThan(open);
      expect(news).not.toContain("opened");
      expect(news).toContain("netted");
    }
  });

  it("while that is open, letting go or walking off changes nothing: with no net over it the cage was open in time", () => {
    for (const leave of ["letGo", "move", "gone"] as const) {
      const { e, inside, friend, open, news } = inDoubt([1.5, 0, 1.6], 10, ({ e, friend }, open) => {
        expect(friend.opening).toMatchObject({ held: true });
        // It was under another net already, so this one flies past it.
        e.state.items!.nets![0]!.met = [];
        e.state.items!.nets![0]!.clear[friend.id] = open - 60;
        friend.netUntil = open + 5;
        if (leave === "letGo") e.message(friend.id, { t: "letGo" }, open + 10);
        else if (leave === "move") e.message(friend.id, { t: "move", pos: [friend.pos[0], 0, friend.pos[2] + 0.05], yaw: 0, air: false }, open + 10);
        else e.disconnect("c2", open + 10);
      });
      expect([leave, inside.role, inside.safeUntil, friend.rescues, e.state.phase]).toEqual([leave, "hider", open + CAGE.safeMs, 1, "seeking"]);
      expect(news.filter((k) => k === "opened" || k === "stop")).toEqual(news.filter((k) => k === "opened"));
    }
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
