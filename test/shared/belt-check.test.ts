// The server's belt credit (add-halt-s-tier D6), tested on shared-walker traces: a client walker
// stepped at 30, 60 or 120 Hz uploads through the real client throttle, and each upload is checked
// with the room's own check (credit from the belt state of the previous accepted position).
import { describe, expect, it } from "vitest";
import { BODY, MOVE, Posture } from "../../src/shared/constants";
import { HOUSE, type Box, type GameMap, type Vec3 } from "../../src/shared/map";
import { beltRestPoint, checkWalkerMove, nextBeltState, standsOnSomething, type BeltState } from "../../src/shared/movement";
import { moveKey, Uploader } from "../../src/client/net/upload";
import { stepWalker, type WalkerState } from "../../src/shared/physics";
import { compileLevel } from "../../src/shared/level/compile";
import { HALT } from "../../src/shared/level/halt";

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, vel?: [number, number]): Box => ({ tag: "furniture", min: [x0, y0, z0], max: [x1, y1, z1], ...(vel ? { vel } : {}) });
// The halt's belt: 6 m x 0.6 m at 0.25 m, 0.8 m/s west, on a floor.
const beltMap: GameMap = { ...HOUSE, bounds: { min: [-10, -0.5, -10], max: [10, 6, 10] }, boxes: [box(-10, -0.2, -10, 10, 0, 10), box(-3, 0, -0.3, 3, 0.25, 0.3, [-0.8, 0])] };
const R = BODY.hider.radius;

interface Server {
  pos: Vec3;
  at: number;
  tol: number;
  belt?: BeltState;
  corrections: number;
}

/**
 * Runs a client walker at `fps` frames per second with one input per frame. Uploads are decided by
 * the real client throttle (`Uploader`, 100 ms, only on change), primed by an upload at t = 0, so
 * the run starts right after a regular upload. `flush` (default on, as the real client since the
 * review of PR #24): the client uploads at once on the frame it boards a belt. Every upload is
 * checked with the room's own `checkWalkerMove`; `lost` drops uploads by their number.
 */
function trace(start: WalkerState, input: (frame: number) => { vx: number; vz?: number; jump?: boolean }, frames: number, opts: { tol?: number; maxSpeed?: number; fps?: number; lost?: (upload: number) => boolean; flush?: boolean; map?: GameMap } = {}): { server: Server; client: WalkerState } {
  const map = opts.map ?? beltMap;
  const frameMs = 1000 / (opts.fps ?? 30);
  let s = start;
  const server: Server = { pos: [...start.pos] as Vec3, at: 0, tol: opts.tol ?? MOVE.tolerance, corrections: 0 };
  server.belt = nextBeltState(map, undefined, 0, server.pos, 0, R);
  const uploader = new Uploader();
  uploader.shouldSend(0, moveKey(s.pos, 0, 0, s.posture));
  let upload = 0;
  let carried = !!s.carry;
  for (let f = 1; f <= frames; f++) {
    const i = input(f);
    s = stepWalker(map, BODY.hider, s, { vx: i.vx, vz: i.vz ?? 0, jump: !!i.jump }, frameMs / 1000);
    const now = f * frameMs;
    if ((opts.flush ?? true) && !!s.carry && !carried) uploader.force();
    carried = !!s.carry;
    if (!uploader.shouldSend(now, moveKey(s.pos, 0, 0, s.posture))) continue;
    upload++;
    if (opts.lost?.(upload)) continue;
    const v = checkWalkerMove(map, server, s.pos, now, { maxSpeed: opts.maxSpeed ?? MOVE.walkSpeed, r: R });
    if (!v.ok) {
      server.corrections++;
      s = { pos: [...server.pos] as Vec3, vy: 0, posture: Posture.standing, onGround: true };
      server.at = now;
      continue;
    }
    server.belt = v.belt;
    server.pos = [...s.pos] as Vec3;
    server.at = now;
    server.tol = v.budget;
  }
  return { server, client: s };
}

const at = (x: number, y: number, z: number): WalkerState => ({ pos: [x, y, z], vy: 0, posture: Posture.standing, onGround: true });

describe("belt credit on the server", () => {
  it("accepts a full-speed run west along the belt with a jump, a landing and a second jump", () => {
    const r = trace(at(2.8, 0.25, 0), (f) => ({ vx: -MOVE.walkSpeed, jump: f === 6 || f === 30 }), 45);
    expect(r.server.corrections).toBe(0);
  });

  it("accepts the same run with the movement tolerance used up (1 cm left)", () => {
    // Exactly 0 m fails a full-speed run on the plain floor too (float noise at the speed limit), so
    // "used up" is 1 cm: the belt run needs no more than a floor run does.
    const floor = trace(at(5, 0, 3), () => ({ vx: -MOVE.walkSpeed }), 45, { tol: 0.01 });
    expect(floor.server.corrections).toBe(0);
    const r = trace(at(2.8, 0.25, 0), (f) => ({ vx: -MOVE.walkSpeed, jump: f === 6 || f === 30 }), 45, { tol: 0.01 });
    expect(r.server.corrections).toBe(0);
  });

  it("accepts standing still on the belt, stepping on and stepping off", () => {
    expect(trace(at(2, 0.25, 0), () => ({ vx: 0 }), 60).server.corrections).toBe(0);
    // From the floor east of the belt, walk west onto it and ride; then off the north side.
    const on = trace(at(4, 0, 0), () => ({ vx: -MOVE.walkSpeed }), 30);
    expect(on.server.corrections).toBe(0);
    expect(on.server.belt?.state).toBe("on");
    const off = trace(at(0, 0.25, 0), () => ({ vx: 0, vz: MOVE.walkSpeed }), 20);
    expect(off.server.corrections).toBe(0);
    expect(off.server.belt).toBeUndefined();
  });

  it("accepts a jump off the belt onto the floor", () => {
    const r = trace(at(-2.6, 0.25, 0), (f) => ({ vx: -MOVE.walkSpeed, jump: f === 3 }), 30);
    expect(r.server.corrections).toBe(0);
    expect(r.client.pos[1]).toBeCloseTo(0, 3);
    expect(r.server.belt).toBeUndefined();
  });

  it("accepts a curved path across the belt's end", () => {
    const r = trace(at(4, 0, -1.5), (f) => ({ vx: -MOVE.walkSpeed * Math.cos(f / 12), vz: MOVE.walkSpeed * Math.sin(f / 12) }), 45);
    expect(r.server.corrections).toBe(0);
  });

  it("gives no credit to a walker that was never on the belt", () => {
    // Off the belt at both ends: claiming belt speed on the floor is corrected.
    const cheat = trace(at(0, 0, 3), () => ({ vx: -(MOVE.walkSpeed + 0.8) }), 30);
    expect(cheat.server.corrections).toBeGreaterThan(0);
    // Walking across the belt from side to side is fine at normal speed.
    expect(trace(at(0, 0, -1.5), () => ({ vx: 0, vz: MOVE.walkSpeed }), 30).server.corrections).toBe(0);
  });

  it("bounds the loss when a 500 ms gap hides the boarding", () => {
    // Uploads 2-6 are lost while the walker steps onto the belt and rides west.
    const r = trace(at(3.6, 0, 0), () => ({ vx: -MOVE.walkSpeed }), 45, { lost: (u) => u >= 2 && u <= 6 });
    expect(r.server.corrections).toBeLessThanOrEqual(1);
  });

  it("ends a launch when the walker lands or after the launch time", () => {
    const launched: BeltState = { state: "launched", vel: [-0.8, 0], since: 0 };
    expect(nextBeltState(beltMap, launched, 0, [0, 0.9, 1], 500, R)?.state).toBe("launched");
    expect(nextBeltState(beltMap, launched, 0, [0, 0.9, 1], 1300, R)).toBeUndefined();
    expect(nextBeltState(beltMap, launched, 0, [0, 0, 1], 500, R)).toBeUndefined();
    expect(standsOnSomething(beltMap, [0, 0, 1], R)).toBe(true);
  });

  it("rests a dropped item 0.3 m past the belt's west end, on the floor", () => {
    expect(beltRestPoint(beltMap, [1, 0.25, 0.1])).toEqual([-3.3, 0, 0.1]);
    expect(beltRestPoint(beltMap, [1, 0, 1])).toBeNull();
  });

  it("accepts boarding from the floor and jumping before the next upload, with the boarding flush (review of PR #24)", () => {
    // Astra's case on the compiled tier S: from the floor east of the belt, run west at full speed,
    // jump on frame 3 from the belt's east end; the first regular upload is already airborne.
    const halt = compileLevel(HALT, "S");
    const run = (flush: boolean) => trace(at(16.65, 0, 13.2), (f) => ({ vx: -MOVE.walkSpeed, jump: f === 3 }), 30, { flush, map: halt });
    expect(run(true).server.corrections).toBe(0);
    // Without the flush the server never saw the walker on the belt: the crossing earns no credit
    // and the move is corrected (the no-credit rule for unseen crossings is kept).
    expect(run(false).server.corrections).toBeGreaterThan(0);
  });

  for (const fps of [30, 60, 120]) {
    it(`accepts boarding right after a regular upload and jumping on frame 3 at ${fps} Hz with depleted tolerance (re-review of PR #24)`, () => {
      // Astra's cases: from the floor just east of the belt's top on the compiled tier S, run west at
      // full speed; the boarding upload comes a frame after the regular one.
      const halt = compileLevel(HALT, "S");
      for (const x of [16.65, 16.67, 16.68]) {
        const r = trace(at(x, 0, 13.2), (f) => ({ vx: -MOVE.walkSpeed, jump: f === 3 }), fps, { fps, tol: 0.01, map: halt });
        expect(r.server.corrections, `x ${x}`).toBe(0);
      }
    });

    it(`gives no credit for belt speed off the belt at ${fps} Hz`, () => {
      expect(trace(at(0, 0, 3), () => ({ vx: -(MOVE.walkSpeed + 0.8) }), fps, { fps }).server.corrections).toBeGreaterThan(0);
    });
  }

  it("does not let a step-up excuse a rise beyond one step", () => {
    // A 0.6 m rise onto a standing surface within 10 ms is still a vertical violation.
    const steps: GameMap = { ...beltMap, boxes: [...beltMap.boxes, box(4, 0, -1, 5, 0.6, 1)] };
    const v = checkWalkerMove(steps, { pos: [3.7, 0, 0], at: 0, tol: 0.01 }, [4.2, 0.6, 0], 10, { maxSpeed: MOVE.walkSpeed, r: R });
    expect(v.ok).toBe(false);
  });

  it("starts credit at the release of a hold", () => {
    // Held for 4 s with no upload: a 1.5 m move 1 ms after release is not covered by held time.
    const v = checkWalkerMove(beltMap, { pos: [0, 0, 3], at: 0, tol: MOVE.tolerance }, [1.5, 0, 3], 4001, { maxSpeed: MOVE.walkSpeed, r: R, heldUntil: 4000 });
    expect(v.ok).toBe(false);
    const ok = checkWalkerMove(beltMap, { pos: [0, 0, 3], at: 0, tol: MOVE.tolerance }, [0.4, 0, 3], 4100, { maxSpeed: MOVE.walkSpeed, r: R, heldUntil: 4000 });
    expect(ok.ok).toBe(true);
  });
});
