// The cat's echo (spec echolocation): a wave that spreads from the cat through walls and floors. The server tells what it
// reached; the clients only draw and play it.
import { ECHO } from "./constants";
import type { Vec3 } from "./geom";

/** A wave: where it began, and when, server ms. */
export interface EchoWave {
  pos: Vec3;
  at: number;
}

/**
 * What the wave has just reached, for the cat alone. A mouse shows as it is; one in disguise only as the middle of a blurred
 * spot, which is never where it really is. With nothing in it: the wave is over and has reached nobody.
 */
export interface EchoFound {
  at: number;
  mice: { pos: Vec3; yaw: number }[];
  spots: Vec3[];
}

/** How far the front of the wave is from its beginning, m: 0 before it, and the full radius once it is over. */
export function echoFront(w: EchoWave, now: number): number {
  return Math.max(0, Math.min(1, (now - w.at) / ECHO.waveMs)) * ECHO.radius;
}

/**
 * How clear the cat sees what the wave reached `ms` ago, 1 to 0. A bot cat is given it for just as long
 * (worker/echo.ts).
 */
export function echoStrength(ms: number): number {
  if (ms < 0 || ms >= ECHO.showMs) return 0;
  const k = Math.max(0, (ms - ECHO.clearMs) / (ECHO.showMs - ECHO.clearMs));
  return 1 - k * k;
}

/** How far a place is from where the wave began, m: straight through whatever is between. */
export const echoWay = (w: EchoWave, p: Vec3): number => Math.hypot(p[0] - w.pos[0], p[1] - w.pos[1], p[2] - w.pos[2]);

/** The middle of the blurred spot for an object at `p`, by three random numbers of 0..1: `p` is always inside the spot. */
export function blurred(p: Vec3, [a, b, c]: readonly [number, number, number]): Vec3 {
  const turn = a * Math.PI * 2;
  const off = Math.sqrt(b) * ECHO.shift;
  return [p[0] + Math.sin(turn) * off, p[1] + (c * 2 - 1) * ECHO.shiftUp, p[2] + Math.cos(turn) * off];
}
