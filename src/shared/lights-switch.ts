// Which rounds are played in the evening (OpenSpec lights-out). The client and the Worker share this file.
import type { Light } from "./lights";

/** Evening rounds in the live game. Off until every part of them is in: then all rounds are by day, as before. */
export const LIGHTS_OUT = false;

/** For a development server: `DEV_LIGHT=evening` (every round), `day` or `turns` (.dev.vars or the environment). */
declare const __DEV_LIGHT__: string | undefined;

/** The light of a round (the first is 1): a room begins by day, then every second round is in the evening. */
export function lightOf(round: number, on: boolean = LIGHTS_OUT, dev = typeof __DEV_LIGHT__ === "string" ? __DEV_LIGHT__ : ""): Light {
  if (dev === "evening" || dev === "day") return dev;
  return (on || dev === "turns") && round % 2 === 0 ? "evening" : "day";
}
