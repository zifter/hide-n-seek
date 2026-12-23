// The cat's echo in a round (spec echolocation). The engine calls this. Only what `reach` returns may go to the cat: a mouse
// in disguise leaves this file as a blurred spot, never with its place or its id.
import { ECHO } from "../shared/constants";
import { blurred, echoFront, echoWay, type EchoFound, type EchoWave } from "../shared/echo";
import type { Vec3 } from "../shared/geom";
import type { Player } from "./engine";

export interface Echo {
  /** When the cat may call again. */
  readyAt: number;
  /** The wave that is spreading. */
  wave: EchoWave | null;
  /** The mice the last wave has reached. */
  reached: string[];
  /** What the cat has been shown and still sees, for a bot cat. */
  found: EchoFound[];
}

export const newEcho = (): Echo => ({ readyAt: 0, wave: null, reached: [], found: [] });

/** The wave begins at this height over the cat's feet, m. */
const MOUTH = 0.6;

/** The cat calls. */
export function callEcho(echo: Echo, cat: Player, now: number): EchoWave {
  const wave: EchoWave = { pos: [cat.pos[0], cat.pos[1] + MOUTH, cat.pos[2]] as Vec3, at: now };
  echo.wave = wave;
  echo.reached = [];
  echo.readyAt = now + ECHO.cooldownMs;
  return wave;
}

/** What a tick of the wave has done. */
export interface Reached {
  /** What the cat may see of it; empty when the wave is over and has reached nobody, null when there is nothing to tell. */
  found: EchoFound | null;
  /** The mice it got to. */
  hit: Player[];
}

/** Lets the wave spread to where it is now. */
export function reach(echo: Echo, mice: readonly Player[], random: () => number, now: number): Reached {
  echo.found = echo.found.filter((f) => now - f.at < ECHO.showMs);
  const w = echo.wave;
  if (!w) return { found: null, hit: [] };
  const front = echoFront(w, now);
  const hit = mice.filter((h) => !echo.reached.includes(h.id) && echoWay(w, h.pos) <= front);
  echo.reached.push(...hit.map((h) => h.id));
  const over = now >= w.at + ECHO.waveMs;
  if (over) echo.wave = null;
  if (!hit.length) return { found: over && !echo.reached.length ? { at: now, mice: [], spots: [] } : null, hit };
  const found: EchoFound = {
    at: now,
    // In an order of their own: the one of the players would tell who is who.
    mice: hit.filter((h) => !h.mask).map((h) => ({ pos: [...h.pos] as Vec3, yaw: h.yaw })).sort((a, b) => a.pos[0] - b.pos[0]),
    spots: hit.filter((h) => h.mask).map((h) => blurred(h.pos, [random(), random(), random()])).sort((a, b) => a[0] - b[0]),
  };
  echo.found.push(found);
  return { found, hit };
}
