// Whether rounds have a finale (OpenSpec finale). The client goes by what the server says; only the Worker and tools ask here.

/** The finale in the live game. */
export const FINALE_ON = true;

/** For a development server: `DEV_FINALE=on` or `off` (.dev.vars or the environment). */
declare const __DEV_FINALE__: string | undefined;

export function finaleOn(on: boolean = FINALE_ON, dev = typeof __DEV_FINALE__ === "string" ? __DEV_FINALE__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
