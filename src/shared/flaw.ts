// The disguise flaw schedule (hider-disguise; add-solo-bots D3), shared by the client, which
// animates the wobble, and the bots' percept builder, which may notice it. Wobbles sit in 5 s slots
// with a seeded jitter of +-1 s, so consecutive wobbles are 3-7 s apart. The seed is a per-disguise
// random value sent with the disguise, never the player id.
import { DISGUISE } from "./constants";
import { mulberry32 } from "./rng";

const MID = (DISGUISE.wobbleMinIntervalMs + DISGUISE.wobbleMaxIntervalMs) / 2;
const JITTER = (DISGUISE.wobbleMaxIntervalMs - DISGUISE.wobbleMinIntervalMs) / 4;

export interface FlawWindow {
  /** Unique per disguise and window: seed and start. */
  id: string;
  start: number;
  end: number;
}

function startOf(seed: number, k: number): number {
  return k * MID + (mulberry32((seed ^ k) >>> 0)() * 2 - 1) * JITTER;
}

/** Wobble windows (150 ms) that overlap [fromMs, toMs]. */
export function wobbleWindows(seed: number, fromMs: number, toMs: number): FlawWindow[] {
  const out: FlawWindow[] = [];
  for (let k = Math.floor((fromMs - JITTER - DISGUISE.wobbleMs) / MID); k <= Math.ceil((toMs + JITTER) / MID); k++) {
    const start = startOf(seed, k);
    const end = start + DISGUISE.wobbleMs;
    if (end >= fromMs && start <= toMs) out.push({ id: `${seed}:${Math.round(start)}`, start, end });
  }
  return out;
}

/** Wobble tilt in radians at a server time. */
export function wobbleTilt(seed: number, serverNow: number): number {
  for (const w of wobbleWindows(seed, serverNow, serverNow)) {
    const dt = serverNow - w.start;
    if (dt >= 0 && dt <= DISGUISE.wobbleMs) return Math.sin((dt / DISGUISE.wobbleMs) * Math.PI) * ((DISGUISE.wobbleTiltDeg * Math.PI) / 180);
  }
  return 0;
}

/** Per-disguise flaw seed from the round seed (deterministic, replayable). */
export function flawSeed(roundSeed: number, playerId: string, since: number): number {
  let h = (roundSeed ^ 0x5bd1e995) >>> 0;
  for (const ch of `${playerId}:${since}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h >>> 0 || 1;
}
