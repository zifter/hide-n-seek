// Cases from the review of PR #36.
import { describe, expect, it } from "vitest";
import { BODY, MOVE, NET, ROOM, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import { walkLink } from "../../src/shared/nav";
import { ghostStart, insideForGhost, step, stepGhost, type Body } from "../../src/shared/physics";
import { steer } from "../../src/shared/nav";
import { RoomEngine } from "../../src/worker/engine";
import { drain, join, newRoom, sent, T0 } from "./helpers";

function seeking() {
  const e = newRoom();
  const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
  join(e, "c2", "B", 2);
  join(e, "c3", "C", 3);
  e.message(a, { t: "start" }, T0);
  const t = T0 + ROUND.hidingMs;
  e.advance(t);
  return { e, t };
}

const corrections = (e: RoomEngine) => e.out.filter((o) => "msg" in o && o.msg.t === "correct").length;

describe("movement checks", () => {
  it("refuses a move across a thin wall between two valid positions", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [2, 0, 5.75];
    h.groundY = 0;
    h.lastMoveAt = t;
    e.message(h.id, { t: "move", pos: [2, 0, 6.25], yaw: 0, air: false }, t + 300);
    expect(h.pos).toEqual([2, 0, 5.75]);
  });

  it("accepts a real jump from the floor onto a chair and the table, uploaded at 10 Hz", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    const w = (id: string) => FLAT.waypoints.find((x) => x.id === id)!.pos;
    h.pos = [...w("K-chair-front")] as Vec3;
    h.groundY = 0;
    h.lastMoveAt = t;
    let body: Body = { pos: [...h.pos] as Vec3, vy: 0, onGround: true };
    let now = t;
    drain(e);
    for (const [target, ticks] of [[w("K-chair"), 60], [w("K-table"), 60]] as const) {
      for (let i = 0; i < ticks; i++) {
        const input = steer(body, target, MOVE.mouseSpeed);
        if (i === 0) input.jump = true;
        body = step(body, input, MOVE.dt, FLAT, { radius: 0.16, height: 0.36 });
        now += 1000 / 60;
        if (i % 6 === 5) e.message(h.id, { t: "move", pos: body.pos, yaw: 0, air: !body.onGround }, Math.round(now));
      }
    }
    expect(corrections(e)).toBe(0);
    expect(h.pos[1]).toBeCloseTo(0.77, 5);
    expect(walkLink(FLAT, "mouse", w("K-chair-front"), w("K-chair"), true).ok).toBe(true);
  });

  it("does not let tolerance pile up over many small uploads", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.lastMoveAt = t;
    h.budget = 0;
    // 20 uploads 10 ms apart, each 0.25 m: 5 m in 0.2 s.
    for (let i = 1; i <= 20; i++) e.message(h.id, { t: "move", pos: [5 + i * 0.25, 0, 8], yaw: 0, air: false }, t + i * 10);
    expect(h.pos[0]).toBeLessThan(5 + 3 * 0.2 + MOVE.tolerance + 0.01);
  });

  it("refuses flying: rising beyond a jump, or claiming ground in mid-air", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.lastMoveAt = t;
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + 200);
    expect(h.pos[1]).toBe(0.6);
    e.message(h.id, { t: "move", pos: [5, 1.2, 8], yaw: 0, air: true }, t + 400);
    expect(h.pos[1]).toBe(0.6);
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: false }, t + 500);
    expect(h.groundY).toBe(0);
  });
});

describe("rejoin and restart", () => {
  it("a rejoin mid-round gets its own pose and a resync request", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    const conn = h.conn!;
    e.disconnect(conn, t + 100);
    drain(e);
    join(e, "c9", "x", 9, t + 200, { token: h.token });
    expect(sent(e, "c9")).toContainEqual({ t: "correct", pos: h.pos, yaw: h.yaw });
    expect(sent(e, "c9")).toContainEqual({ t: "resync" });
  });

  it("keeps the first grace deadline across a second restart", () => {
    const e = newRoom();
    join(e, "c1", "A", 1, T0, { ticket: "ticket" });
    const b = join(e, "c2", "B", 2)!;
    const r1 = RoomEngine.restore(e.serialize(), FLAT, T0 + 1000, new Set(["c1"]));
    expect(r1.dirty).toBe(true);
    const r2 = RoomEngine.restore(r1.serialize(), FLAT, T0 + 20_000, new Set(["c1"]));
    expect(r2.player(b)!.graceUntil).toBe(T0 + 1000 + ROOM.graceMs);
    const r3 = RoomEngine.restore(r1.serialize(), FLAT, T0 + 1000 + ROOM.graceMs, new Set(["c1"]));
    expect(r3.player(b)).toBeUndefined();
  });

  it("asks live sockets for their position after a wake mid-round", () => {
    const { e, t } = seeking();
    e.state.checkpointAt = t;
    const r = RoomEngine.restore(e.serialize(), FLAT, t + 3000, new Set(["c1", "c2", "c3"]));
    expect(r.out.filter((o) => "msg" in o && o.msg.t === "resync")).toHaveLength(3);
  });

  it("a stale checkpoint ends the round with no points and sends the results", () => {
    const { e, t } = seeking();
    e.state.checkpointAt = t;
    const r = RoomEngine.restore(e.serialize(), FLAT, t + 60_000, new Set(["c1", "c2", "c3"]));
    expect(r.state.results!.outcome).toBe("cold");
    for (const l of r.state.results!.lines) expect(l.round).toBe(0);
    expect(r.out.some((o) => "msg" in o && o.msg.t === "room")).toBe(true);
  });

  it("a long lobby wait does not make a fresh round's positions stale", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "B", 2);
    e.message(a, { t: "start" }, T0 + 600_000);
    expect(e.state.checkpointAt).toBe(T0 + 600_000);
  });
});

describe("bots and settings", () => {
  it("a refused colour changes nothing; bots never block a human's colour", () => {
    const e = newRoom({ role: "mouse", bots: 9, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const before = e.serialize();
    expect(join(e, "c2", "Twin", 1, T0 + 10)).toBeUndefined();
    expect(e.serialize()).toBe(before);
    expect(e.lookup().takenColors).toEqual([1]);
  });

  it("reserves at most three bots for late joiners during a round, and removes them after scoring", () => {
    const e = newRoom({ role: "mouse", bots: 9, difficulty: "normal" });
    join(e, "c0", "Me", 0, T0, { ticket: "ticket" });
    const free = [...Array(12).keys()].filter((c) => !e.players.some((p) => p.color === c) || e.players.find((p) => p.color === c)!.bot);
    for (let i = 1; i <= 3; i++) expect(join(e, `c${i}`, `F${i}`, free[i]!, T0 + 100)).toBeDefined();
    expect(join(e, "c4", "F4", free[4]!, T0 + 100)).toBeUndefined();
    expect(e.bots().filter((b) => b.reservedFor)).toHaveLength(3);
    e.advance(T0 + ROUND.hidingMs + e.state.seekingMs);
    expect(e.state.results!.lines.filter((l) => l.botName)).toHaveLength(9);
    expect(e.bots()).toHaveLength(6);
    expect(e.players).toHaveLength(10);
  });

  it("limits bot settings to one change per two seconds and ignores no-ops", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    e.message(a, { t: "settings", bots: 3 }, T0 + 5000);
    drain(e);
    e.message(a, { t: "settings", bots: 3 }, T0 + 5100);
    expect(e.out).toHaveLength(0);
    e.message(a, { t: "settings", bots: 4 }, T0 + 5200);
    expect(sent(e, "c1")).toContainEqual({ t: "error", code: "rate_limited" });
    expect(e.bots()).toHaveLength(3);
  });

  it("adds no bots when the Worker has bots off", () => {
    const base = newRoom();
    const e = new RoomEngine(base.state, FLAT, { botsEnabled: false });
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    e.message(a, { t: "settings", bots: 3 }, T0 + 5000);
    expect(e.bots()).toHaveLength(0);
  });

  it("a solo change that cannot start a round is not applied", () => {
    const e = newRoom({ role: "mouse", bots: 2, difficulty: "normal" });
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const t = T0 + ROUND.hidingMs + e.state.seekingMs;
    e.advance(t);
    e.player(a)!.graceUntil = t + 99_999; // the host is in grace: no round can start
    const before = JSON.stringify(e.state);
    e.message(a, { t: "soloNext", solo: { role: "seeker", bots: 5, difficulty: "hard" } }, t + 3000);
    expect(JSON.stringify(e.state)).toBe(before);
  });
});

describe("round rules", () => {
  it("resolves with the latest facing: a cat that turned away misses", () => {
    const { e, t } = seeking();
    const seeker = e.seeker()!;
    const h = e.hidersInPlay()[0]!;
    seeker.pos = [5, 0, 8];
    h.pos = [6, 0, 8];
    e.message(seeker.id, { t: "swing", yaw: Math.PI / 2 }, t + 100);
    e.message(seeker.id, { t: "move", pos: [5, 0, 8], yaw: -Math.PI / 2, air: false }, t + 150);
    e.advance(t + 100 + NET.windUpMs);
    expect(h.role).toBe("hider");
  });

  it("after a hit the next swing is allowed when the swing animation ends", () => {
    const { e, t } = seeking();
    const seeker = e.seeker()!;
    const [h] = e.hidersInPlay();
    seeker.pos = [5, 0, 8];
    h!.pos = [6, 0, 8];
    e.message(seeker.id, { t: "swing", yaw: Math.PI / 2 }, t + 100);
    e.advance(t + 100 + NET.windUpMs);
    expect(h!.role).toBe("caged");
    expect(seeker.nextSwingAt).toBe(t + 100 + NET.windUpMs + NET.swingMs);
  });

  it("records when a hider forfeited and who they were", () => {
    const { e, t } = seeking();
    const [h1, h2] = e.hidersInPlay();
    e.disconnect(h1!.conn!, t + 10_000);
    e.advance(t + 10_000 + ROOM.graceMs);
    e.advance(t + e.state.seekingMs);
    const line = e.state.results!.lines.find((l) => l.id === h1!.id)!;
    expect(line).toMatchObject({ forfeited: true, caughtAt: 40_000, name: h1!.name, round: 0 });
    void h2;
  });

  it("keeps swings out of the alarm", () => {
    const { e, t } = seeking();
    const seeker = e.seeker()!;
    const before = e.nextDeadline();
    e.message(seeker.id, { t: "swing", yaw: 0 }, t + 100);
    expect(e.nextDeadline()).toBe(before);
  });
});

describe("re-review of PR #36", () => {
  it("refuses rising through a table top from underneath", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [3.2, 0, 1.9];
    h.groundY = 0;
    h.lastMoveAt = t;
    e.message(h.id, { t: "move", pos: [3.2, 0.45, 1.9], yaw: 0, air: false }, t + 100);
    expect(h.pos).toEqual([3.2, 0, 1.9]);
  });

  it("refuses hovering, and accepts the fall after the correction", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.groundAt = t;
    h.lastMoveAt = t;
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + 300);
    expect(h.pos[1]).toBe(0.6);
    let now = t + 700;
    for (let i = 1; i <= 6; i++) e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0.01 * i, air: true }, (now += 100));
    // Held in the air past the rise: none of these updates is accepted.
    expect(h.yaw).toBeLessThan(0.02);
    let y = 0.6;
    for (let i = 0; i < 4; i++) {
      y = Math.max(0, y - 0.2);
      e.message(h.id, { t: "move", pos: [5, y, 8], yaw: 0, air: y > 0 }, (now += 100));
    }
    expect(h.pos[1]).toBe(0);
  });

  it("a stale checkpoint past the seeking deadline still ends cold with no points", () => {
    const { e, t } = seeking();
    e.state.checkpointAt = t;
    const r = RoomEngine.restore(e.serialize(), FLAT, t + e.state.seekingMs + 1, new Set(["c1", "c2", "c3"]));
    expect(r.state.results!.outcome).toBe("cold");
    for (const l of r.state.results!.lines) expect(l.round).toBe(0);
  });

  it("accepts at most ten bot roster changes a minute", () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    for (let i = 1; i <= 11; i++) e.message(a, { t: "settings", bots: i % 2 ? 1 : 2 }, T0 + 10_000 + i * 2_100);
    expect(e.state.rosterChanges).toHaveLength(10);
    drain(e);
    e.message(a, { t: "settings", bots: 3 }, T0 + 10_000 + 12 * 2_100);
    expect(sent(e, "c1")).toContainEqual({ t: "error", code: "rate_limited" });
  });

  it("a refused vertical ghost move does not leave the budget in debt", () => {
    const { e, t } = seeking();
    const g = e.hidersInPlay()[0]!;
    g.role = "ghost";
    g.pos = [5, 1, 8];
    g.budget = 0;
    g.lastMoveAt = t;
    e.message(g.id, { t: "move", pos: [5, 2.5, 8], yaw: 0, air: true }, t + 100);
    expect(g.budget).toBeGreaterThanOrEqual(0);
    e.message(g.id, { t: "move", pos: [5, 1.3, 8], yaw: 0, air: true }, t + 200);
    expect(g.pos[1]).toBe(1.3);
  });
});

describe("second re-review of PR #36", () => {
  it("a silent airborne mouse lands by the server's own fall; corrections send the landed pose", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.groundAt = t;
    h.lastMoveAt = t;
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + 300);
    e.advance(t + 5000);
    expect(h.pos[1]).toBe(0);
    expect(h.air).toBe(false);
    drain(e);
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + 5100);
    e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + 5900);
    e.advance(t + 7000);
    expect(h.pos[1]).toBe(0);
  });

  it("a jump after standing still is accepted with the shared physics", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.groundAt = t;
    h.lastMoveAt = t;
    let body: Body = { pos: [5, 0, 8], vy: 0, onGround: true };
    let now = t + 1000;
    drain(e);
    for (let i = 0; i < 60; i++) {
      body = step(body, { vx: 0, vz: 0, jump: i === 0 }, MOVE.dt, FLAT, BODY.mouse);
      now += 1000 / 60;
      if (i % 6 === 5) e.message(h.id, { t: "move", pos: body.pos, yaw: 0, air: !body.onGround }, Math.round(now));
    }
    expect(e.out.filter((o) => "msg" in o && o.msg.t === "correct")).toHaveLength(0);
  });

});

describe("Astra check of the PR #36 blockers", () => {
  it("a continuous hover is landed and stays landed while the uploads continue", () => {
    const { e, t } = seeking();
    const h = e.hidersInPlay()[0]!;
    h.pos = [5, 0, 8];
    h.groundY = 0;
    h.groundAt = t;
    h.lastMoveAt = t;
    for (let ms = 300; ms <= 5000; ms += 100) {
      e.message(h.id, { t: "move", pos: [5, 0.6, 8], yaw: 0, air: true }, t + ms);
      if (ms >= 1900) expect(h.pos[1], `at ${ms} ms`).toBe(0);
      e.advance(t + ms + 50);
      if (ms >= 1900) expect(h.pos[1], `tick after ${ms} ms`).toBe(0);
    }
    // Reporting the ground lets it play on.
    e.message(h.id, { t: "move", pos: [5, 0, 8], yaw: 0, air: false }, t + 5100);
    e.message(h.id, { t: "move", pos: [5, 0.3, 8], yaw: 0, air: true }, t + 5200);
    expect(h.pos[1]).toBe(0.3);
  });

  for (let offset = 0; offset < 6; offset++)
    it(`a jump after 1 s idle is accepted with uploads on frames ${offset + 1}, ${offset + 7}, …`, () => {
      const { e, t } = seeking();
      const h = e.hidersInPlay()[0]!;
      h.pos = [5, 0, 8];
      h.groundY = 0;
      h.groundAt = t;
      h.lastMoveAt = t;
      let body: Body = { pos: [5, 0, 8], vy: 0, onGround: true };
      let now = t + 1000;
      drain(e);
      for (let i = 0; i < 70; i++) {
        body = step(body, { vx: 0, vz: 0, jump: i === 0 }, MOVE.dt, FLAT, BODY.mouse);
        now += 1000 / 60;
        if (i % 6 === offset) e.message(h.id, { t: "move", pos: body.pos, yaw: 0, air: !body.onGround }, Math.round(now));
      }
      expect(e.out.filter((o) => "msg" in o && o.msg.t === "correct")).toHaveLength(0);
    });
});

describe("a restart that drops everyone (follow-up of #36)", () => {
  it("counts the empty room's expiry from the restart, not from later wakes", () => {
    const e = newRoom();
    join(e, "c1", "A", 1, T0, { ticket: "ticket" });
    const at = T0 + 60_000;
    const r1 = RoomEngine.restore(e.serialize(), FLAT, at, new Set());
    expect(r1.state.lastDisconnectAt).toBe(at);
    const r2 = RoomEngine.restore(r1.serialize(), FLAT, at + 20_000, new Set());
    expect(r2.state.lastDisconnectAt).toBe(at);
    r2.advance(at + ROOM.graceMs);
    expect(r2.state.emptyUntil).toBe(at + ROOM.emptyRoomExpiryMs);
  });
});

describe("ghosts stay inside the house", () => {
  it("the server keeps one off the outer shell without pulling its player back", () => {
    const { e, t } = seeking();
    const g = e.hidersInPlay()[0]!;
    g.role = "ghost";
    g.pos = [3, 0.5, 3];
    g.lastMoveAt = t;
    e.out = [];
    e.message(g.id, { t: "move", pos: [3, 0, 3], yaw: 0, air: true }, t + 200);
    expect(g.pos).toEqual([3, BODY.ghostRadius, 3]);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "correct")).toBe(false);
    // Outside the map is still refused.
    e.message(g.id, { t: "move", pos: [3, -0.2, 3], yaw: 0, air: true }, t + 400);
    expect(e.out.some((o) => "msg" in o && o.msg.t === "correct")).toBe(true);
  });

  it("the server keeps one out of the closed parts of the house", () => {
    const cellar = houseNamed("house:big-cellar");
    const { e: flat, t } = seeking();
    const e = new RoomEngine(flat.state, cellar);
    const g = e.hidersInPlay()[0]!;
    g.role = "ghost";
    // Up from the living room: the bedroom above it is closed, though it is within the bounds of the map.
    g.pos = [3, 2.3, 3];
    g.lastMoveAt = t;
    e.message(g.id, { t: "move", pos: [3, 3.2, 3], yaw: 0, air: true }, t + 300);
    expect(g.pos[1]).toBeLessThan(2.6);
  });

  it("takes the first move of a ghost right after the catch, on stairs and in the drain too, and no more than that", () => {
    const catches = [["garden-stairs", [6.72, 0.24, 14.3], [5.8, 0, 14.3]], ["cellar", [13.26, -2.88, 8.5], [12, -2.88, 8.5]]] as const;
    for (const [id, mouse, at] of catches)
      for (const farther of [0, 1]) {
        const map = houseNamed(`house:${id}`);
        const { e: flat, t } = seeking();
        const e = new RoomEngine(flat.state, map);
        const cat = e.seeker()!;
        const [g, other] = e.hidersInPlay();
        cat.pos = [...at];
        g!.pos = [...mouse];
        other!.pos = [...map.mouseSpawns[0]!.pos];
        e.startSwing(cat, Math.PI / 2, t + 1000);
        const hit = t + 1000 + NET.windUpMs;
        g!.lastMoveAt = hit - 30;
        g!.wasCaged = true; // the second catch: no cage any more
        e.advance(hit);
        expect(g!.role).toBe("ghost");
        e.out = [];
        // Its player sends the place of the ghost at once.
        const start = ghostStart(g!.pos, map);
        e.message(g!.id, { t: "move", pos: insideForGhost([start[0] - farther, start[1], start[2]], map), yaw: 0, air: true }, hit + 5);
        expect(corrections(e)).toBe(farther);
        if (!farther) expect(g!.pos).toEqual(start);
      }
  });

  it("a ghost sliding along the closed parts is never pulled back", () => {
    let s = 3;
    const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (const id of ["big-cellar", "long-chute", "attic"]) {
      const map = houseNamed(`house:${id}`);
      const { e: flat, t } = seeking();
      const e = new RoomEngine(flat.state, map);
      const g = e.hidersInPlay()[0]!;
      g.role = "ghost";
      let p: Vec3 = insideForGhost([9, 3.5, 8], map);
      g.pos = p;
      g.lastMoveAt = t;
      e.out = [];
      let v: Vec3 = [0, 0, 0];
      // Full speed every way, 10 moves a second as the client sends them.
      for (let i = 1; i <= 600; i++) {
        if (i % 12 === 1) v = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5].map((x) => x * 40) as Vec3;
        for (let k = 0; k < 0.1 / MOVE.dt - 1e-6; k++) p = stepGhost(p, v, MOVE.dt, map);
        e.message(g.id, { t: "move", pos: p, yaw: 0, air: true }, t + i * 100);
        expect(g.pos).toEqual(p);
      }
      expect(corrections(e)).toBe(0);
    }
  });
});
