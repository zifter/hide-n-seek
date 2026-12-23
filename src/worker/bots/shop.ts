// What bots buy (spec bot-players, bots use coins by the same rules): each decides from its own purse, by the price and the
// limits a person has. It is done at the last moment of the results screen, when it is known who will be the cat.
import { BOT_SHOP, ITEM_KINDS } from "../../shared/constants";
import { buyBlock, itemsFor } from "../../shared/economy";
import { purseOf } from "../economy";
import { hash, type RoomEngine } from "../engine";
import { rng } from "./brain";

export function botsBuy(e: RoomEngine): void {
  if (!e.economy || e.state.phase !== "results") return;
  const { difficulty } = e.state.settings;
  for (const bot of e.bots()) {
    const random = rng(hash(`${e.state.code}:${e.state.round}:${bot.id}:shop`));
    const role = purseOf(e, bot).shop?.role;
    if (!role || (role === "hider" && random() >= BOT_SHOP.spare[difficulty])) continue;
    for (let n = role === "hider" ? 1 : BOT_SHOP.items[difficulty]; n > 0; n--) {
      const purse = purseOf(e, bot);
      const can = itemsFor(role).filter((k) => ITEM_KINDS.includes(k) && !buyBlock(purse, k));
      if (!can.length) break;
      e.buy(bot, can[Math.floor(random() * can.length)]!);
    }
  }
}
