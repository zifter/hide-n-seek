// Whether rooms play with coins and the shop (OpenSpec coins-and-shop). Only the Worker asks: a client shows coins when
// it is sent a purse.

/** Coins and the shop in the live game. */
export const ECONOMY_ON = false;

/** For a development server: `DEV_SHOP=1` (on) or `0` (off) (.dev.vars or the environment). */
declare const __DEV_SHOP__: string | undefined;

export function economyOn(on: boolean = ECONOMY_ON, dev = typeof __DEV_SHOP__ === "string" ? __DEV_SHOP__ : ""): boolean {
  return dev === "" ? on : dev === "1";
}
