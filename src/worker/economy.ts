// The wallets and the shop of a room (spec room-economy, OpenSpec coins-and-shop). The engine calls this; nothing here
// sends messages.
import { DISGUISE, ECONOMY, ITEM_KINDS, ROUND, type ItemKind } from "../shared/constants";
import { buyBlock, priceOf, type BuyError, type Purse, type ShopRole } from "../shared/economy";
import { USABLE } from "../shared/items";
import type { Player, RoomEngine } from "./engine";
import { left } from "./items";

/** What a player bought: paid at once, for one round. */
export interface Bought {
  item: ItemKind;
  paid: number;
  /** Shots of a net gun already used. */
  used?: number;
}

/** Adds coins to a wallet and says how many went in; what does not fit is lost. */
export function addCoins(p: Player, coins: number): number {
  const before = p.wallet;
  p.wallet = Math.min(ECONOMY.walletCap, before + coins);
  return p.wallet - before;
}

/** The shop this player may use now: between rounds by the role it is about to get, then only the cat while the mice hide. */
export function shopRole(e: RoomEngine, p: Player): ShopRole | null {
  if (p.left || p.reservedFor) return null;
  if (e.state.phase === "hiding") return p.role === "seeker" ? "seeker" : null;
  if (e.state.phase !== "results" || (!p.bot && p.conn === null)) return null;
  return e.chooseSeeker(e.participants())?.id === p.id ? "seeker" : "hider";
}

export function purseOf(e: RoomEngine, p: Player): Purse {
  const role = shopRole(e, p);
  const has = e.inRound() && p.role === "seeker" ? USABLE.filter((k) => left(p, k)) : [];
  const purse = { coins: p.wallet, ...(p.played === null ? {} : { played: p.played }), ...(e.state.phase === "results" && p.finaleCoins ? { finale: p.finaleCoins } : {}), ...(has.length ? { items: Object.fromEntries(has.map((k) => [k, left(p, k)])) } : {}) };
  if (!role) return { ...purse, shop: null };
  const bought = e.state.phase === "hiding" ? p.items : p.reserved;
  const owned: Partial<Record<ItemKind, number>> = {};
  for (const k of ITEM_KINDS) {
    const n = bought.filter((b) => b.item === k).length;
    if (n) owned[k] = n;
  }
  return { ...purse, shop: { role, leader: paysMore(e, p), owned, spent: bought.filter((b) => ECONOMY.items[b.item].role === "seeker").reduce((sum, b) => sum + b.paid, 0), ...(gunFor(e) && role === "seeker" ? { gun: true as const } : {}) } };
}

/** The shop has the net gun: not for a round of Infection. */
const gunFor = (e: RoomEngine): boolean => e.netGun && (e.inRound() || !e.infects(e.participants().length));

/** Buys an item for the next round, or for this one if it is already the cat's hiding phase. */
export function buy(e: RoomEngine, p: Player, item: ItemKind): BuyError | null {
  const purse = purseOf(e, p);
  const error = buyBlock(purse, item);
  if (error) return error;
  const paid = priceOf(item, purse.shop!.leader);
  p.wallet -= paid;
  (e.state.phase === "hiding" ? p.items : p.reserved).push({ item, paid });
  return null;
}

/** At the round start, when the roles are known: what fits the role, and the round (`gun`), is the player's, the rest is paid back. */
export function settle(p: Player, gun = true): number {
  const role: ShopRole | null = p.role === "seeker" || p.role === "hider" ? p.role : null;
  const fits = (b: Bought) => ECONOMY.items[b.item].role === role && (gun || b.item !== "netgun");
  p.items = p.reserved.filter(fits);
  const back = p.reserved.filter((b) => !fits(b)).reduce((sum, b) => sum + b.paid, 0);
  p.reserved = [];
  addCoins(p, back);
  return back;
}

/** A room that comes back without coins: nothing bought before works, and nobody waits for a shop, only for the hiding places. */
export function withoutShop(e: RoomEngine): void {
  const s = e.state;
  for (const p of s.players) {
    p.reserved = p.items = [];
    p.netUntil = null;
    // A new cat in Infection waits because it has turned, not because of a net from the shop.
    if (!p.turnedAt) p.heldUntil = null;
  }
  s.items = null;
  s.leaders = [];
  if (!s.shopping || e.hiding) return;
  s.shopping = null;
  if (s.phase === "results" && !s.starting && s.results) s.deadline = s.results.autoNextAt = (s.endedAt ?? 0) + ROUND.resultsWithBotsMs;
}

/** The most disguise charges a mouse can hold this round. */
export function maxCharges(p: Player): number {
  return DISGUISE.charges + p.items.filter((b) => b.item === "spare").length;
}

/**
 * Fixes who leads, after a round is scored: only when everybody who takes turns as the cat has been it equally often. Bots
 * that never seek do not hold that up, and whoever has the most points in the room leads, bot or not.
 */
export function fixLeaders(e: RoomEngine): void {
  const here = e.players.filter((p) => !p.left && !p.reservedFor);
  const turns = e.rotation(here);
  if (turns.length < 2 || !turns[0]!.seeks || turns.some((p) => p.seeks !== turns[0]!.seeks)) return;
  const top = Math.max(...here.map((p) => p.score));
  e.state.leaders = here.filter((p) => p.score === top).map((p) => p.id);
}

function paysMore(e: RoomEngine, p: Player): boolean {
  return (e.state.leaders ?? []).includes(p.id) && e.rotation(e.players.filter((x) => !x.left && !x.reservedFor)).length > 1;
}
