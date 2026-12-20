// Room economy rules (room-economy, design D18). Pure functions over RoomState.
import { ECONOMY, type ItemKind } from "./constants";
import { chooseSeeker } from "./rules";
import type { PlayerRec, RoomState } from "./state";

export type ShopRole = "seeker" | "hider";

export function priceFor(state: RoomState, playerId: string, item: ItemKind): number {
  const base = ECONOMY.items[item].price;
  return state.leaders.includes(playerId) ? Math.ceil(base * ECONOMY.leaderSurcharge) : base;
}

/** Adds coins to the wallet, capped. */
export function addCoins(p: PlayerRec, coins: number): void {
  p.wallet = Math.min(ECONOMY.walletCap, p.wallet + coins);
}

/** Credits round points: score always, wallet up to the cap. */
export function creditPoints(p: PlayerRec, points: number): void {
  p.score += points;
  addCoins(p, points);
}

/**
 * The shop a player sees right now, or null if the shop is closed for them.
 * Results screen: by expected next-round role. Hiding phase: only the actual seeker.
 */
export function shopRole(state: RoomState, playerId: string): ShopRole | null {
  if (!state.economy) return null;
  if (state.phase === "results") {
    const p = state.players.find((x) => x.id === playerId);
    if (!p || !p.connected) return null;
    // The room's own rule (seeker mode, bots in the rotation), not humans only: when a bot seeks
    // next, a human shops as a hider (review of PR #29).
    const next = chooseSeeker(state);
    return next?.id === playerId ? "seeker" : "hider";
  }
  if (state.phase === "hiding" && state.round?.seekerId === playerId) return "seeker";
  return null;
}

export type BuyError = "shop_closed" | "wrong_role" | "item_limit" | "seeker_cap" | "no_coins";

/** Counts and coins already committed by this player for the round the shop serves. */
function committed(state: RoomState, p: PlayerRec, item: ItemKind): { count: number; seekerSpent: number } {
  let count = p.reservations.filter((r) => r.item === item).length;
  let seekerSpent = p.reservations.filter((r) => ECONOMY.items[r.item].role === "seeker").reduce((a, r) => a + r.paid, 0);
  if (state.phase === "hiding" && state.round?.seekerId === p.id) {
    const it = state.round.items;
    if (item === "mousetrap") count += it.mousetrap;
    if (item === "popper") count += it.popper;
    seekerSpent += it.spent;
  }
  return { count, seekerSpent };
}

/** Validates and applies a purchase. Mutates state on success. */
export function buy(state: RoomState, playerId: string, item: ItemKind): { ok: true; paid: number } | { ok: false; error: BuyError } {
  const p = state.players.find((x) => x.id === playerId);
  const role = shopRole(state, playerId);
  if (!p || !role) return { ok: false, error: "shop_closed" };
  const def = ECONOMY.items[item];
  if (def.role !== role) return { ok: false, error: "wrong_role" };
  const price = priceFor(state, playerId, item);
  const c = committed(state, p, item);
  if (c.count >= def.limit) return { ok: false, error: "item_limit" };
  if (role === "seeker" && c.seekerSpent + price > ECONOMY.seekerRoundCap) return { ok: false, error: "seeker_cap" };
  if (p.wallet < price) return { ok: false, error: "no_coins" };
  p.wallet -= price;
  if (state.phase === "hiding" && state.round) {
    const it = state.round.items;
    if (item === "mousetrap") it.mousetrap++;
    if (item === "popper") it.popper++;
    it.spent += price;
  } else {
    p.reservations.push({ item, paid: price });
  }
  return { ok: true, paid: price };
}

/**
 * At round start, after roles are decided: confirm reservations matching the actual role,
 * refund everything else (capped wallet). Returns per-player refunds for notices.
 */
export function settleReservations(state: RoomState): Record<string, number> {
  const refunds: Record<string, number> = {};
  const r = state.round;
  for (const p of state.players) {
    if (!p.reservations.length) continue;
    const actual: ShopRole | null = r?.seekerId === p.id ? "seeker" : r?.hiders[p.id] ? "hider" : null;
    for (const res of p.reservations) {
      const def = ECONOMY.items[res.item];
      if (r && actual === def.role) {
        if (res.item === "mousetrap") r.items.mousetrap++;
        else if (res.item === "popper") r.items.popper++;
        else if (res.item === "spare") {
          const h = r.hiders[p.id]!;
          h.cap = 2;
          h.charges = 2;
        }
        if (def.role === "seeker") r.items.spent += res.paid;
      } else {
        refunds[p.id] = (refunds[p.id] ?? 0) + res.paid;
        addCoins(p, res.paid);
      }
    }
    p.reservations = [];
  }
  return refunds;
}

/** Leaders are fixed only when every player has had the same number of seeker turns. */
export function fixLeaders(state: RoomState): void {
  const ps = state.players;
  if (!ps.length) return;
  const turns = ps[0]!.seekerTurns;
  if (!ps.every((p) => p.seekerTurns === turns)) return;
  const top = Math.max(...ps.map((p) => p.score));
  const leaders = ps.filter((p) => p.score === top).map((p) => p.id);
  // If everyone shares the top score there is no leader to tax.
  state.leaders = leaders.length === ps.length ? [] : leaders;
}
