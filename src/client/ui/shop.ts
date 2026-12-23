// The shop (specs room-economy, game-ui), interface v3: on the results screen for the role the player is about to get, and
// for the cat while the mice hide. A button that is off says why in place of the description.
import { ECONOMY, ITEM_KINDS, type ItemKind } from "../../shared/constants";
import { buyBlock, itemsFor, priceOf, type BuyError, type Purse } from "../../shared/economy";
import type { ClientMsg } from "../../shared/protocol";
import { h } from "./dom";
import { t } from "./i18n";
import { icon, type IconName } from "./icons";

export const ITEM_ICON: Record<ItemKind, IconName> = { mousetrap: "trap", popper: "popper", netgun: "netgun", spare: "spare" };

/** `now`: bought for the round that is on, not for the next one. `error`: what the server just said no to. */
export function shopPanel(purse: Purse, now: boolean, send: (m: ClientMsg) => void, error: BuyError | null = null): HTMLElement | null {
  const { shop, coins } = purse;
  if (!shop) return null;
  const cat = shop.role === "seeker";
  const rows = itemsFor(shop).map((k) => {
    const price = priceOf(k, shop.leader);
    const why = buyBlock(purse, k);
    const name = t(`item.${k}`);
    return h(
      "div",
      { class: `shop-item${why ? " off" : ""}` },
      icon(ITEM_ICON[k]),
      h(
        "div",
        { class: "item-text" },
        h("strong", {}, name, h("span", { class: "mark num", text: t("shop.limit", { n: shop.owned[k] ?? 0, max: ECONOMY.items[k].limit }) }), shop.leader ? h("span", { class: "mark", text: t("shop.leaderPrice") }) : null),
        h("span", { class: "small", text: t(why ? `shop.err.${why}` : `item.${k}.desc`) }),
      ),
      h("button", { type: "button", class: "secondary price", disabled: !!why, "data-focus": `buy-${k}`, "aria-label": `${name}: ${price}`, onclick: () => send({ t: "buy", item: k }) }, icon("coin"), h("span", { text: String(price) })),
    );
  });
  // Also what was bought for the other role before the next cat changed: it is paid back only when the round starts.
  const mine = ITEM_KINDS.filter((k) => shop.owned[k]);
  const part = Math.min(100, Math.round((shop.spent / ECONOMY.seekerCap) * 100));
  return h(
    "div",
    { class: "shop panel" },
    h("div", { class: "shop-head" }, h("h3", { class: "h2", text: t("shop.title") }), h("span", { class: "wallet", "aria-label": `${t("shop.coins")}: ${coins}` }, icon("coin"), h("span", { text: String(coins) }))),
    h("p", { class: "caption", text: t(now ? "shop.thisRound" : cat ? "shop.seekerFor" : "shop.hiderFor") }),
    ...rows,
    cat ? h("div", { class: "cap" }, h("span", { class: "caption", text: t("shop.cap", { spent: shop.spent, cap: ECONOMY.seekerCap }) }), h("div", { class: "bar" }, h("i", { style: `width:${part}%` }))) : null,
    mine.length ? h("div", { class: "row reserved" }, ...mine.map((k) => h("span", { class: "mark you" }, icon("check"), h("span", { text: shop.owned[k]! > 1 ? `${t(`item.${k}`)} ×${shop.owned[k]}` : t(`item.${k}`) })))) : null,
    error ? h("p", { class: "caption", role: "alert", text: t(`shop.err.${error}`) }) : null,
  );
}

/** Keeps the keyboard where it was when a screen is drawn again after a press. */
export function keepFocus(root: HTMLElement, draw: () => void): void {
  const at = document.activeElement;
  const id = at instanceof HTMLElement && root.contains(at) ? at.dataset.focus : undefined;
  draw();
  if (id) root.querySelector<HTMLElement>(`[data-focus="${id}"]`)?.focus();
}
