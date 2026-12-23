import { describe, expect, it } from "vitest";
import { FLAT } from "../../src/shared/maps/flat";
import { emptyInput } from "../../src/client/input/input";
import { Turner } from "../../src/client/game/turner";
import { ACCEL, JUMP_BUFFER_S, LocalPlayer } from "../../src/client/game/local-player";
import { mapWithCage } from "../../src/shared/cage";
import { DISGUISE, MOVE, ROUND } from "../../src/shared/constants";
import { disguisedCollision, propBox, propSources, turnToward } from "../../src/shared/disguise";
import type { Box, Vec3 } from "../../src/shared/geom";
import { rng } from "../../src/worker/bots/brain";
import type { Player } from "../../src/worker/engine";
import { join, newRoom, sent, T0 } from "../engine/helpers";

describe("local player", () => {
  it("keeps a jump pressed on a 120 Hz frame without a fixed step", () => {
    const p = new LocalPlayer("mouse", FLAT.mouseSpawns[0]!.pos, 0);
    p.update(1 / 120, { ...emptyInput(), jump: true }, FLAT);
    p.update(1 / 120, emptyInput(), FLAT);
    expect(p.body.onGround).toBe(false);
    expect(p.body.pos[1]).toBeGreaterThan(0);
  });

  it("does not move a frozen cat", () => {
    const p = new LocalPlayer("cat", FLAT.catSpawn.pos, 0);
    p.frozen = true;
    p.update(0.5, { ...emptyInput(), moveZ: 1, jump: true }, FLAT);
    expect(p.body.pos).toEqual(FLAT.catSpawn.pos);
  });
});

describe("walking has weight (OpenSpec movement-feel)", () => {
  const run = (p: LocalPlayer, seconds: number, input: Partial<ReturnType<typeof emptyInput>>) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) p.update(1 / 60, { ...emptyInput(), ...input }, FLAT);
  };

  it("reaches full speed in about a tenth of a second and stops a little sooner", () => {
    const p = new LocalPlayer("mouse", [4, 0, 8], Math.PI / 2);
    p.update(1 / 60, { ...emptyInput(), moveZ: 1 }, FLAT);
    expect(p.speed).toBeGreaterThan(0.3);
    expect(p.speed).toBeLessThan(1);
    run(p, MOVE.mouseSpeed / ACCEL.start, { moveZ: 1 });
    expect(p.speed).toBeCloseTo(MOVE.mouseSpeed, 5);
    run(p, 0.05, {});
    expect(p.speed).toBeGreaterThan(0);
    run(p, 0.05, {});
    expect(p.speed).toBe(0);
  });

  it("is never faster than the speed limit, however the direction changes", () => {
    const p = new LocalPlayer("cat", [4, 0, 8], 0);
    for (let i = 0; i < 300; i++) {
      p.update(1 / 60, { ...emptyInput(), moveZ: i % 14 < 7 ? 1 : -0.7, moveX: i % 14 < 7 ? 0 : 0.7, lookYaw: 0.2, jump: i % 20 === 0 }, FLAT);
      expect(p.speed).toBeLessThanOrEqual(MOVE.catSpeed + 1e-6);
    }
  });

  it("slows down at once when the mouse turns into an object", () => {
    const p = new LocalPlayer("mouse", [4, 0, 8], Math.PI / 2);
    run(p, 0.3, { moveZ: 1 });
    p.disguised = true;
    run(p, 1 / 60, { moveZ: 1 });
    expect(p.speed).toBeLessThanOrEqual(MOVE.mouseSpeed * DISGUISE.speedFactor + 1e-6);
  });

  it("an object jumps as high as a mouse, with a little more speed in the air than on the ground", () => {
    const top = (disguised: boolean) => {
      const p = new LocalPlayer("mouse", [4, 0, 8], Math.PI / 2);
      p.disguised = disguised;
      run(p, 0.3, { moveZ: 1 });
      const ground = p.speed;
      let [high, air] = [0, 0];
      run(p, 1 / 60, { moveZ: 1, jump: true });
      while (!p.body.onGround) {
        high = Math.max(high, p.body.pos[1]);
        air = Math.max(air, p.speed);
        run(p, 1 / 60, { moveZ: 1 });
      }
      run(p, 1 / 60, { moveZ: 1 });
      return { high, ground, air, after: p.speed };
    };
    const it = top(true);
    expect(it.high).toBe(top(false).high);
    expect(it.ground).toBeCloseTo(MOVE.mouseSpeed * DISGUISE.speedFactor, 5);
    expect(it.air).toBeCloseTo(MOVE.mouseSpeed * DISGUISE.airFactor, 5);
    expect(it.after).toBeCloseTo(it.ground, 5);
  });

  it("a jump pressed just before landing counts, an earlier one in the air does nothing", () => {
    for (const [before, jumps] of [[JUMP_BUFFER_S - 0.03, true], [JUMP_BUFFER_S + 0.05, false]] as const) {
      const p = new LocalPlayer("mouse", [4, 0, 8], 0);
      run(p, 1 / 60, { jump: true });
      let air = 0;
      const q = new LocalPlayer("mouse", [4, 0, 8], 0);
      run(q, 1 / 60, { jump: true });
      while (!q.body.onGround) run(q, 1 / 60, {}), air++;
      run(p, air / 60 - before, {});
      run(p, 1 / 60, { jump: true });
      run(p, before + 0.1, {});
      expect(!p.body.onGround, `${before} s before landing`).toBe(jumps);
    }
  });
});

describe("a jump off the chair at 30 fps", () => {
  it("counts for every moment of one tap within the buffer", () => {
    // Walks off the kitchen chair; the landing comes on the first of the two steps of a frame.
    const fall = (tapAt: number | null) => {
      const p = new LocalPlayer("mouse", [9.6, 0.46, 2.5], 0);
      let landedOn = 0;
      for (let i = 1; i <= 16; i++) {
        p.update(1 / 30, { ...emptyInput(), moveZ: -1, jump: i === tapAt }, FLAT);
        if (p.landed !== null) landedOn = i;
        else if (landedOn) return { landedOn, jumped: !p.body.onGround };
      }
      return { landedOn, jumped: false };
    };
    const { landedOn, jumped } = fall(null);
    expect(jumped).toBe(false);
    for (const before of [1, 2, 3]) expect(fall(landedOn - before).jumped, `tapped ${before} frames before landing`).toBe(true);
    expect(fall(landedOn - 6).jumped).toBe(false);
  });
});

describe("the server accepts what the player feels", () => {
  /** Hammering Space on the run: no correction at any frame rate, whatever the upload's phase. */
  for (const fps of [30, 60, 144])
    it(`jump after jump at ${fps} fps`, () => {
      for (let phase = 0; phase < 6; phase++) {
        const e = newRoom();
        const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
        join(e, "c2", "B", 2);
        e.message(a, { t: "start" }, T0);
        const start = T0 + ROUND.hidingMs;
        e.advance(start);
        const me = e.hidersInPlay()[0]!;
        const p = new LocalPlayer("mouse", me.pos, 0);
        e.out = [];
        let last = start + phase * 16;
        let hops = 0;
        let wasGround = true;
        for (let i = 1; i < fps * 6; i++) {
          const now = start + (i * 1000) / fps;
          p.update(1 / fps, { ...emptyInput(), moveZ: 1, lookYaw: 0.03, jump: i > fps / 3 && i % Math.round(fps / 11) === 0 }, FLAT);
          if (wasGround && !p.body.onGround) hops++;
          wasGround = p.body.onGround;
          // As the session uploads: every 100 ms, and at once on a landing.
          if (now - last < MOVE.uploadIntervalMs && p.landed === null) continue;
          last = now;
          e.message(me.id, { t: "move", pos: [...p.body.pos], yaw: p.yaw, air: !p.body.onGround }, now);
          expect(sent(e, me.conn!).filter((m) => m.t === "correct"), `phase ${phase} at ${(now - start) / 1000} s`).toEqual([]);
        }
        expect(hops).toBeGreaterThan(6);
      }
    });

  it("every object hopping and turning about among the others: no correction, never inside one, and up on the furniture", () => {
    const MAP = mapWithCage(FLAT, true); // as the room has it
    const spots: Vec3[] = [[3.4, 0, 2.6], [7, 0, 2.6], [8.5, 0, 3], [5, 0, 8]];
    const boxes = [...propSources(MAP)].map(([slot, s]) => propBox(MAP, { slot, pos: s.placement.pos, turn: 0 })!);
    const overlap = (a: Box, b: Box) => [0, 1, 2].every((i) => a.min[i]! < b.max[i]! - 1e-6 && a.max[i]! > b.min[i]! + 1e-6);
    let hops = 0;
    let highest = 0;
    const angles = new Set<number>();
    const kinds = new Map([...propSources(MAP)].map(([slot, s]) => [s.kind, slot]));
    for (const slot of kinds.values())
      for (const [n, spot] of spots.entries()) {
        const e = newRoom();
        for (let i = 0; i < 3; i++) join(e, `c${i}`, `P${i}`, i, T0, i === 0 ? { ticket: "ticket" } : {});
        e.message(e.players[0]!.id, { t: "start" }, T0);
        const start = T0 + ROUND.hidingMs;
        e.advance(start);
        const [me, other] = e.hidersInPlay() as [Player, Player];
        const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], groundAt: start, lastMoveAt: start, air: false, budget: 0, mask: { slot, seed: 1, tail: 0, turn: 0, since: start } });
        const rival: Vec3 = [spot[0] + 0.7, 0, spot[2]];
        put(me, spot);
        put(other, rival);
        const others = [{ slot, pos: rival, turn: 0 }];
        const turner = new Turner();
        const all = [...boxes, propBox(MAP, { slot, pos: rival, turn: 0 })!];
        const p = new LocalPlayer("mouse", spot, Math.PI / 2);
        p.disguised = true;
        const random = rng(n * 31 + slot.length);
        e.out = [];
        let last = start;
        let turn = 0;
        for (let i = 1; i < 60 * 40; i++) {
          const now = start + (i * 1000) / 60;
          if (i % 40 === 0) turn = (random() - 0.5) * 0.12;
          const was = p.body.onGround;
          // Held for a while one way or the other, with a spin of the wheel now and then.
          const held = [0, 1, 0, -1][Math.floor(i / 50) % 4]!;
          turner.update(1 / 60, held, random() < 0.02 ? (random() - 0.5) * 3 : 0, (to) => turnToward(MAP, { slot, pos: p.body.pos, turn: turner.turn }, to, others));
          angles.add(Math.round(turner.turn * 4));
          const map = disguisedCollision(MAP, { slot, turn: turner.turn }, others);
          p.update(1 / 60, { ...emptyInput(), moveZ: 1, lookYaw: turn, jump: random() < 0.05 }, map);
          if (was && !p.body.onGround) hops++;
          if (p.body.onGround) highest = Math.max(highest, p.body.pos[1]);
          const mine = propBox(MAP, { slot, pos: p.body.pos, turn: turner.turn })!;
          expect(all.some((b) => overlap(mine, b)), `${slot} at ${p.body.pos}`).toBe(false);
          if (now - last < MOVE.uploadIntervalMs && p.landed === null) continue;
          last = now;
          e.message(me.id, { t: "move", pos: [...p.body.pos], yaw: p.yaw, air: !p.body.onGround, turn: turner.turn }, now);
          expect(sent(e, me.conn!).filter((m) => m.t === "correct"), `${slot} at ${p.body.pos}, ${(now - start) / 1000} s`).toEqual([]);
        }
        expect(me.mask).not.toBeNull();
      }
    expect(angles.size).toBeGreaterThan(20);
    expect(hops).toBeGreaterThan(300);
    expect(highest).toBeGreaterThan(0.4);
  });
});

describe("late uploads", () => {
  /** Seeded lateness of each message, ms; messages keep their order. */
  const late = (seed: number, most: number) => {
    let x = seed * 7919;
    return () => ((x = (x * 48271) % 2147483647) / 2147483647) ** 2 * most;
  };
  const match = () => {
    const e = newRoom();
    const a = join(e, "c1", "A", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "B", 2);
    e.message(a, { t: "start" }, T0);
    e.advance(T0 + ROUND.hidingMs);
    const me = e.hidersInPlay()[0]!;
    e.out = [];
    return { e, me, start: T0 + ROUND.hidingMs };
  };

  it("up to 200 ms late, jumps on the run are not corrected", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { e, me, start } = match();
      const p = new LocalPlayer("mouse", me.pos, 0);
      const wait = late(seed, 200);
      let last = start + seed * 4;
      let arrival = start;
      for (let i = 1; i < 60 * 6; i++) {
        const now = start + (i * 1000) / 60;
        p.update(1 / 60, { ...emptyInput(), moveZ: 1, lookYaw: 0.03, jump: i % 50 === 20 || (i > 200 && i % 5 === 0) }, FLAT);
        if (now - last < MOVE.uploadIntervalMs && p.landed === null) continue;
        last = now;
        arrival = Math.max(arrival, now + 20 + wait());
        e.message(me.id, { t: "move", pos: [...p.body.pos], yaw: p.yaw, air: !p.body.onGround }, arrival);
        expect(sent(e, me.conn!).filter((m) => m.t === "correct"), `seed ${seed} at ${(now - start) / 1000} s`).toEqual([]);
      }
    }
  });

  it("nobody hangs in the air: at the top of a jump the server soon says no", () => {
    const { e, me, start } = match();
    const [x, y, z] = me.pos;
    const v = MOVE.jumpSpeed;
    let refused: number | null = null;
    for (let t = 0.1; t < 1.4 && refused === null; t += 0.1) {
      const h = t < v / MOVE.gravity ? v * t - (MOVE.gravity * t * t) / 2 : (v * v) / (2 * MOVE.gravity);
      e.message(me.id, { t: "move", pos: [x, y + h, z], yaw: 0, air: true }, start + 1000 + t * 1000);
      if (sent(e, me.conn!).some((m) => m.t === "correct")) refused = t;
    }
    expect(refused).not.toBeNull();
    expect(refused!).toBeLessThan(0.75);
  });

  it("an honest player is never corrected: random runs, jumps and disguises all over the flat, up to 200 ms late", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { e, me, start } = match();
      const rnd = late(seed + 100, 1);
      const spots = [...FLAT.mouseSpawns.map((s) => s.pos), ...FLAT.waypoints.map((w) => w.pos)];
      const at = spots[Math.floor(rnd() * spots.length)]!;
      const kind = seed % 4 === 0 ? "cat" : "mouse";
      const who = kind === "cat" ? e.seeker()! : me;
      if (kind === "mouse") who.pos = [...at];
      who.groundY = who.pos[1];
      const p = new LocalPlayer(kind, who.pos, rnd() * 6);
      const fps = [30, 60, 144][seed % 3]!;
      const wait = late(seed, 200);
      let last = start + seed * 4;
      let arrival = start;
      let turn = 0;
      if (kind === "mouse" && seed % 3 === 0) e.setMask(who, true, start);
      e.out = [];
      for (let i = 1; i < fps * 12; i++) {
        const now = start + (i * 1000) / fps;
        if (i % Math.round(fps / 2) === 0) turn = (rnd() - 0.3) * 6;
        p.disguised = !!who.mask;
        p.update(1 / fps, { ...emptyInput(), moveZ: 1, moveX: turn > 1.5 ? 1 : 0, lookYaw: turn / fps, jump: rnd() < 3 / fps }, e.collisionFor(who));
        if (now - last < MOVE.uploadIntervalMs && p.landed === null) continue;
        last = now;
        arrival = Math.max(arrival, now + 20 + wait());
        e.message(who.id, { t: "move", pos: [...p.body.pos], yaw: p.yaw, air: !p.body.onGround }, arrival);
        expect(sent(e, who.conn!).filter((m) => m.t === "correct"), `${kind} ${seed} at ${(now - start) / 1000} s, ${p.body.pos}`).toEqual([]);
      }
    }
  });

  it("a step onto a book and a jump between two uploads are not corrected", () => {
    const { e, me, start } = match();
    me.pos = [1.23, 0, 5.45];
    const p = new LocalPlayer("mouse", me.pos, 0);
    let top = 0;
    for (let i = 1; i <= 60; i++) {
      p.update(1 / 60, { ...emptyInput(), moveX: -1, jump: i === 4 }, FLAT);
      top = Math.max(top, p.body.pos[1]);
      if (i % 6 === 0 || p.landed !== null) e.message(me.id, { t: "move", pos: [...p.body.pos], yaw: 0, air: !p.body.onGround }, start + 1000 + (i * 1000) / 60);
    }
    expect(top).toBeGreaterThan(0.74);
    expect(sent(e, me.conn!).filter((m) => m.t === "correct")).toEqual([]);
  });

  it("nobody rises twice in one jump", () => {
    const { e, me, start } = match();
    me.pos = [5.95, 0, 0.6];
    const answers = [0.385, 0.62, 0.45, 0.2, 0.68, 0.65].map((y, i) => {
      e.message(me.id, { t: "move", pos: [5.95 - 0.3 * (i + 1), y, 0.6], yaw: 0, air: i < 5 }, start + 1100 + i * 100);
      return sent(e, me.conn!).filter((m) => m.t === "correct").length;
    });
    expect(answers.slice(0, 5)).toEqual([0, 0, 0, 0, 1]);
    expect(answers[5]).toBe(2);
  });

  it("an object that hangs in the air beside a ledge is told to fall, like a mouse", () => {
    const { e, me, start } = match();
    me.pos = [4.4, 0.65, 0.6];
    me.groundY = 0.65;
    me.charges = 1;
    e.setMask(me, true, start);
    expect(me.mask).not.toBeNull();
    e.out = [];
    let refused: number | null = null;
    for (let i = 1; i <= 14 && refused === null; i++) {
      e.message(me.id, { t: "move", pos: [4.4 + 0.12 * i, i < 2 ? 0.65 : 0.64, 0.6], yaw: 0, air: i >= 2 }, start + 1000 + i * 100);
      if (sent(e, me.conn!).some((m) => m.t === "correct")) refused = i * 100;
    }
    expect(refused).not.toBeNull();
    expect(refused!).toBeLessThanOrEqual(1100);
  });
});
