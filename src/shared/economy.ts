// Coins and the shop (spec room-economy): what a player's own client is told, and the rules both sides share. The Worker
// keeps the wallets (src/worker/economy.ts).
import { ECONOMY, ITEM_KINDS, type ItemKind } from "./constants";
import type { UsableItem } from "./items";
import type { Outcome, ResultLine } from "./protocol";

export type ShopRole = (typeof ECONOMY.items)[ItemKind]["role"];
/** Why the server refused a purchase. */
export type BuyError = "shop_closed" | "wrong_role" | "item_limit" | "seeker_cap" | "no_coins";

/** The shop as one player sees it now. */
export interface ShopView {
  /** The role the items are for: the expected one of the next round, or the cat of this one. */
  role: ShopRole;
  /** This player pays the leader's price. */
  leader: boolean;
  /** Items bought for that round. */
  owned: Partial<Record<ItemKind, number>>;
  /** Coins the cat has spent for that round. */
  spent: number;
  /** The shop has the net gun (OpenSpec net-gun). */
  gun?: true;
}

/** What only its owner is told. */
export interface Purse {
  coins: number;
  /** On the results: how many of the coins for taking part went into the wallet, 0 if it was full; absent for who got none. */
  played?: number;
  /** On the results: how many coins cheese delivered in the finale has brought on top; absent if none. */
  finale?: number;
  /** The cat in a round: what it still has to use. */
  items?: Partial<Record<UsableItem, number>>;
  /** Null while the shop is closed for this player. */
  shop: ShopView | null;
}

/** Everyone who took part as the cat or a mouse, caught or not; never those who left, nor after a cut round. */
export function earnsParticipation(line: Pick<ResultLine, "forfeited">, outcome: Outcome): boolean {
  return outcome !== "cold" && !line.forfeited;
}

export function priceOf(item: ItemKind, leader: boolean): number {
  const { price } = ECONOMY.items[item];
  return leader ? Math.ceil(price * ECONOMY.leaderFactor) : price;
}

/** What the shop sells for a role. */
export const itemsFor = ({ role, gun }: Pick<ShopView, "role" | "gun">): ItemKind[] => ITEM_KINDS.filter((k) => ECONOMY.items[k].role === role && (k !== "netgun" || gun));

/** Why this item cannot be bought now, or null. The button and the server ask the same. */
export function buyBlock({ coins, shop }: Purse, item: ItemKind): BuyError | null {
  if (!shop) return "shop_closed";
  const { role, limit } = ECONOMY.items[item];
  if (role !== shop.role) return "wrong_role";
  if (!itemsFor(shop).includes(item)) return "shop_closed";
  if ((shop.owned[item] ?? 0) >= limit) return "item_limit";
  const price = priceOf(item, shop.leader);
  if (role === "seeker" && shop.spent + price > ECONOMY.seekerCap) return "seeker_cap";
  return coins < price ? "no_coins" : null;
}
