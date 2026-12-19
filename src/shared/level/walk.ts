// Scripted movement along one nav move with the shared physics. The validator walks every move
// with it (add-solo-bots D4, redesign-house-level D3), and the bots steer with the same
// controller, so a move that passes CI is a move a bot can do.
import { BODY, CHEESE, MOVE, Posture, type BodyDims } from "../constants";
import type { Box, GameMap, Vec3 } from "../map";
import { stepWalker, type WalkerState } from "../physics";
import type { Body, Move } from "./types";

/**
 * Physics substep for the validator and the bots: 1/30 s, the slowest client frame the game
 * supports. Pilot finding: the 50 ms substep proposed in add-solo-bots D2 loses about 0.1 m of jump
 * height (semi-implicit Euler) and cannot reach a 0.9 m counter that clients at 30-60 fps reach.
 */
export const STEP_DT = 1 / 30;
/** A move must finish within this time (D4). */
export const MOVE_TIMEOUT_S = 3;
export const ARRIVE_XZ = 0.2;
export const ARRIVE_Y = 0.15;

export function dimsOf(body: Body): BodyDims {
  return body === "mouse" ? BODY.hider : BODY.seeker;
}

export interface SteerOptions {
  move: Move;
  carrier?: boolean;
  /** Speed multiplier (disguised movement). */
  speedFactor?: number;
}

export interface SteerResult {
  state: WalkerState;
  /** True when the controller pressed jump this step. */
  jumped: boolean;
}

/** Controller memory between steps (one per walking body). */
export interface SteerMemory {
  /** Jump under an overhang: hold the horizontal input until the body nears its apex. */
  holdForward: boolean;
}

export const newSteerMemory = (): SteerMemory => ({ holdForward: false });

function speedFor(o: SteerOptions, crouch: boolean): number {
  const base = crouch ? MOVE.crouchSpeed : MOVE.walkSpeed;
  return base * (o.carrier ? CHEESE.carrySpeedFactor : 1) * (o.speedFactor ?? 1);
}

export function arrived(s: WalkerState, target: Vec3): boolean {
  return Math.hypot(target[0] - s.pos[0], target[2] - s.pos[2]) <= ARRIVE_XZ && Math.abs(target[1] - s.pos[1]) <= ARRIVE_Y && s.onGround;
}

/**
 * One controller step toward `target`: walk straight at it, crouch on crouch moves, and jump
 * when the walk is blocked or the target is higher than a step (jump moves only; carriers never
 * jump). Deterministic.
 */
type JumpPolicy = "forward" | "hold";

/** Simulates a jump started now; returns where the body lands (or null if it does not land soon). */
function simulateJump(map: Pick<GameMap, "boxes" | "bounds" | "grid">, dims: BodyDims, s: WalkerState, vx: number, vz: number, policy: JumpPolicy, dt: number, extra?: readonly Box[]): WalkerState | null {
  const opts = extra ? { extra } : {};
  let st = stepWalker(map, dims, s, { vx: policy === "hold" ? 0 : vx, vz: policy === "hold" ? 0 : vz, jump: true, crouch: false }, dt, opts);
  let hold = policy === "hold";
  for (let i = 0; i < 40; i++) {
    if (st.onGround) return st;
    if (hold && st.vy <= 0.4) hold = false;
    st = stepWalker(map, dims, st, { vx: hold ? 0 : vx, vz: hold ? 0 : vz, jump: false, crouch: false }, dt, opts);
  }
  return null;
}

export function steerStep(
  map: Pick<GameMap, "boxes" | "bounds" | "grid">,
  dims: BodyDims,
  s: WalkerState,
  target: Vec3,
  o: SteerOptions,
  mem: SteerMemory = newSteerMemory(),
  dt = STEP_DT,
  extra?: readonly Box[],
): SteerResult {
  const dx = target[0] - s.pos[0];
  const dz = target[2] - s.pos[2];
  const dist = Math.hypot(dx, dz);
  const crouch = o.move === "crouch" || (s.posture === Posture.crouching && o.move !== "jump");
  const speed = speedFor(o, crouch);
  const v = dist > 1e-6 ? Math.min(speed, dist / dt) : 0;
  let vx = dist > 1e-6 ? (dx / dist) * v : 0;
  let vz = dist > 1e-6 ? (dz / dist) * v : 0;
  const opts = extra ? { extra } : {};
  if (s.onGround) mem.holdForward = false;
  if (mem.holdForward && s.vy > 0.4) {
    vx = 0;
    vz = 0;
  } else mem.holdForward = false;
  const walk = stepWalker(map, dims, s, { vx, vz, jump: false, crouch }, dt, opts);
  const canJump = o.move === "jump" && !o.carrier && s.onGround;
  const higher = target[1] > s.pos[1] + MOVE.stepUp - 0.02;
  if (!canJump || !higher) return { state: walk, jumped: false };
  // Look ahead: jump now if a jump (pressing forward, or straight up first under an overhang)
  // lands on a higher surface no higher than the target and closer to it.
  const fullV = speed;
  const fvx = dist > 1e-6 ? (dx / dist) * fullV : 0;
  const fvz = dist > 1e-6 ? (dz / dist) * fullV : 0;
  for (const policy of ["forward", "hold"] as const) {
    const land = simulateJump(map, dims, s, fvx, fvz, policy, dt, extra);
    if (!land) continue;
    const up = land.pos[1] > s.pos[1] + 0.2 && land.pos[1] <= target[1] + 0.05;
    const closer = Math.hypot(target[0] - land.pos[0], target[2] - land.pos[2]) <= dist + 0.05;
    if (up && closer) {
      mem.holdForward = policy === "hold";
      const j = policy === "hold" ? { vx: 0, vz: 0 } : { vx: fvx, vz: fvz };
      return { state: stepWalker(map, dims, s, { ...j, jump: true, crouch: false }, dt, opts), jumped: true };
    }
  }
  return { state: walk, jumped: false };
}

export interface MoveRun {
  ok: boolean;
  seconds: number;
  /** Positions every step (for the art gap check and debugging). */
  trace: Vec3[];
  end: Vec3;
  jumps: number;
}

/** Settles a body dropped at `pos` onto the surface under it. */
export function settle(map: Pick<GameMap, "boxes" | "bounds" | "grid">, dims: BodyDims, pos: Vec3, crouch = false): WalkerState {
  let s: WalkerState = { pos: [pos[0], pos[1] + 0.01, pos[2]], vy: 0, posture: crouch ? Posture.crouching : Posture.standing, onGround: false };
  for (let i = 0; i < 20 && !s.onGround; i++) s = stepWalker(map, dims, s, { vx: 0, vz: 0, jump: false, crouch }, STEP_DT);
  return s;
}

/** Walks one nav move with the shared physics and the scripted controller. */
export function runMove(map: Pick<GameMap, "boxes" | "bounds" | "grid">, body: Body, from: Vec3, to: Vec3, o: SteerOptions, timeoutS = MOVE_TIMEOUT_S): MoveRun {
  const dims = dimsOf(body);
  let s = settle(map, dims, from, o.move === "crouch");
  const trace: Vec3[] = [[...s.pos] as Vec3];
  let jumps = 0;
  const mem = newSteerMemory();
  const steps = Math.round(timeoutS / STEP_DT);
  for (let i = 0; i < steps; i++) {
    if (arrived(s, to)) return { ok: true, seconds: i * STEP_DT, trace, end: s.pos, jumps };
    const r = steerStep(map, dims, s, to, o, mem);
    if (r.jumped) jumps++;
    s = r.state;
    trace.push([...s.pos] as Vec3);
  }
  return { ok: arrived(s, to), seconds: timeoutS, trace, end: s.pos, jumps };
}
