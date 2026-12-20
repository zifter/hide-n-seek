// Results (redesign-game-ui D4.17): the outcome title, the scoreboard (my row first, aggregate
// totals only), the trophy ceremony and the shop. Phones get three tabs, desktops columns.
import { PALETTE } from "../../../shared/constants";
import type { ClientMsg, RoomView } from "../../../shared/protocol";
import type { Outcome } from "../../../shared/state";
import { awardsFor, type Award } from "../../../shared/awards";
import { t, type MessageKey } from "../../i18n";
import { clear, colorHex, h } from "../dom";
import { icon } from "../icons";
import { reducedMotion } from "../motion";
import { displayName } from "./lobby";
import { iconButton } from "./common";
import { botControls } from "../panels";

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
  const board = h("ol", { class: "board" });
  for (const e of entries) {
    const p = room.players.find((x) => x.id === e.id);
    const total = p?.score;
    board.append(
      h(
        "li",
        { class: e.id === me ? "me" : "" },
        h("span", { class: "dot", style: `background:${colorHex(PALETTE[p?.color ?? 0] ?? 0xffffff)}` }),
        h("span", { class: "pname", text: displayName(p, e.name) }, p && leader && p.id === leader.id && leader.score > 0 ? icon("crown") : null),
        h("span", { class: "status" }, e.role === "seeker" ? icon("paw") : null, statusText(e, r.outcome), e.cheese ? ` · ${t("results.cheeseCount", { n: e.cheese })}` : ""),
        h("span", { class: "pts", "data-to": e.points, text: reducedMotion() ? `+${e.points}` : "+0" }),
        h("span", { class: "total", text: total === undefined ? "–" : String(total) }),
      ),
    );
  }
  const mine = r.entries.find((e) => e.id === me);
  const coins = r.coins && mine && earnedCoins(mine, r.outcome) ? h("span", { class: "bug lemon" }, h("span", { text: t("results.coins", { n: r.coins }) })) : null;
  const awards = awardsFor(r, room.players.map((p) => p.id));
  const ceremony = h(
    "section",
    { class: "ceremony" },
    h("h3", { text: t("results.awards") }),
    ...(awards.length
      ? awards.map((a, i) => {
          const { title, reason } = awardText(a, room);
          return h("div", { class: `award tone-${a.tone}`, style: `--i:${i}` }, h("span", { class: "emblem" }, icon("trophy")), h("div", { class: "award-text" }, h("strong", { text: `«${title}»` }), h("span", { text: reason })));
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
        { class: "row results-buttons" },
        h("button", { type: "button", class: "big", onclick: handlers.lobby, text: t("results.toLobby") }),
        room.bots?.solo && room.bots.available && handlers.changeSettings ? h("button", { type: "button", class: "big", onclick: handlers.changeSettings, text: t("solo.change") }) : null,
        iconButton("play", t("results.next"), { class: "primary big", onclick: handlers.next }),
      )
    : h("div", { class: "results-buttons" }, h("span", { class: "bug live" }, h("span", { text: t("results.waitHost") })));
  root.append(
    h(
      "div",
      { class: "results-screen", "data-tab": tab },
      h("h2", { class: "results-title wordmark", text: t(OUTCOME_KEY[r.outcome]) }),
      tabs,
      h(
        "div",
        { class: "results-cols" },
        h("section", { class: "panel scoreboard" }, h("div", { class: "row board-head" }, h("h3", { text: t("results.board", { n: r.roundId }) }), coins), board, spectators.length ? h("p", { class: "muted small", text: `${t("results.audience")}: ${spectators.map((e) => displayName(room.players.find((p) => p.id === e.id), e.name)).join(", ")}` }) : null),
        h("div", { class: "results-side" }, ceremony, shop ? h("section", { class: "shop-col" }, shop) : null, handlers.send && !room.bots?.solo ? botControls(room, handlers.send) : null),
      ),
      buttons,
    ),
  );
  if (!reducedMotion()) countUp(root);
}

/** Points count up from 0 over 600 ms (instant with reduced motion). */
function countUp(root: HTMLElement): void {
  const els = [...root.querySelectorAll<HTMLElement>(".pts[data-to]")];
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / 600);
    for (const el of els) el.textContent = `+${Math.round(Number(el.dataset.to) * (1 - (1 - k) ** 3))}`;
    if (k < 1 && root.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
