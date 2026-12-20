// The shop (room-economy, redesign-game-ui D4.18, interface v3): on the results screen for the expected next role,
// and for the cat backstage during hiding. Prices come from the server (leader surcharge included).
// A disabled buy button always says why (the reason replaces the description).
import { ECONOMY, ITEM_KINDS, type ItemKind } from "../../shared/constants";
import type { ClientMsg, RoomView } from "../../shared/protocol";
import { t, type MessageKey } from "../i18n";
import { h } from "./dom";
import { icon, type IconName } from "./icons";

const ITEM_ICON: Record<ItemKind, IconName> = { mousetrap: "trap", popper: "popper", spare: "spare" };

/** Why an item cannot be bought now, or null. */
export function buyBlock(opts: { owned: number; limit: number; wallet: number; price: number; capLeft: number }): MessageKey | null {
  if (opts.owned >= opts.limit) return "shop.err.item_limit";
  if (opts.price > opts.capLeft) return "shop.err.seeker_cap";
  if (opts.wallet < opts.price) return "shop.err.no_coins";
  return null;
}

export function shopPanel(room: RoomView, send: (m: ClientMsg) => void, title?: string): HTMLElement | null {
  const self = room.self;
  if (!room.economy || !self.shop) return null;
  const role = self.shop;
  const items = ITEM_KINDS.filter((k) => ECONOMY.items[k].role === role);
  const reserved = self.reservations;
  const roundItems = self.items;
  const leader = room.players.find((p) => p.id === self.id)?.leader ?? false;
  const owned = (k: ItemKind) => reserved.filter((r) => r === k).length + (room.phase === "hiding" && roundItems && k !== "spare" ? roundItems[k] : 0);
  const spent = reserved.filter((r) => ECONOMY.items[r].role === "seeker").reduce((a, r) => a + self.prices[r], 0) + (room.phase === "hiding" ? (roundItems?.spent ?? 0) : 0);
  const box = h(
    "div",
    { class: "shop panel" },
    h("div", { class: "shop-head" }, h("h3", { class: "h2", text: title ?? t("shop.title") }), h("span", { class: "wallet", "aria-label": `${t("shop.coins")}: ${self.wallet}` }, icon("coin"), h("span", { text: String(self.wallet) }))),
    // During hiding the cat buys for the round that is running; between rounds for the next one.
    h("p", { class: "caption", text: room.phase === "hiding" ? t("shop.thisRound") : role === "seeker" ? t("shop.seekerFor") : t("shop.hiderFor") }),
  );
  for (const k of items) {
    const price = self.prices[k];
    const limit = ECONOMY.items[k].limit;
    const n = owned(k);
    const capLeft = role === "seeker" ? ECONOMY.seekerRoundCap - spent : Infinity;
    const why = buyBlock({ owned: n, limit, wallet: self.wallet, price, capLeft });
    box.append(
      h(
        "div",
        { class: `shop-item${why ? " off" : ""}` },
        icon(ITEM_ICON[k]),
        h(
          "div",
          { class: "item-text" },
          h("strong", {}, t(`item.${k}` as MessageKey), h("span", { class: "mark num", text: t("shop.limit", { n, max: limit }) }), leader ? h("span", { class: "mark", text: t("shop.leaderPrice") }) : null),
          h("span", { class: "small", text: why ? t(why) : t(`item.${k}.desc` as MessageKey) }),
        ),
        h("button", { type: "button", class: "secondary price", disabled: !!why, "aria-label": `${t(`item.${k}` as MessageKey)}: ${price}`, onclick: () => send({ v: 2, t: "buy", item: k }) }, icon("coin"), h("span", { text: String(price) })),
      ),
    );
  }
  if (role === "seeker") {
    const pct = Math.min(100, Math.round((spent / ECONOMY.seekerRoundCap) * 100));
    box.append(h("div", { class: "cap" }, h("span", { class: "caption", text: t("shop.cap", { spent, cap: ECONOMY.seekerRoundCap }) }), h("div", { class: "bar" }, h("i", { style: `width:${pct}%` }))));
  }
  if (reserved.length) box.append(h("div", { class: "row reserved" }, ...reserved.map((r) => h("span", { class: "mark you" }, icon("check"), h("span", { text: t(`item.${r}` as MessageKey) })))));
  return box;
}
