// The cat's echo in a round (spec echolocation). The engine calls this. Only what `reach` returns may go to the cat: a mouse
// in disguise leaves this file as a blurred spot, never with its place or its id.
import { ECHO } from "../shared/constants";
import { blurred, echoFront, echoWay, type EchoFound, type EchoWave } from "../shared/echo";
import type { Vec3 } from "../shared/geom";
import type { Player } from "./engine";

export interface Echo {
  /** When the cat may call again. */
  readyAt: number;
  /** The wave that is spreading, and the mice it has reached. */
  wave: (EchoWave & { reached: string[] }) | null;
  /** What the cat has been shown and still sees, for a bot cat. */
  found: EchoFound[];
}

export const newEcho = (readyAt: number): Echo => ({ readyAt, wave: null, found: [] });

/** The wave begins at this height over the cat's feet, m. */
const MOUTH = 0.6;

/** The cat calls. */
export function callEcho(echo: Echo, cat: Player, now: number): EchoWave {
  const wave: EchoWave = { pos: [cat.pos[0], cat.pos[1] + MOUTH, cat.pos[2]] as Vec3, at: now };
  echo.wave = { ...wave, reached: [] };
  echo.readyAt = now + ECHO.cooldownMs;
  return wave;
}

/** The mice the front has got to since the last time, as the cat may see them; null when there are none. */
export function reach(echo: Echo, mice: readonly Player[], random: () => number, now: number): EchoFound | null {
  echo.found = echo.found.filter((f) => now - f.at < ECHO.showMs);
  const w = echo.wave;
  if (!w) return null;
  const front = echoFront(w, now);
  const hit = mice.filter((h) => !w.reached.includes(h.id) && echoWay(w, h.pos) <= front);
  w.reached.push(...hit.map((h) => h.id));
  if (now >= w.at + ECHO.waveMs) echo.wave = null;
  if (!hit.length) return null;
  const found: EchoFound = {
    at: now,
    mice: hit.filter((h) => !h.mask).map((h) => ({ pos: [...h.pos] as Vec3, yaw: h.yaw })),
    spots: hit.filter((h) => h.mask).map((h) => blurred(h.pos, [random(), random(), random()])),
  };
  echo.found.push(found);
  return found;
}
