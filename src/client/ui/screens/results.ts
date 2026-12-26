// Results (redesign-game-ui D4.17, interface v3): the outcome in one line and the scoreboard as rows
// (my row first), and the shop: beside them on a wide screen, behind a tab on a phone. The next round starts once everybody
// has pressed Next, or by itself after a while. A player alone with bots always gets the tab: that round waits while the
// shop is open, so opening it is something the player does.
import { ECONOMY, PALETTE, ROOM } from "../../../shared/constants";
import type { BuyError, Purse } from "../../../shared/economy";
import type { ClientMsg, Outcome, ResultLine, Results, RoomView } from "../../../shared/protocol";
import { t, type MessageKey } from "../i18n";
import { clear, colorHex, h } from "../dom";
import { icon, type IconName } from "../icons";
import { lineName } from "../panels";
import { roomSettings } from "../room-settings";
import { shopPanel } from "../shop";
import { hidingPanel, type HidingView } from "./hiding";

export type ResultsTab = "board" | "shop" | "hiding" | "settings";

export const OUTCOME_KEY: Record<Outcome, MessageKey> = {
  seeker: "results.seeker",
  hiders: "results.hiders",
  cheese: "results.cheese",
  last: "results.last",
  aborted: "results.abandoned",
  empty: "results.none",
  cold: "results.cold",
};

/** How the round ended, in one line. In Infection it names the last mouse. */
export function outcomeText(r: Results): string {
  if (r.mode !== "infection" || r.outcome !== "last") return t(OUTCOME_KEY[r.outcome]);
  const won = r.lines.filter((l) => l.won);
  return won.length === 1 ? t("results.winner", { name: lineName(won[0]) }) : t(won.length ? "results.winners" : "results.lastLeft");
}

export interface ResultsHandlers {
  /** I am ready for the next round. */
  next(): void;
  lobby(): void;
  send(msg: ClientMsg): void;
  /** The number of bots I have asked for just now, and whether my Next waits for them. */
  bots?: () => number;
  waits?: boolean;
  /** The room did not take that number: it is back to what it was. */
  botsBack?: boolean;
  /** Solo rooms: reopen the solo panel; its confirm sends the settings and the next round. */
  changeSettings?(): void;
  /** My coins and my shop; null in a room without them. */
  purse?: Purse | null;
  /** What the shop just refused. */
  shopError?: BuyError | null;
  /** Who hid where; null until the server has told it. */
  hiding?: HidingView | null;
  tab?: ResultsTab;
  onTab?(tab: ResultsTab): void;
  /** The tab that is shown: the chosen one may have gone, like the settings when the friend leaves a practice room. */
  shown?(tab: ResultsTab): void;
  /** Seconds until the next round starts by itself, or null. */
  autoNextIn(): number | null;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function statusText(e: ResultLine, r?: Results): string {
  const status = fateText(e, r);
  const catches = e.catches ? [t("results.catches", { n: e.catches })] : [];
  return [...(r?.outcome === "last" && e.won ? [t("results.lastMouse")] : []), status, ...catches, ...(e.cheese > 0 ? [t("results.cheeseCount", { n: e.cheese })] : []), ...(e.rescues ? [t("results.rescues", { n: e.rescues })] : [])].join(" · ");
}

function fateText(e: ResultLine, r?: Results): string {
  if (e.role === "seeker") return t("role.seeker");
  if (e.turned) return t("results.turnedAt", { n: e.turned.n, s: clock(e.caughtAt ?? 0), name: lineName(r?.lines.find((l) => l.id === e.turned!.by)) });
  if (e.forfeited) return t("results.forfeitedAt", { s: clock(e.caughtAt ?? 0) });
  if (e.caughtAt !== null) return t("results.caughtAt", { s: clock(e.caughtAt) });
  if (e.freed) return t("results.freed");
  return t("results.survived");
}

export function renderResults(root: HTMLElement, room: RoomView, selfId: string, botsAvailable: boolean, handlers: ResultsHandlers): () => void {
  clear(root);
  const r = room.results;
  if (!r) return () => {};
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  // Everyone in the room with the most points, once somebody has any.
  const top = Math.max(0, ...room.players.map((p) => p.score));
  const purse = !handlers.purse
      ? null
      : h(
          "div",
          { class: "results-sub" },
          h("span", { class: "wallet", "aria-label": `${t("shop.coins")}: ${handlers.purse.coins}` }, icon("coin"), h("span", { text: String(handlers.purse.coins) })),
          handlers.purse.played === undefined || (!handlers.purse.played && handlers.purse.coins < ECONOMY.walletCap) ? null : h("span", { class: "caption coins-note", text: handlers.purse.played ? t("results.coins", { n: handlers.purse.played }) : t("results.walletFull") }),
          handlers.purse.finale ? h("span", { class: "caption coins-note", text: t("results.finale", { n: handlers.purse.finale }) }) : null,
        );
  const lines = [...r.lines].sort((a, b) => (a.id === selfId ? -1 : b.id === selfId ? 1 : b.round - a.round));
  const board = h("ol", { class: `board${r.mode === "infection" ? " infection" : ""}` }, h("li", { class: "board-head", "aria-hidden": "true" }, h("span", {}), h("span", { text: t("lobby.players") }), h("span", { class: "status", text: "" }), h("span", { class: "pts", text: t("results.round") }), h("span", { class: "total", text: t("results.total") })));
  for (const e of lines) {
    // Who it was comes from the result line itself: players who left are no longer in the roster.
    const p = room.players.find((x) => x.id === e.id);
    const statusIcon: IconName = e.role === "seeker" ? "cat" : e.forfeited ? "leave" : e.caughtAt !== null ? "net" : e.freed ? "cage" : "hole";
    board.append(
      h(
        "li",
        { class: e.id === selfId ? "me" : "" },
        h("span", { class: "dot", style: `background:${colorHex(PALETTE[e.color] ?? 0xffffff)}` }),
        h("span", { class: "pname" }, h("span", { class: "pname-text", text: lineName(e), title: lineName(e) }), e.botName ? icon("bot", "i bot-mark", t("bot.badge")) : null, p && top > 0 && p.score === top ? h("span", { class: "mark", text: t("lobby.leader") }) : null, e.won ? h("span", { class: "mark won", text: t("results.won") }) : null),
        h("span", { class: "status" }, icon(statusIcon), h("span", { text: statusText(e, r) })),
        h("span", { class: "pts", text: `+${e.round}` }),
        h("span", { class: "total", text: String(p?.score ?? e.total) }),
      ),
    );
  }
  const auto = h("p", { class: "caption auto-next", role: "status" });
  const tick = () => {
    const s = handlers.autoNextIn();
    auto.hidden = s === null;
    if (s !== null) auto.textContent = t("results.autoNext", { s });
  };
  tick();
  const timer = window.setInterval(tick, 250);
  const shop = handlers.purse ? shopPanel(handlers.purse, false, handlers.send, handlers.shopError) : null;
  const hiding = handlers.hiding?.story.round === r.round && handlers.hiding.story.mice.length ? hidingPanel(handlers.hiding, r.lines, selfId) : null;
  const people = room.players.filter((p) => !p.bot && p.connected);
  // Alone with bots the solo sheet has them all; a friend who joins makes it a room like any other.
  const solo = room.settings.solo && people.length < 2;
  const settings = solo ? null : roomSettings(room, selfId, botsAvailable, handlers.send, null, handlers.bots);
  const kinds: ResultsTab[] = ["board", ...(hiding ? (["hiding"] as const) : []), ...(shop ? (["shop"] as const) : []), ...(settings ? (["settings"] as const) : [])];
  const tab = handlers.tab && kinds.includes(handlers.tab) ? handlers.tab : "board";
  handlers.shown?.(tab);
  const alone = room.players.some((p) => p.bot) && room.players.filter((p) => !p.bot && p.connected).length === 1;
  const tabs = kinds.length > 1
    ? h(
        "div",
        { class: "seg results-tabs", role: "tablist" },
        ...kinds.map((k) => h("button", { type: "button", role: "tab", "aria-selected": String(k === tab), class: `tab-${k}${k === tab ? " on" : ""}`, "data-focus": `tab-${k}`, "aria-label": t(`results.tab.${k}`), onclick: () => handlers.onTab?.(k) }, k === "settings" ? icon("settings") : null, h("span", { text: t(`results.tab.${k}`) }))),
      )
    : null;
  const starting = room.starting || !!handlers.waits;
  const ready = people.filter((p) => p.next).length;
  const mine = people.some((p) => p.id === selfId && p.next);
  const enough = room.players.filter((p) => p.connected).length >= ROOM.minPlayersToStart;
  const count = people.length > 1 && !starting;
  const next = h(
    "button",
    { type: "button", class: "primary big next", disabled: starting || mine || !enough, "data-focus": "next", "aria-label": count ? `${t(mine ? "results.waiting" : "results.next")}. ${t("results.ready", { n: ready, of: people.length })}` : undefined, onclick: handlers.next },
    h("span", { text: t(starting ? "lobby.art" : mine ? "results.waiting" : "results.next") }),
    count ? h("span", { class: "num ready", text: `${ready}/${people.length}` }) : null,
  );
  const buttons = h(
    "div",
    { class: "results-buttons" },
    handlers.botsBack ? h("p", { class: "caption", role: "status", text: t("bots.notTaken") }) : enough ? auto : h("p", { class: "caption auto-next", text: t("lobby.needTwo") }),
    h("span", { class: "grow" }),
    isHost && !solo ? h("button", { type: "button", class: "secondary big", onclick: handlers.lobby, text: t("results.toLobby") }) : null,
    isHost && solo && handlers.changeSettings ? h("button", { type: "button", class: "secondary big", disabled: room.starting, onclick: handlers.changeSettings, text: t("solo.change") }) : null,
    next,
  );
  root.append(
    h(
      "div",
      { class: `results-screen${alone ? " alone" : ""}${hiding || settings ? " told" : ""}`, "data-tab": tab },
      h("header", { class: "results-head" }, h("span", { class: "caption", text: t("results.board", { n: r.round }) }), h("h2", { class: "results-title", text: outcomeText(r) }), purse),
      tabs,
      h("div", { class: "results-cols" }, h("section", { class: "scoreboard" }, board), h("div", { class: "results-side" }, shop ? h("section", { class: "shop-col" }, shop) : null)),
      hiding ? h("section", { class: "hiding-col" }, hiding) : null,
      settings ? h("section", { class: "settings-col" }, settings) : null,
      buttons,
    ),
  );
  // The buttons stay over the end of the page and may take two lines: the last row can be scrolled out from under them.
  const screen = root.querySelector<HTMLElement>(".results-screen")!;
  const foot = typeof ResizeObserver === "function" ? new ResizeObserver(() => screen.style.setProperty("--foot", `${buttons.offsetHeight}px`)) : null;
  foot?.observe(buttons);
  return () => {
    window.clearInterval(timer);
    foot?.disconnect();
  };
}
