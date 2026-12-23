// Whether the shop sells the net gun (OpenSpec net-gun). A client shows it when the shop has it, and asks here only what to
// download.

/** The net gun in the live game. */
export const NET_GUN_ON = false;

/** For a development server: `DEV_NETGUN=on` or `off` (.dev.vars or the environment). */
declare const __DEV_NETGUN__: string | undefined;

export function netGunOn(on: boolean = NET_GUN_ON, dev = typeof __DEV_NETGUN__ === "string" ? __DEV_NETGUN__ : ""): boolean {
  return dev === "on" || (on && dev !== "off");
}
