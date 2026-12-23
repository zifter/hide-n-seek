// Whether the cat has its echo (OpenSpec echolocation). The client and the Worker share this file.

/** The echo in the live game. */
export const ECHO_ON = true;

/** For a development server: `DEV_ECHO=on` or `off` (.dev.vars or the environment). */
declare const __DEV_ECHO__: string | undefined;

export function echoOn(on: boolean = ECHO_ON, dev = typeof __DEV_ECHO__ === "string" ? __DEV_ECHO__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
