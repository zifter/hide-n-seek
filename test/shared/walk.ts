// Test helper: steers a walking body through waypoints with the shared physics.
import { BODY, MOVE, Posture, type BodyDims } from "../../src/shared/constants";
import type { GameMap, Vec3 } from "../../src/shared/map";
import { stepWalker, type WalkerState } from "../../src/shared/physics";

export function settle(map: GameMap, dims: BodyDims, pos: Vec3): WalkerState {
  let s: WalkerState = { pos: [...pos] as Vec3, vy: 0, posture: Posture.standing, onGround: false };
  for (let i = 0; i < 60; i++) s = stepWalker(map, dims, s, { vx: 0, vz: 0, jump: false, crouch: false }, 1 / 60);
  return s;
}

export interface WalkResult {
  ok: boolean;
  state: WalkerState;
  stuckAt?: Vec3;
}

/** Walks through [x, z] waypoints (no jumping). Fails if progress stalls. */
export function walkRoute(
  map: GameMap,
  start: Vec3,
  waypoints: [number, number][],
  opts: { dims?: BodyDims; speed?: number; crouch?: boolean } = {},
): WalkResult {
  const dims = opts.dims ?? BODY.hider;
  const speed = opts.speed ?? MOVE.walkSpeed;
  let s = settle(map, dims, start);
  const dt = 1 / 60;
  for (const [tx, tz] of waypoints) {
    let best = Infinity;
    let stall = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const dx = tx - s.pos[0];
      const dz = tz - s.pos[2];
      const d = Math.hypot(dx, dz);
      if (d < 0.08) break;
      const v = Math.min(speed, d / dt);
      s = stepWalker(map, dims, s, { vx: (dx / d) * v, vz: (dz / d) * v, jump: false, crouch: !!opts.crouch }, dt);
      if (d < best - 0.01) {
        best = d;
        stall = 0;
      } else if (++stall > 120) {
        return { ok: false, state: s, stuckAt: s.pos };
      }
    }
  }
  return { ok: true, state: s };
}
