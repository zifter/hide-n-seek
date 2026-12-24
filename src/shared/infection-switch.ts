// Whether rooms offer the mode Infection (OpenSpec infection-mode). The client and the Worker share this file.

/** The mode in the live game: off until it is finished. */
export const INFECTION_ON = false;

/** For a development server: `DEV_INFECTION=on` or `off` (.dev.vars or the environment). */
declare const __DEV_INFECTION__: string | undefined;

export function infectionOn(on: boolean = INFECTION_ON, dev = typeof __DEV_INFECTION__ === "string" ? __DEV_INFECTION__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
