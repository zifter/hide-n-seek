// The cat's net gun (OpenSpec net-gun).
import { describe, expect, it } from "vitest";
import { ECONOMY, LIGHTS, NET, NET_GUN, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import { forward, type Vec3 } from "../../src/shared/geom";
import type { ItemEvent, ItemsView } from "../../src/shared/items";
import type { Light } from "../../src/shared/lights";
import { lineOfSight } from "../../src/shared/los";
import { houseNamed } from "../../src/shared/maps/house";
import { nearestOn, type Catchable } from "../../src/shared/net-check";
import { netAt, netWay } from "../../src/shared/net-gun";
import { EYE } from "../../src/worker/bots/perceive";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { heldEnd, itemsFor } from "../../src/worker/items";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const WAY = 5;
/** A place from which the cat looks along at least WAY metres of clear floor. */
const [AT, YAW] = (() => {
  for (const w of MAP.waypoints)
    for (let yaw = 0; yaw < 6.2; yaw += 0.2) {
      const [fx, fz] = forward(yaw);
      const clear = [-0.5, 0, 0.5].every((s) => [0.05, 0.5, 0.9].every((y) => lineOfSight([w.pos[0] + fz * s, w.pos[1] + y, w.pos[2] - fx * s], [w.pos[0] + fx * (WAY + 1) + fz * s, w.pos[1] + y, w.pos[2] + fz * (WAY + 1) - fx * s], MAP.boxes)));
      if (clear) return [w.pos, yaw] as const;
    }
  throw new Error("no place");
})();
const ahead = (d: number, aside = 0): Vec3 => [AT[0] + forward(YAW)[0] * d + forward(YAW)[1] * aside, AT[1], AT[2] + forward(YAW)[1] * d - forward(YAW)[0] * aside];
/** Down from the eye to the middle of a mouse `d` metres ahead. */
const down = (d: number) => Math.atan2(0.18 - EYE.cat, d);

function seeking(light: Light = "day", netGun = true) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => light, economy: true, netGun };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const [cat, mouse, friend] = ["Cat", "A", "B"].map((name, i) => e.player(join(e, `c${i + 1}`, name, i + 1, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
  expect(e.start(T0)).toBe(true);
  cat.wallet = 15;
  e.message(cat.id, { t: "buy", item: "netgun" }, T0 + 10);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  cat.pos = [...AT] as Vec3;
  cat.yaw = YAW;
  const put = (p: Player, pos: Vec3) => {
    p.pos = [...pos] as Vec3;
    p.groundY = pos[1];
  };
  put(mouse, ahead(WAY));
  put(friend, ahead(-1));
  drain(e);
  const shoot = (at: number, pitch = down(WAY), yaw: number = YAW) => e.message(cat.id, { t: "use", item: "netgun", yaw, pitch }, at);
  const run = (from: number, to: number, step = 50) => {
    for (let t = from; t <= to; t += step) e.advance(t);
  };
  const told = (conn: string) => sent(e, conn).flatMap((m) => (m.t === "items" ? [m as { items: ItemsView; event?: ItemEvent; error?: string }] : []));
  return { e, cat, mouse, friend, start, shoot, run, told, put, opts };
}

describe("the net gun in the shop", () => {
  it("costs 6 coins, one for a round, and counts in the 10 of the cat", () => {
    const { cat } = seeking();
    expect(cat.wallet).toBe(15 - ECONOMY.items.netgun.price);
    expect(cat.items).toMatchObject([{ item: "netgun", paid: 6 }]);
  });

  it("is not for sale while it is switched off, and a room that comes back without it pays back", () => {
    const { e, cat, shoot, start, told, opts } = seeking("day", false);
    expect(cat.items).toEqual([]);
    expect(cat.wallet).toBe(15);
    shoot(start + 100);
    expect(told("c1")).toMatchObject([{ error: "none_left" }]);
    cat.reserved = [{ item: "netgun", paid: 6 }];
    cat.wallet = 1;
    cat.items = [{ item: "netgun", paid: 6 }];
    const back = RoomEngine.restore(e.serialize(), MAP, start + 200, new Set(["c1", "c2", "c3"]), opts);
    expect(back.player(cat.id)).toMatchObject({ reserved: [], items: [], wallet: 7 });
  });
});

describe("a shot", () => {
  it("flies where everybody sees it, and holds the first mouse for three seconds where it is", () => {
    const { e, mouse, start, shoot, run, told } = seeking();
    shoot(start + 1000);
    for (const c of ["c1", "c2", "c3"]) expect(told(c)).toMatchObject([{ items: { nets: [{ id: "netgun1", at: start + 1000 }] }, event: { kind: "fired" } }]);
    expect(sent(e, "c1").filter((m) => m.t === "purse").at(-1)).toMatchObject({ purse: { items: { netgun: 1 } } });
    drain(e);
    run(start + 1050, start + 1400);
    expect(mouse.netUntil ?? null).toBeNull();
    run(start + 1450, start + 1600);
    const until = mouse.netUntil!;
    expect(until - NET_GUN.holdMs).toBeGreaterThan(start + 1400);
    expect(until - NET_GUN.holdMs).toBeLessThanOrEqual(start + 1550);
    for (const c of ["c1", "c2", "c3"]) expect(told(c).find((m) => m.event)).toMatchObject({ event: { kind: "netted" }, items: { held: [{ id: mouse.id, until, net: until }] } });
    // It cannot move, but it is not caught.
    e.message(mouse.id, { t: "move", pos: ahead(WAY, 0.3), yaw: 0, air: false }, until - 100);
    expect(mouse.pos).toEqual(ahead(WAY));
    expect(mouse.role).toBe("hider");
    e.message(mouse.id, { t: "move", pos: ahead(WAY, 0.1), yaw: 0, air: false }, until + 100);
    expect(mouse.pos).toEqual(ahead(WAY, 0.1));
  });

  it("is dodged by a mouse that steps aside while the net flies", () => {
    const { e, mouse, start, shoot, run } = seeking();
    shoot(start + 1000);
    run(start + 1050, start + 1200);
    for (let i = 1; i <= 3; i++) {
      mouse.lastMoveAt = start;
      e.message(mouse.id, { t: "move", pos: ahead(WAY, i * 0.27), yaw: 0, air: false }, start + 1200 + i * 80);
    }
    expect(mouse.pos).toEqual(ahead(WAY, 0.81));
    run(start + 1450, start + 2500);
    expect(mouse.netUntil ?? null).toBeNull();
    expect(e.state.items!.nets).toEqual([]);
  });

  it("has two nets, a second apart", () => {
    const { cat, start, shoot, told } = seeking();
    shoot(start + 1000);
    shoot(start + 1500);
    expect(told("c1").at(-1)).toMatchObject({ error: "reload" });
    expect(cat.items).toHaveLength(1);
    shoot(start + 2000);
    expect(cat.items).toEqual([]);
    shoot(start + 3500);
    expect(told("c1").at(-1)).toMatchObject({ error: "none_left" });
  });

  it("ends at 8 m, at a wall and at the floor, and does not reach through a wall", () => {
    const eye: Vec3 = [AT[0], AT[1] + EYE.cat, AT[2]];
    for (let yaw = 0; yaw < 6.2; yaw += 0.3)
      for (const pitch of [-1.2, -0.3, 0, 0.4]) {
        const { to, ms } = netWay(MAP, eye, yaw, pitch);
        const far = Math.hypot(...to.map((v, i) => v - eye[i]!));
        expect(far).toBeLessThanOrEqual(NET_GUN.range + 1e-6);
        expect(ms).toBeCloseTo((far / NET_GUN.speed) * 1000, 3);
        expect(lineOfSight(eye, to, MAP.boxes)).toBe(true);
        expect(to[1]).toBeGreaterThanOrEqual(MAP.bounds.min[1]);
      }
    expect(netWay({ boxes: [], bounds: { min: [-10, 0, -10], max: [10, 3, 10] } }, [0, 1, 0], 0, 0)).toEqual({ to: [0, 1, NET_GUN.range], ms: 800 });
    // Every mouse a net has caught has a clear line from where the net was.
    const { e, mouse, start, shoot, run, put } = seeking();
    let through = 0;
    for (const s of MAP.hidingSpots) {
      put(mouse, s.pos);
      const cat = e.seeker()!;
      const d = Math.hypot(s.pos[0] - cat.pos[0], s.pos[2] - cat.pos[2]);
      if (d > 7 || Math.abs(s.pos[1] - cat.pos[1]) > 0.1 || lineOfSight(eye, [s.pos[0], s.pos[1] + 0.18, s.pos[2]], MAP.boxes)) continue;
      const { to } = netWay(MAP, eye, Math.atan2(s.pos[0] - eye[0], s.pos[2] - eye[2]), down(d));
      if (Math.hypot(...to.map((v, i) => v - s.pos[i]!)) < 1.2) continue;
      cat.items = [{ item: "netgun", paid: 6 }];
      const at = start + 1000 + through * 1100;
      shoot(at, down(d), Math.atan2(s.pos[0] - eye[0], s.pos[2] - eye[2]));
      run(at + 50, at + 1000);
      expect(mouse.netUntil ?? null, s.id).toBeNull();
      through++;
    }
    expect(through).toBeGreaterThan(3);
  });

  it("takes the mask off, and brings a mouse in the air down", () => {
    const { mouse, start, shoot, run } = seeking();
    const slot = [...propSources(MAP).keys()][0]!;
    mouse.mask = { slot, seed: 1, tail: 0, turn: 0, since: start };
    shoot(start + 1000);
    run(start + 1050, start + 1700);
    expect(mouse.mask).toBeNull();
    expect(mouse.netUntil).toBeGreaterThan(start);
    const b = seeking();
    b.put(b.mouse, ahead(WAY));
    b.mouse.pos = [b.mouse.pos[0], b.mouse.pos[1] + 0.4, b.mouse.pos[2]];
    b.mouse.air = true;
    b.mouse.groundAt = b.start + 1500;
    b.shoot(b.start + 1000);
    b.run(b.start + 1050, b.start + 1600);
    expect(b.mouse.netUntil).toBeGreaterThan(b.start);
    expect(b.mouse.air).toBe(false);
    expect(b.mouse.pos[1]).toBeCloseTo(AT[1], 2);
  });

  it("catches one mouse, and flies past one that is under a net already", () => {
    const { mouse, friend, start, shoot, run, put } = seeking();
    put(friend, ahead(WAY, 0.1));
    shoot(start + 1000);
    run(start + 1050, start + 1700);
    expect([mouse, friend].filter((m) => m.netUntil)).toHaveLength(1);
    shoot(start + 2000);
    run(start + 2050, start + 2700);
    expect([mouse, friend].filter((m) => m.netUntil)).toHaveLength(2);
  });

  it("does nothing after the round has ended", () => {
    const { e, mouse, shoot } = seeking();
    const end = e.state.deadline!;
    shoot(end - 200);
    e.advance(end + 600);
    expect(mouse.netUntil).toBeFalsy();
    expect(e.state.phase).toBe("results");
  });

  it("is over when the swing of the hand net catches the mouse", () => {
    const { e, cat, mouse, start, shoot, run } = seeking();
    shoot(start + 1000);
    run(start + 1050, start + 1700);
    cat.pos = ahead(WAY - 1);
    e.message(cat.id, { t: "swing", yaw: YAW }, start + 2000);
    e.advance(start + 2000 + NET.windUpMs);
    expect(mouse.role).toBe("caged");
    expect(mouse.netUntil).toBeNull();
  });
});

describe("a hit is where and when the net and the mouse meet", () => {
  /** Runs the room in steps of `tick` with these uploads of the mouse, ms after the shot. */
  const play = (s: ReturnType<typeof seeking>, tick: number, moves: [ms: number, pos: Vec3, air?: boolean][], until: number) => {
    const t0 = s.start + 1000;
    for (let t = tick; t <= until; t += tick) {
      for (const [ms, pos, air] of moves) if (ms > t - tick && ms <= t) s.e.message(s.mouse.id, { t: "move", pos, yaw: 0, air: air ?? false }, t0 + ms);
      s.e.advance(t0 + t);
    }
  };

  it("a mouse that runs through the way of the net between two uploads is caught, however long a tick is", () => {
    for (const tick of [10, 50, 100]) {
      const s = seeking();
      s.put(s.mouse, ahead(WAY, 0.86));
      s.shoot(s.start + 1000);
      play(s, tick, [[360, ahead(WAY, 0.86 - 0.02)], [460, ahead(WAY, 0.56)], [560, ahead(WAY, 0.26)], [660, ahead(WAY, -0.04)]], 900);
      expect(s.mouse.netUntil, `${tick}`).toBeGreaterThan(s.start + 1000);
      // Where it was then, not where it has got to.
      const aside = (s.mouse.pos[0] - AT[0]) * forward(YAW)[1] - (s.mouse.pos[2] - AT[2]) * forward(YAW)[0];
      expect(aside).toBeGreaterThan(0.26);
      expect(aside).toBeLessThan(0.56);
    }
  });

  it("a mouse that has just got out of the way is not caught where it was last seen", () => {
    for (const tick of [10, 50, 100]) {
      const s = seeking();
      s.shoot(s.start + 1000);
      play(s, tick, [[200, ahead(WAY, 0.25)], [300, ahead(WAY, 0.5)], [400, ahead(WAY, 0.75)]], 1200);
      expect(s.mouse.netUntil ?? null, `${tick}`).toBeNull();
    }
  });

  it("right at the muzzle too, however long a tick is", () => {
    for (const tick of [1, 50, 100]) {
      const s = seeking();
      // In a jump, just below the line of the shot and a little beside it: the net is still small there.
      s.mouse.pos = [ahead(0.3, 0.2)[0], AT[1] + 0.5, ahead(0.3, 0.2)[2]];
      s.mouse.air = true;
      s.mouse.groundAt = s.start + 990;
      s.shoot(s.start + 1000, 0.3);
      play(s, tick, [], 100);
      expect(s.mouse.netUntil, `${tick}`).toBeGreaterThan(0);
    }
  });

  it("a mouse is round: the corner of the box around it is not hit", () => {
    const at: Vec3 = [1, 0, 1];
    const corner: Vec3 = [1.16 + 0.24, 0.18, 1.16 + 0.24];
    const far = (p: Vec3, body: Catchable) => Math.hypot(...nearestOn(p, body).map((v, i) => v - p[i]!));
    expect(far(corner, { min: [0.84, 0, 0.84], max: [1.16, 0.36, 1.16] })).toBeLessThan(NET_GUN.radius);
    expect(far(corner, at)).toBeGreaterThan(NET_GUN.radius);
    expect(far([1, 0.36 + 0.2, 1], at)).toBeCloseTo(0.2);
    expect(far([1, 0.1, 1.05], at)).toBe(0);
  });

  it("a net that comes first stops the hands on the cheese, however long a tick is", () => {
    for (const tick of [10, 50, 100]) {
      const s = seeking();
      const piece = s.e.state.cheese[0]!;
      Object.assign(piece, { state: "dropped", pos: [...s.mouse.pos], returnAt: null });
      s.e.message(s.mouse.id, { t: "take", piece: piece.id }, s.start + 510);
      expect(s.mouse.take).not.toBeNull();
      s.shoot(s.start + 1000);
      play(s, tick, [], 800);
      expect(s.mouse.netUntil! - NET_GUN.holdMs - s.start - 1000, `${tick}`).toBeLessThan(510);
      expect([s.mouse.take, piece.carrier ?? null], `${tick}`).toEqual([null, null]);
    }
  });

  it("a mouse that comes down on a trap is in it at once, not again when the net is gone", () => {
    const s = seeking();
    s.e.state.items!.traps.push({ id: "t", pos: ahead(WAY), yaw: 0 });
    s.mouse.pos = [ahead(WAY)[0], AT[1] + 0.667, ahead(WAY)[2]];
    s.mouse.air = true;
    s.mouse.groundAt = s.start + 1200;
    s.shoot(s.start + 1000, 0);
    play(s, 50, [], 700);
    expect(s.e.state.items!.traps).toEqual([]);
    const contact = s.mouse.netUntil! - NET_GUN.holdMs;
    expect(s.mouse.heldUntil).toBeCloseTo(contact + ECONOMY.trapHoldMs, 3);
    s.e.message(s.mouse.id, { t: "move", pos: ahead(WAY, 0.1), yaw: 0, air: false }, contact + NET_GUN.holdMs + 100);
    expect(s.mouse.pos).toEqual(ahead(WAY));
    s.e.message(s.mouse.id, { t: "move", pos: ahead(WAY, 0.1), yaw: 0, air: false }, contact + ECONOMY.trapHoldMs + 100);
    expect(s.mouse.pos).toEqual(ahead(WAY, 0.1));
    expect(s.mouse.heldUntil).toBeNull();
  });

  it("a room that comes back without the gun lets the mouse go, but not out of a trap", () => {
    for (const trap of [null, 2000]) {
      const s = seeking();
      s.shoot(s.start + 1000);
      play(s, 50, [], 600);
      expect(s.mouse.netUntil).toBeGreaterThan(0);
      const now = s.start + 1610;
      s.mouse.heldUntil = trap && now + trap;
      s.e.state.checkpointAt = now;
      const back = RoomEngine.restore(s.e.serialize(), MAP, now, new Set(["c1", "c2", "c3"]), { ...s.opts, netGun: false });
      const m = back.player(s.mouse.id)!;
      expect(heldEnd(m)).toBe(trap ? now + trap : 0);
      expect(itemsFor(back, back.seeker()!, now).held).toEqual(trap ? [{ id: m.id, until: now + trap }] : []);
    }
  });
});

describe("who hears of a hit", () => {
  it("not a restricted spectator, whose net flies to its end", () => {
    const { e, mouse, start, shoot, run, told } = seeking();
    join(e, "c9", "Late", 9, start + 500);
    drain(e);
    shoot(start + 1000);
    run(start + 1050, start + 2200);
    expect(mouse.netUntil).toBeGreaterThan(start);
    const all = told("c9");
    expect(all.filter((m) => m.event).map((m) => m.event!.kind)).toEqual(["fired"]);
    expect(all.every((m) => !m.items.held.length)).toBe(true);
  });

  it("not the cat where the dark hides the mouse: its net looks as if it had missed", () => {
    const run = (hit: boolean) => {
      const s = seeking("evening");
      if (!hit) s.put(s.mouse, ahead(-1));
      const room = MAP.rooms.find((r) => ahead(WAY).every((v, i) => v >= r.min[i]! - 0.2 && v <= r.max[i]!))!;
      s.e.state.lamps!.dark = [{ room: room.id, since: s.start, until: s.start + 60_000 } as never];
      s.e.advance(s.start + 900);
      drain(s.e);
      s.shoot(s.start + 1000);
      s.run(s.start + 1050, s.start + 2200);
      expect(!!s.mouse.netUntil).toBe(hit);
      return s.told("c1").map((m) => ({ nets: m.items.nets, held: m.items.held, kind: m.event?.kind }));
    };
    expect(LIGHTS.lantern).toBeLessThan(WAY);
    expect(run(true)).toEqual(run(false));
  });
});

it("a net is at its two ends at the right times", () => {
  const n = { from: [0, 1, 0] as Vec3, to: [4, 0, 0] as Vec3, at: 100, endAt: 500 };
  expect([0, 100, 300, 500, 900].map((t) => netAt(n, t))).toEqual([[0, 1, 0], [0, 1, 0], [2, 0.5, 0], [4, 0, 0], [4, 0, 0]]);
});
