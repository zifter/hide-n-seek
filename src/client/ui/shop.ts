// The shop (room-economy): on the results screen for the expected next role, and for the seeker
// during their own hiding phase. Prices come from the server (leader surcharge included).
import { ECONOMY, ITEM_KINDS, type ItemKind } from "../../shared/constants";
import type { ClientMsg, RoomView } from "../../shared/protocol";
import { t, type MessageKey } from "../i18n";
import { h } from "./dom";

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
    { class: "shop" },
    h("h3", { text: title ?? t("shop.title") }),
    h("p", { class: "wallet", text: t("shop.wallet", { n: self.wallet }) }),
    h("p", { class: "muted", text: role === "seeker" ? t("shop.seekerFor") : t("shop.hiderFor") }),
  );
  for (const k of items) {
    const price = self.prices[k];
    const limit = ECONOMY.items[k].limit;
    const n = owned(k);
    const capLeft = role === "seeker" ? ECONOMY.seekerRoundCap - spent : Infinity;
    const can = n < limit && self.wallet >= price && price <= capLeft;
    box.append(
      h(
        "div",
        { class: "shop-item" },
        h("div", {}, h("strong", { text: t(`item.${k}` as MessageKey) }), h("div", { class: "muted small", text: t(`item.${k}.desc` as MessageKey) })),
        h("span", { class: "muted", text: t("shop.limit", { n, max: limit }) }),
        h("button", { type: "button", class: "primary", disabled: !can, onclick: () => send({ v: 2, t: "buy", item: k }), text: t("shop.buy", { price }) + (leader ? ` · ${t("shop.leaderPrice")}` : "") }),
      ),
    );
  }
  if (role === "seeker") box.append(h("p", { class: "muted small", text: t("shop.cap", { spent, cap: ECONOMY.seekerRoundCap }) }));
  if (reserved.length) box.append(h("p", { class: "note small", text: t("shop.reserved", { items: reserved.map((r) => t(`item.${r}` as MessageKey)).join(", ") }) }));
  return box;
}
