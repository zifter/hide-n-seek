// Coins (spec room-economy): what a player's own client is told, and who gets coins for taking part. The Worker keeps the
// wallets (src/worker/economy.ts).
import type { Outcome, ResultLine } from "./protocol";

/** What only its owner is told. */
export interface Purse {
  coins: number;
  /** On the results: how many of the coins for taking part went into the wallet, 0 if it was full; absent for who got none. */
  played?: number;
}

/** Everyone who took part as the cat or a mouse, caught or not; never those who left, nor after a cut round. */
export function earnsParticipation(line: Pick<ResultLine, "forfeited">, outcome: Outcome): boolean {
  return outcome !== "cold" && !line.forfeited;
}
