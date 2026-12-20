// Results (redesign-game-ui D4.17, interface v3): the outcome in one line, the scoreboard as rows
// (my row first, aggregate totals only), the awards with icons from the set, and the shop. Phones
// get three tabs, desktops columns. Numbers change at once (no count-up).
import { PALETTE } from "../../../shared/constants";
import type { ClientMsg, RoomView } from "../../../shared/protocol";
import type { Outcome } from "../../../shared/state";
import { awardsFor, type Award } from "../../../shared/awards";
import { t, type MessageKey } from "../../i18n";
import { clear, colorHex, h } from "../dom";
import { icon, type IconName } from "../icons";
import { displayName } from "./lobby";
import { botControls, mapRow } from "../panels";

export const OUTCOME_KEY: Record<Outcome, MessageKey> = {
  seeker: "results.seeker",
  hiders: "results.hiders",
  cheese: "results.cheese",
  none: "results.none",
  abandoned: "results.abandoned",
  cold: "results.cold",
};

export interface ResultsHandlers {
  next(): void;
  lobby(): void;
  /** Host bot settings on the results screen (add-solo-bots D11). */
  send?(msg: ClientMsg): void;
  /** Solo rooms: reopen the solo panel; its confirm sends the settings and the next round (D12). */
  changeSettings?(): void;
  /** The shop for this player's next role (room economy), if any. */
  extra?: (room: RoomView) => HTMLElement | null;
  /** Why the last map choice or start was refused (add-map-choice), shown above the buttons. */
  status?: string | null;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Status line of a results entry (no gendered words, D8). */
export function statusText(e: NonNullable<RoomView["results"]>["entries"][number], outcome: Outcome): string {
  if (e.role === "seeker") return outcome === "abandoned" ? t("results.leftStage") : t("role.seeker");
  if (e.status === "caught") return t("results.caughtAt", { s: clock(e.at ?? 0) });
  if (e.status === "forfeited") return t("results.forfeitedAt", { s: clock(e.at ?? 0) });
  return t("results.survived");
}

/** Who gets participation coins (room economy): the seeker and hiders who did not forfeit, never after `cold`. */
export function earnedCoins(e: NonNullable<RoomView["results"]>["entries"][number], outcome: Outcome): boolean {
  return outcome !== "cold" && e.role !== "spectator" && e.status !== "forfeited";
}

const AWARD_ICON: Record<string, IconName> = { cheeseTycoon: "cheese", untouchables: "hole", beltStaysHome: "cat", slipperMaster: "mask", firstInNet: "net", retiredCat: "cat", uselessGhost: "ghost", butterfingers: "net" };

function awardText(a: Award, room: RoomView): { title: string; reason: string } {
  const name = (id: string) => displayName(room.players.find((p) => p.id === id), room.results?.entries.find((e) => e.id === id)?.name ?? "?");
  const who = a.ids.map(name).join(", ");
  const reason = a.value !== undefined ? t(`award.${a.id}.why` as MessageKey, { n: a.value, s: clock(a.value) }) : "";
  return { title: t(`award.${a.id}` as MessageKey), reason: reason ? `${who} · ${reason}` : who };
}

export function renderResults(root: HTMLElement, room: RoomView, handlers: ResultsHandlers, tab: "board" | "awards" | "shop" = "board", onTab?: (t: "board" | "awards" | "shop") => void): void {
  clear(root);
  const r = room.results;
  if (!r) return;
  const me = room.self.id;
  const isHost = room.players.find((p) => p.id === me)?.host ?? false;
  const entries = r.entries.filter((e) => e.role !== "spectator");
  const spectators = r.entries.filter((e) => e.role === "spectator");
  entries.sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : b.points - a.points));
  const leader = [...room.players].sort((a, b) => b.score - a.score)[0];
  const board = h("ol", { class: "board" }, h("li", { class: "board-head", "aria-hidden": "true" }, h("span", {}), h("span", { text: t("lobby.players") }), h("span", { class: "status", text: "" }), h("span", { class: "pts", text: t("results.round") }), h("span", { class: "total", text: t("results.total") })));
  for (const e of entries) {
    const p = room.players.find((x) => x.id === e.id);
    const total = p?.score;
    const statusIcon: IconName = e.role === "seeker" ? "cat" : e.status === "caught" ? "net" : e.status === "forfeited" ? "leave" : "hole";
    board.append(
      h(
        "li",
        { class: e.id === me ? "me" : "" },
        h("span", { class: "dot", style: `background:${colorHex(PALETTE[p?.color ?? 0] ?? 0xffffff)}` }),
        h("span", { class: "pname", text: displayName(p, e.name) }, p?.bot ? icon("bot", "i bot-mark", t("bot.badge")) : null, p && leader && p.id === leader.id && leader.score > 0 ? h("span", { class: "mark", text: t("lobby.leader") }) : null),
        h("span", { class: "status" }, icon(statusIcon), h("span", { text: statusText(e, r.outcome) + (e.cheese ? ` · ${t("results.cheeseCount", { n: e.cheese })}` : "") })),
        h("span", { class: "pts", text: `+${e.points}` }),
        h("span", { class: "total", text: total === undefined ? "–" : String(total) }),
      ),
    );
  }
  const mine = r.entries.find((e) => e.id === me);
  const coins = r.coins && mine && earnedCoins(mine, r.outcome) ? h("span", { class: "caption coins-note" }, icon("coin"), h("span", { text: t("results.coins", { n: r.coins }) })) : null;
  const awards = awardsFor(r, room.players.map((p) => p.id));
  const ceremony = h(
    "section",
    { class: "ceremony" },
    h("h3", { class: "h2", text: t("results.awards") }),
    ...(awards.length
      ? awards.map((a, i) => {
          const { title, reason } = awardText(a, room);
          return h("div", { class: `award tone-${a.tone}`, style: `--i:${i}` }, icon(AWARD_ICON[a.id] ?? "cheese"), h("div", { class: "award-text" }, h("strong", { text: title }), h("span", { text: reason })));
        })
      : [h("p", { class: "muted", text: t("results.noAwards") })]),
  );
  const shop = handlers.extra?.(room) ?? null;
  const tabs = h(
    "div",
    { class: "seg results-tabs", role: "tablist" },
    ...(["board", "awards", "shop"] as const)
      .filter((k) => k !== "shop" || shop)
      .map((k) => h("button", { type: "button", role: "tab", "aria-selected": k === tab ? "true" : "false", class: k === tab ? "on" : "", text: t(`results.tab.${k}` as MessageKey), onclick: () => onTab?.(k) })),
  );
  const buttons = isHost
    ? h(
        "div",
        { class: "results-buttons" },
        coins,
        h("span", { class: "grow" }),
        h("button", { type: "button", class: "secondary big", onclick: handlers.lobby, text: t("results.toLobby") }),
        room.bots?.solo && room.bots.available && handlers.changeSettings ? h("button", { type: "button", class: "secondary big", onclick: handlers.changeSettings, text: t("solo.change") }) : null,
        h("button", { type: "button", class: "primary big", onclick: handlers.next, text: t("results.next") }),
      )
    : h("div", { class: "results-buttons" }, coins, h("span", { class: "grow" }), h("p", { class: "wait", role: "status", text: t("results.waitHost") }));
  const pips = h("span", { class: "pips" }, ...[0, 1, 2].map((i) => icon(i < r.delivered ? "cheese-fill" : "cheese", `i pip-cheese${i < r.delivered ? " on" : ""}`)));
  root.append(
    h(
      "div",
      { class: "results-screen", "data-tab": tab },
      h(
        "header",
        { class: "results-head" },
        h("span", { class: "caption", text: t("results.board", { n: r.roundId }) }),
        h("h2", { class: "results-title", text: t(OUTCOME_KEY[r.outcome]) }),
        h("div", { class: "results-sub" }, pips, h("span", { text: t("results.delivered", { n: r.delivered }) })),
      ),
      tabs,
      h(
        "div",
        { class: "results-cols" },
        h("section", { class: "scoreboard" }, board, spectators.length ? h("p", { class: "muted small", text: `${t("results.audience")}: ${spectators.map((e) => displayName(room.players.find((p) => p.id === e.id), e.name)).join(", ")}` }) : null),
        h("div", { class: "results-side" }, ceremony, mapRow(room, handlers.send, true), shop ? h("section", { class: "shop-col" }, shop) : null, handlers.send && !room.bots?.solo ? botControls(room, handlers.send) : null),
      ),
      handlers.status ? h("p", { class: "caption panel-status", role: "alert", text: handlers.status }) : null,
      buttons,
    ),
  );
}
