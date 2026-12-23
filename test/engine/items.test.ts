// The mousetrap and the popper (spec room-economy, OpenSpec coins-and-shop).
import { describe, expect, it } from "vitest";
import { BODY, ECONOMY, LIGHTS, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import { forward, type Vec3 } from "../../src/shared/geom";
import { crossesTrap, popperPath, trapPlace, type ItemEvent, type ItemsView, type UsableItem } from "../../src/shared/items";
import type { Light } from "../../src/shared/lights";
import { houseById, houseNamed } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS, houseId } from "../../src/shared/maps/house-variants";
import { bodyBlocked } from "../../src/shared/physics";
import { EYE } from "../../src/worker/bots/perceive";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
/** A place in the living room from which a cat can put a trap down towards `yaw`, with room for a mouse around the trap. */
const [AT, YAW, SPOT] = (() => {
  for (const w of MAP.waypoints)
    for (let yaw = 0; yaw < 6.2; yaw += 0.4) {
      const spot = trapPlace(MAP, w.pos, yaw);
      const [fx, fz] = forward(yaw);
      // Clear floor all around, from the cat to a metre behind the trap.
      if (typeof spot !== "string" && [0.3, 0.9, 1.2, 1.5, 1.8].every((d) => typeof trapPlace(MAP, [w.pos[0] + fx * (d - 0.6), w.pos[1], w.pos[2] + fz * (d - 0.6)], yaw) !== "string")) return [w.pos, yaw, spot] as const;
    }
  throw new Error("no place");
})();
const ahead = (d: number): Vec3 => [AT[0] + forward(YAW)[0] * d, AT[1], AT[2] + forward(YAW)[1] * d];

function seeking(light: Light = "day", economy = true) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => light, economy };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const [cat, mouse, friend] = ["Cat", "A", "B"].map((name, i) => e.player(join(e, `c${i + 1}`, name, i + 1, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
  expect(e.start(T0)).toBe(true);
  cat.wallet = 15;
  for (const item of ["mousetrap", "popper"] as const) e.message(cat.id, { t: "buy", item }, T0 + 10);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  cat.pos = [...AT] as Vec3;
  cat.yaw = YAW;
  const put = (p: Player, pos: Vec3) => {
    p.pos = [...pos] as Vec3;
    p.groundY = pos[1];
  };
  put(mouse, ahead(1.8));
  put(friend, ahead(1.8));
  drain(e);
  const use = (item: UsableItem, at = start + 1000) => e.message(cat.id, { t: "use", item, yaw: YAW, pitch: 0 }, at);
  const told = (conn: string) => sent(e, conn).flatMap((m) => (m.t === "items" ? [m as { items: ItemsView; event?: ItemEvent; error?: string }] : []));
  /** Walks a mouse with uploads every 100 ms; returns the time after. */
  const walk = (p: Player, to: Vec3, at: number) => {
    const from = [...p.pos] as Vec3;
    p.lastMoveAt = at - 1000;
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.25);
    for (let i = 1; i <= steps; i++) e.message(p.id, { t: "move", pos: from.map((v, k) => v + ((to[k]! - v) * i) / steps) as Vec3, yaw: 0, air: false }, at + i * 100);
    return at + steps * 100;
  };
  return { e, cat, mouse, friend, start, use, told, walk, put, opts };
}

describe("a mousetrap", () => {
  it("lies in front of the cat, everybody sees it, and it is used up", () => {
    const { e, cat, start, use, told } = seeking();
    use("mousetrap");
    const trap = { id: "mousetrap1", pos: SPOT, yaw: YAW };
    for (const c of ["c1", "c2", "c3"]) expect(told(c)).toEqual([{ t: "items", items: { traps: [trap], poppers: [], held: [] }, event: { kind: "placed", id: "mousetrap1", pos: SPOT, at: start + 1000 } }]);
    expect(sent(e, "c1").filter((m) => m.t === "purse").at(-1)).toMatchObject({ purse: { items: { popper: 1 } } });
    drain(e);
    use("mousetrap");
    expect(told("c1")).toMatchObject([{ error: "none_left" }]);
    expect(told("c2")).toEqual([]);
    expect(cat.items.map((i) => i.item)).toEqual(["popper"]);
  });

  it("holds a mouse that walks onto it for four seconds; only the cat and that mouse are told who", () => {
    const { e, mouse, start, use, told, walk } = seeking();
    use("mousetrap");
    drain(e);
    const t = walk(mouse, ahead(0.7), start + 2000);
    const until = mouse.heldUntil!;
    expect(until).toBeGreaterThan(start + 2000 + ECONOMY.trapHoldMs);
    expect(until).toBeLessThanOrEqual(t + ECONOMY.trapHoldMs);
    expect(e.state.items!.traps).toEqual([]);
    const snap = (c: string) => told(c).find((m) => m.event)!;
    expect([snap("c1").items.held, snap("c2").items.held, snap("c3").items.held]).toEqual([[{ id: mouse.id, until }], [{ id: mouse.id, until }], []]);
    for (const c of ["c1", "c2", "c3"]) expect(snap(c).event).toMatchObject({ kind: "snapped", pos: SPOT });
    for (const c of ["c1", "c2", "c3"]) expect(snap(c).event!.ids).toBeUndefined();
    expect(mouse.role).toBe("hider");

    // It cannot get away, nor turn into an object.
    const at = [...mouse.pos];
    walk(mouse, ahead(1.8), until - 1500);
    expect(mouse.pos).toEqual(at);
    e.message(mouse.id, { t: "mask", on: true }, until - 100);
    expect(sent(e, "c2").filter((m) => m.t === "mask").at(-1)).toMatchObject({ error: "busy" });
    // Then it can, with no way saved up; and the marker goes.
    drain(e);
    e.advance(until);
    expect(told("c1")).toMatchObject([{ items: { held: [] } }]);
    e.message(mouse.id, { t: "move", pos: ahead(1.8), yaw: 0, air: false }, until + 50);
    expect(mouse.pos).toEqual(at);
    walk(mouse, ahead(1.8), until + 100);
    expect(mouse.pos[0]).toBeCloseTo(ahead(1.8)[0]);
  });

  it("catches a mouse that is past it between two uploads, and brings one in the air down", () => {
    const { e, mouse, start, use, put } = seeking();
    use("mousetrap");
    put(mouse, ahead(1.25));
    mouse.lastMoveAt = start + 1000;
    e.message(mouse.id, { t: "move", pos: ahead(0.3).map((v, i) => (i === 1 ? v + 0.1 : v)) as Vec3, yaw: 0, air: true }, start + 1400);
    expect(mouse.heldUntil).toBe(start + 1400 + ECONOMY.trapHoldMs);
    expect(Math.hypot(mouse.pos[0] - SPOT[0], mouse.pos[2] - SPOT[2])).toBeLessThan(0.05);
    expect([mouse.pos[1], mouse.air]).toEqual([SPOT[1], false]);
    expect(sent(e, "c2").filter((m) => m.t === "correct").at(-1)).toMatchObject({ pos: mouse.pos });
  });

  it("catches a jump that is over it and low enough only for a part of the way", () => {
    // Over the middle too high, low enough at the edge (R 0.41 m, 0.5 m high).
    expect(crossesTrap([0, 0.35, 0.45], [0, 0.65, 0], [0, 0, 0])).not.toBeNull();
    expect(crossesTrap([0, 0.65, 0], [0, 0.35, -0.45], [0, 0, 0])).not.toBeNull();
    // Low enough only before it is near, then high all the way.
    expect(crossesTrap([0, 0.3, 1.2], [0, 0.7, 0.5], [0, 0, 0])).toBeNull();
    expect(crossesTrap([0, 0.6, 0.6], [0, 0.6, -0.6], [0, 0, 0])).toBeNull();
  });

  it("holds a mouse that the server brings down onto it", () => {
    const { e, mouse, start, use } = seeking();
    use("mousetrap");
    mouse.pos = [SPOT[0], SPOT[1] + 0.67, SPOT[2]];
    mouse.air = true;
    mouse.groundAt = start + 1500;
    e.advance(start + 1600);
    expect(mouse.heldUntil ?? null).toBeNull();
    e.advance(start + 6000);
    expect(mouse.heldUntil).toBe(start + 6000 + ECONOMY.trapHoldMs);
    expect(e.state.items!.traps).toEqual([]);
  });

  it("holds a mouse under a table there, not on top of it", () => {
    const { e, cat, mouse, start, put } = seeking();
    cat.pos = [3, 0, 3.06];
    e.message(cat.id, { t: "use", item: "mousetrap", yaw: Math.PI, pitch: 0 }, start + 1000);
    expect(e.state.items!.traps[0]!.pos[2]).toBeCloseTo(2.46);
    put(mouse, [3, 0, 1.8]);
    mouse.lastMoveAt = start + 1000;
    [1.95, 2.1].forEach((z, i) => e.message(mouse.id, { t: "move", pos: [3, 0, z], yaw: 0, air: false }, start + 1100 + i * 100));
    expect(mouse.heldUntil).toBeTruthy();
    expect(mouse.pos[1]).toBe(0);
    expect(bodyBlocked(MAP.boxes, mouse.pos, BODY.mouse)).toBe(false);
  });

  it("lets a mouse jump as soon as it is free", () => {
    const { e, mouse, start, use, walk } = seeking();
    use("mousetrap");
    walk(mouse, ahead(0.7), start + 2000);
    const at = [...mouse.pos] as Vec3;
    const until = mouse.heldUntil!;
    e.message(mouse.id, { t: "move", pos: at, yaw: 0, air: false }, until - 100);
    e.message(mouse.id, { t: "move", pos: [at[0], at[1] + 0.0725, at[2]], yaw: 0, air: true }, until + 17);
    expect([mouse.air, mouse.pos[1]]).toEqual([true, at[1] + 0.0725]);
  });

  it("a cat that comes back after the hold is told that nothing holds a mouse", () => {
    const { e, cat, mouse, start, use, told, walk } = seeking();
    use("mousetrap");
    walk(mouse, ahead(0.7), start + 2000);
    e.disconnect("c1", start + 3500);
    const until = mouse.heldUntil!;
    join(e, "c9", "Cat", 1, until + 100, { token: cat.token } as never);
    e.advance(until + 200);
    expect(told("c9").at(-1)).toMatchObject({ items: { traps: [], held: [] } });
  });

  it("is not put where the cat could not stand, like under a table", () => {
    const table = MAP.waypoints.flatMap((w) => Array.from({ length: 16 }, (_, i) => trapPlace(MAP, w.pos, (i * Math.PI) / 8))).filter((x) => typeof x !== "string") as Vec3[];
    for (const at of table) expect(bodyBlocked(MAP.boxes, at, BODY.cat)).toBe(false);
    expect(trapPlace(MAP, [3.2, 0, 1.3], 0)).toBe("no_place");
  });

  it("ends a disguise, and does nothing to the cat, a ghost, or a mouse a storey above", () => {
    const { e, cat, mouse, friend, start, use, walk } = seeking();
    use("mousetrap");
    friend.role = "ghost";
    cat.lastMoveAt = start;
    walk(cat, ahead(1.2), start + 1100);
    walk(friend, ahead(0.7), start + 1100);
    expect(e.state.items!.traps).toHaveLength(1);
    expect(crossesTrap([SPOT[0], SPOT[1] + 3, SPOT[2]], [SPOT[0], SPOT[1] + 3, SPOT[2]], SPOT)).toBeNull();
    mouse.mask = { slot: propSources(MAP).keys().next().value!, seed: 1, tail: 0, turn: 0, since: start } as never;
    mouse.pos = ahead(0.9);
    e["checkTraps"](mouse, ahead(1.3), start + 3000);
    expect([mouse.mask, !!mouse.heldUntil]).toEqual([null, true]);
  });

  it("two in one pile hold a mouse once", () => {
    const { e, cat, mouse, start, use, walk } = seeking();
    use("mousetrap");
    cat.items.push({ item: "mousetrap", paid: 4 });
    use("mousetrap", start + 1100);
    expect(e.state.items!.traps).toHaveLength(2);
    walk(mouse, ahead(0.7), start + 2000);
    expect(e.state.items!.traps).toEqual([]);
  });

  it("is refused near a mouse hole, at a wall and in the air, and stays with the cat", () => {
    const { e, cat, start, told } = seeking();
    const refused = (pos: Vec3, yaw: number, air = false) => {
      drain(e);
      cat.pos = pos;
      cat.yaw = yaw;
      cat.air = air;
      cat.groundAt = start + 900;
      e.message(cat.id, { t: "use", item: "mousetrap", yaw, pitch: 0 }, start + 1000);
      expect(cat.items).toHaveLength(2);
      return told("c1")[0]?.error;
    };
    const hole = MAP.mouseHoles[0]!;
    const near = MAP.waypoints.find((w) => Math.hypot(w.pos[0] - hole.pos[0], w.pos[2] - hole.pos[2]) < 2)!;
    const yaws = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
    expect(refused([...near.pos] as Vec3, yaws.find((y) => trapPlace(MAP, near.pos, y) === "near_hole")!)).toBe("near_hole");
    const wall = MAP.waypoints.flatMap((w) => yaws.map((y) => [w.pos, y] as const)).find(([p, y]) => trapPlace(MAP, p, y) === "no_place")!;
    expect(refused([...wall[0]] as Vec3, wall[1])).toBe("no_place");
    expect(refused([...AT] as Vec3, YAW, true)).toBe("no_place");
  });

  it("only the cat, while seeking, in a room with coins", () => {
    const { e, mouse, friend, start, told } = seeking();
    mouse.items = [{ item: "mousetrap", paid: 4 }];
    e.message(mouse.id, { t: "use", item: "mousetrap", yaw: 0, pitch: 0 }, start);
    expect(told("c2")).toMatchObject([{ error: "not_allowed" }]);
    e.endRound("hiders", start + 100);
    expect(e.state.items).toBeNull();
    expect(told("c1")).toEqual([]);
    expect(friend.heldUntil).toBeNull();
    const off = seeking("day", false);
    off.use("mousetrap");
    expect(off.told("c1")).toMatchObject([{ error: "not_allowed" }]);
    expect(off.told("c2")).toEqual([]);
  });

  it("every house has room for traps nearly everywhere the cat walks", () => {
    for (const v of HOUSE_VARIANTS) {
      const map = houseById(houseId(v))!;
      const spots = map.waypoints.filter((w) => !map.mouseHoles.some((h) => Math.hypot(h.pos[0] - w.pos[0], h.pos[2] - w.pos[2]) < 2.6));
      const good = spots.filter((w) => Array.from({ length: 8 }, (_, i) => trapPlace(map, w.pos, (i * Math.PI) / 4)).some((r) => typeof r !== "string"));
      expect(good.length / spots.length, v.id).toBeGreaterThan(0.6);
    }
  });
});

describe("a popper", () => {
  it("flies for everybody to see, pops a second after it lands and shows the cat the mice within 5 m", () => {
    const { e, mouse, friend, start, use, told, put } = seeking();
    use("popper");
    const p = e.state.items!.poppers[0]!;
    expect(p).toMatchObject({ landAt: start + 1600, popAt: start + 2600 });
    for (const c of ["c1", "c2"]) expect(told(c)).toMatchObject([{ items: { poppers: [{ to: p.to }] }, event: { kind: "thrown" } }]);
    put(mouse, [p.to[0] + 3, p.to[1], p.to[2]]);
    put(friend, [p.to[0] + 5.5, p.to[1], p.to[2]]);
    drain(e);
    e.advance(p.popAt - 1);
    expect(told("c1")).toEqual([]);
    e.advance(p.popAt + 30);
    expect(told("c1")).toMatchObject([{ items: { poppers: [] }, event: { kind: "popped", at: p.popAt, ids: [mouse.id] } }]);
    for (const c of ["c2", "c3"]) expect(told(c)[0]!.event).toEqual({ kind: "popped", id: p.id, pos: p.to, at: p.popAt });
  });

  it("shows a mouse in disguise as exactly as any other: that is what it costs coins for (the echo only blurs)", () => {
    const { e, mouse, friend, start, use, told, put } = seeking();
    use("popper");
    const p = e.state.items!.poppers[0]!;
    for (const [m, d] of [[mouse, 2], [friend, 4]] as const) {
      put(m, [p.to[0] + d, p.to[1], p.to[2]]);
      m.mask = { slot: [...propSources(MAP).keys()][0]!, seed: d, tail: 0, turn: 0, since: start };
    }
    drain(e);
    e.advance(p.popAt);
    expect(told("c1")).toMatchObject([{ event: { kind: "popped", ids: [mouse.id, friend.id] } }]);
    // The place of those ids is in every snapshot of a lit room, and a bot cat gets the same.
    expect(e.statesFor(e.seeker()!).map((s) => s.pos)).toEqual([mouse.pos, friend.pos]);
    expect(e.state.items!.shown!.pos).toEqual([mouse.pos, friend.pos]);
  });

  it("stops at what it hits and lies on something, wherever it is thrown", () => {
    for (const w of MAP.waypoints.slice(0, 40))
      for (const pitch of [-0.8, 0, 0.6]) {
        const eye: Vec3 = [w.pos[0], w.pos[1] + EYE.cat, w.pos[2]];
        const to = popperPath(MAP, eye, w.pos[0], pitch);
        expect(to[1]).toBeLessThanOrEqual(MAP.bounds.max[1]);
        expect(to[1] === MAP.bounds.min[1] || MAP.boxes.some((b) => Math.abs(b.max[1] - to[1]) < 1e-6)).toBe(true);
        expect(Math.hypot(to[0] - eye[0], to[2] - eye[2])).toBeLessThanOrEqual(ECONOMY.popperRange);
      }
  });

  it("does not pop after the round, also through a restart", () => {
    const { e, start, use, told, opts } = seeking();
    use("popper");
    e.state.checkpointAt = start + 1400;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 1500, new Set(["c1", "c2", "c3"]), opts);
    expect(again.state.items!.poppers).toHaveLength(1);
    e.endRound("hiders", start + 1500);
    drain(e);
    e.advance(start + 3000);
    expect(told("c1").some((m) => m.event)).toBe(false);
  });
});

describe("items in the dark", () => {
  it("the cat hears nothing of a trap, a held mouse or a mouse near a popper that the dark hides", () => {
    const { e, cat, mouse, start, use, told, walk, put } = seeking("evening");
    use("mousetrap");
    use("popper", start + 1100);
    const popper = e.state.items!.poppers[0]!;
    // The whole house goes dark, and the cat is far away.
    e.state.lamps!.fuse = { since: start + 1100, until: start + 1100 + LIGHTS.fuseMs };
    const far = [...MAP.waypoints].sort((a, b) => Math.hypot(b.pos[0] - SPOT[0], b.pos[2] - SPOT[2]) - Math.hypot(a.pos[0] - SPOT[0], a.pos[2] - SPOT[2]))[0]!;
    put(cat, far.pos);
    drain(e);
    e.advance(start + 1200);
    expect(told("c1")).toMatchObject([{ items: { traps: [] } }]);
    expect(told("c2")).toEqual([]);
    drain(e);
    walk(mouse, ahead(0.7), start + 1200);
    expect(mouse.heldUntil).toBeTruthy();
    expect(told("c1")).toEqual([]);
    expect(told("c2").some((m) => m.event?.kind === "snapped")).toBe(true);
    put(mouse, [popper.to[0], popper.to[1], popper.to[2] + 0.5]);
    if (Math.hypot(cat.pos[0] - mouse.pos[0], cat.pos[2] - mouse.pos[2]) < LIGHTS.lantern + 0.5) throw new Error("too near");
    drain(e);
    e.advance(popper.popAt);
    expect(told("c1")).toMatchObject([{ event: { kind: "popped", ids: [] } }]);
    // It comes near with the lantern and sees the held mouse.
    drain(e);
    put(cat, [mouse.pos[0] + 0.8, mouse.pos[1], mouse.pos[2]]);
    e.advance(popper.popAt + 100);
    expect(told("c1").at(-1)).toMatchObject({ items: { held: [{ id: mouse.id }] } });
  });

  it("a restricted spectator is not told that a mouse stepped on it", () => {
    const { e, mouse, start, use, told, walk } = seeking();
    use("mousetrap");
    join(e, "c4", "Late", 4, start + 1500);
    e.advance(start + 1500);
    expect(told("c4").at(-1)).toMatchObject({ items: { traps: [{ id: "mousetrap1" }] } });
    drain(e);
    walk(mouse, ahead(0.7), start + 2000);
    // Not by the trap going either: that would tell it when and where.
    e.advance(start + 5000);
    expect(mouse.heldUntil).toBeTruthy();
    expect(told("c4")).toEqual([]);
    join(e, "c5", "Later", 5, start + 5100);
    e.advance(start + 5100);
    expect(told("c5").at(-1)).toMatchObject({ items: { traps: [{ id: "mousetrap1" }], held: [] } });
  });
});
