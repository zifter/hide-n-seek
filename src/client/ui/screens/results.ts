// Results (redesign-game-ui D4.17, interface v3): the outcome in one line and the scoreboard as rows
// (my row first). With bots the next round starts by itself after a few seconds, and the host's
// button starts it at once (owner rule).
import { PALETTE } from "../../../shared/constants";
import { earnsParticipation } from "../../../shared/economy";
import type { ClientMsg, Outcome, ResultLine, RoomView } from "../../../shared/protocol";
import { t, type MessageKey } from "../i18n";
import { clear, colorHex, h } from "../dom";
import { icon, type IconName } from "../icons";
import { botControls, displayName } from "../panels";

export const OUTCOME_KEY: Record<Outcome, MessageKey> = {
  seeker: "results.seeker",
  hiders: "results.hiders",
  cheese: "results.cheese",
  aborted: "results.abandoned",
  empty: "results.none",
  cold: "results.cold",
};

export interface ResultsHandlers {
  next(): void;
  lobby(): void;
  send(msg: ClientMsg): void;
  /** Solo rooms: reopen the solo panel; its confirm sends the settings and the next round. */
  changeSettings?(): void;
  /** My coins; null in a room without them. */
  coins?: number | null;
  /** Seconds until the next round starts by itself, or null. */
  autoNextIn(): number | null;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function statusText(e: ResultLine): string {
  const status = fateText(e);
  return e.cheese > 0 ? `${status} · ${t("results.cheeseCount", { n: e.cheese })}` : status;
}

function fateText(e: ResultLine): string {
  if (e.role === "seeker") return t("role.seeker");
  if (e.forfeited) return t("results.forfeitedAt", { s: clock(e.caughtAt ?? 0) });
  if (e.caughtAt !== null) return t("results.caughtAt", { s: clock(e.caughtAt) });
  return t("results.survived");
}

export function renderResults(root: HTMLElement, room: RoomView, selfId: string, botsAvailable: boolean, handlers: ResultsHandlers): () => void {
  clear(root);
  const r = room.results;
  if (!r) return () => {};
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  // Everyone in the room with the most points, once somebody has any.
  const top = Math.max(0, ...room.players.map((p) => p.score));
  const mine = r.lines.find((l) => l.id === selfId);
  const purse =
    handlers.coins == null
      ? null
      : h(
          "div",
          { class: "results-sub" },
          h("span", { class: "wallet", "aria-label": `${t("shop.coins")}: ${handlers.coins}` }, icon("coin"), h("span", { text: String(handlers.coins) })),
          r.coins && mine && earnsParticipation(mine, r.outcome) ? h("span", { class: "caption coins-note", text: t("results.coins", { n: r.coins }) }) : null,
        );
  const lines = [...r.lines].sort((a, b) => (a.id === selfId ? -1 : b.id === selfId ? 1 : b.round - a.round));
  const board = h("ol", { class: "board" }, h("li", { class: "board-head", "aria-hidden": "true" }, h("span", {}), h("span", { text: t("lobby.players") }), h("span", { class: "status", text: "" }), h("span", { class: "pts", text: t("results.round") }), h("span", { class: "total", text: t("results.total") })));
  for (const e of lines) {
    // Who it was comes from the result line itself: players who left are no longer in the roster.
    const p = room.players.find((x) => x.id === e.id);
    const who = { name: e.name, bot: !!e.botName, ...(e.botName ? { botName: e.botName } : {}) };
    const statusIcon: IconName = e.role === "seeker" ? "cat" : e.forfeited ? "leave" : e.caughtAt !== null ? "net" : "hole";
    board.append(
      h(
        "li",
        { class: e.id === selfId ? "me" : "" },
        h("span", { class: "dot", style: `background:${colorHex(PALETTE[e.color] ?? 0xffffff)}` }),
        h("span", { class: "pname", text: displayName(who) }, who.bot ? icon("bot", "i bot-mark", t("bot.badge")) : null, p && top > 0 && p.score === top ? h("span", { class: "mark", text: t("lobby.leader") }) : null),
        h("span", { class: "status" }, icon(statusIcon), h("span", { text: statusText(e) })),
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
  const buttons = isHost
    ? h(
        "div",
        { class: "results-buttons" },
        auto,
        h("span", { class: "grow" }),
        room.settings.solo ? null : h("button", { type: "button", class: "secondary big", onclick: handlers.lobby, text: t("results.toLobby") }),
        room.settings.solo && handlers.changeSettings ? h("button", { type: "button", class: "secondary big", disabled: room.starting, onclick: handlers.changeSettings, text: t("solo.change") }) : null,
        h("button", { type: "button", class: "primary big", disabled: room.starting, onclick: handlers.next, text: t(room.starting ? "lobby.art" : "results.next") }),
      )
    : h("div", { class: "results-buttons" }, auto, h("span", { class: "grow" }), h("p", { class: "wait", role: "status", text: t(room.starting ? "lobby.art" : "results.waitHost") }));
  root.append(
    h(
      "div",
      { class: "results-screen", "data-tab": "board" },
      h("header", { class: "results-head" }, h("span", { class: "caption", text: t("results.board", { n: r.round }) }), h("h2", { class: "results-title", text: t(OUTCOME_KEY[r.outcome]) }), purse),
      h("div", { class: "results-cols" }, h("section", { class: "scoreboard" }, board), h("div", { class: "results-side" }, room.settings.solo ? null : botControls(room, selfId, botsAvailable, handlers.send))),
      buttons,
    ),
  );
  return () => window.clearInterval(timer);
}
