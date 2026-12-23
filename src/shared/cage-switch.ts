// Whether caught mice go to the cage first (OpenSpec cage-rescue). The client and the Worker share this file.

/** The cage in the live game. */
export const CAGE_ON = false;

/** For a development server: `DEV_CAGE=on` or `off` (.dev.vars or the environment). */
declare const __DEV_CAGE__: string | undefined;

export function cageOn(on: boolean = CAGE_ON, dev = typeof __DEV_CAGE__ === "string" ? __DEV_CAGE__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
