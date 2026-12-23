// The wallets of a room (spec room-economy, OpenSpec coins-and-shop). The engine calls this; nothing here sends messages.
import { ECONOMY } from "../shared/constants";
import type { Purse } from "../shared/economy";
import type { Player } from "./engine";

/** Adds coins to a wallet; what does not fit is lost. */
export function addCoins(p: Player, coins: number): void {
  p.wallet = Math.min(ECONOMY.walletCap, p.wallet + coins);
}

export function purseOf(p: Player): Purse {
  return { coins: p.wallet };
}
