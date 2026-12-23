// Coins (spec room-economy): what a player's own client is told, and who gets participation coins. The Worker keeps the
// wallets (src/worker/economy.ts).
import type { Outcome, ResultLine } from "./protocol";

/** What only its owner is told. */
export interface Purse {
  coins: number;
}

/** Everyone who took part as the cat or a mouse, caught or not; never those who left, nor after a cut round. */
export function earnsParticipation(line: Pick<ResultLine, "forfeited">, outcome: Outcome): boolean {
  return outcome !== "cold" && !line.forfeited;
}
