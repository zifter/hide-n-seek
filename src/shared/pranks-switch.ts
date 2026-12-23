// Whether caught mice can prank objects (OpenSpec ghost-pranks). The client and the Worker share this file.

/** Pranks in the live game. Off until all parts are in. */
export const PRANKS = false;

/** For a development server: `DEV_PRANKS=on` or `off` (.dev.vars or the environment). */
declare const __DEV_PRANKS__: string | undefined;

export function pranksOn(on: boolean = PRANKS, dev = typeof __DEV_PRANKS__ === "string" ? __DEV_PRANKS__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
