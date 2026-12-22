import { describe, expect, it } from "vitest";
import { FLAT } from "../../src/shared/maps/flat";
import { emptyInput } from "../../src/client/input/input";
import { ACCEL, JUMP_BUFFER_S, LocalPlayer } from "../../src/client/game/local-player";
import { DISGUISE, MOVE, ROUND } from "../../src/shared/constants";
import { join, newRoom, sent, T0 } from "../engine/helpers";

describe("local player", () => {
  it("keeps a jump pressed on a 120 Hz frame without a fixed step", () => {
    const p = new LocalPlayer("mouse", FLAT.mouseSpawns[0]!, 0);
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

  it("slows down at once when the mouse turns into an object, and does not jump then", () => {
    const p = new LocalPlayer("mouse", [4, 0, 8], Math.PI / 2);
    run(p, 0.3, { moveZ: 1 });
    p.disguised = true;
    run(p, 1 / 60, { moveZ: 1, jump: true });
    expect(p.speed).toBeLessThanOrEqual(MOVE.mouseSpeed * DISGUISE.speedFactor + 1e-6);
    expect(p.body.onGround).toBe(true);
    p.disguised = false;
    run(p, 1 / 60, {});
    expect(p.body.onGround).toBe(true);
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
});
