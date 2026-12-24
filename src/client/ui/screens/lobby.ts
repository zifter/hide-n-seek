// Lobby (redesign-game-ui D4.6, interface v3): the room code large, copy and share, the rules in a
// few lines, the player list as rows with quiet marks, the room settings, and the start button
// with its reason (host) or the waiting line (guests). Host controls follow `host` in each state.
import { PALETTE, ROOM } from "../../../shared/constants";
import type { ClientMsg, PlayerView, RoomView } from "../../../shared/protocol";
import { rulesOf } from "../../../shared/room-rules";
import { t, type MessageKey } from "../i18n";
import { clear, colorHex, h } from "../dom";
import { icon } from "../icons";
import { displayName } from "../panels";
import { lacks, roomSettings, type Fold } from "../room-settings";
import { iconButton } from "./common";

export interface LobbyHandlers {
  start(): void;
  copyLink(): Promise<boolean>;
  share?: () => void;
  send(msg: ClientMsg): void;
  /** The rules of the round in the settings are open. */
  fold: Fold;
}

export function playerRow(p: PlayerView, selfId: string): HTMLElement {
  const mark = (text: string, ic?: Parameters<typeof icon>[0], cls = "") => h("span", { class: `mark ${cls}`.trim() }, ic ? icon(ic) : null, h("span", { text }));
  return h(
    "li",
    { class: `row${p.connected ? "" : " offline"}` },
    h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }),
    h("span", { class: "pname", text: displayName(p), title: displayName(p) }),
    p.id === selfId ? mark(t("lobby.you"), undefined, "you") : null,
    h("span", { class: "grow" }),
    p.bot ? mark(t("bot.badge"), "bot", "bot") : null,
    p.host ? mark(t("lobby.host"), "host", "host") : null,
    !p.connected ? mark(t("lobby.offline"), "signal", "off") : null,
  );
}

export function renderLobby(root: HTMLElement, room: RoomView, selfId: string, botsAvailable: boolean, handlers: LobbyHandlers, copied: boolean): void {
  clear(root);
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  const players = room.players.filter((p) => p.connected).length;
  const canStart = players >= ROOM.minPlayersToStart;
  const reason = !canStart ? t("lobby.needTwo") : players < ROOM.recommendedPlayers ? t("lobby.recommend4") : "";
  const list = h("ul", { class: "rows players" });
  for (const p of room.players) list.append(playerRow(p, selfId));
  const rule = (ic: Parameters<typeof icon>[0], key: MessageKey) => h("li", {}, icon(ic), h("span", { text: t(key) }));
  root.append(
    h(
      "div",
      { class: "lobby-grid" },
      h(
        "section",
        { class: "lobby-code" },
        h("span", { class: "caption", text: t("lobby.code") }),
        h("div", { class: "room-code", "aria-label": `${t("lobby.code")}: ${room.code.split("").join(" ")}`, text: room.code }),
        h(
          "div",
          { class: "row lobby-actions" },
          iconButton(copied ? "check" : "copy", copied ? t("lobby.copied") : t("lobby.copyLink"), { class: "secondary", onclick: () => void handlers.copyLink() }),
          handlers.share ? iconButton("share", t("lobby.share"), { class: "secondary", onclick: handlers.share }) : null,
        ),
        h("p", { class: "muted small", text: t("lobby.help") }),
        room.settings.mode === "infection"
          ? h("ul", { class: "how" }, rule("net", "lobby.rule.infectionCat"), rule("mouse", "lobby.rule.infectionWin"), rule("hole", lacks(rulesOf(room.settings.rules)).shop ? "lobby.rule.infectionCheeseOnly" : "lobby.rule.infectionCheese"), rule("mask", "lobby.rule.mask"))
          : h("ul", { class: "how" }, rule("hole", "lobby.rule.cheese"), rule("mask", "lobby.rule.mask"), rule("net", lacks(rulesOf(room.settings.rules)).cage ? "lobby.rule.net" : "lobby.rule.cage")),
      ),
      h(
        "section",
        { class: "lobby-players" },
        h("h2", { class: "list-head" }, h("span", { text: t("lobby.players") }), h("span", { class: "muted count", text: `${room.players.length}/${ROOM.maxPlayers}` })),
        list,
        roomSettings(room, selfId, botsAvailable, handlers.send, handlers.fold),
        h(
          "div",
          { class: "lobby-foot" },
          reason ? h("p", { class: "caption", id: "lobby-reason", text: reason }) : null,
          isHost && botsAvailable && players < ROOM.recommendedPlayers ? h("p", { class: "caption", text: t("bots.offer") }) : null,
          isHost
            ? h("button", { type: "button", class: "primary big block", disabled: !canStart || room.starting, onclick: handlers.start, "aria-describedby": reason ? "lobby-reason" : undefined, text: t(room.starting ? "lobby.art" : "lobby.start") })
            : h("p", { class: "wait", role: "status", text: t(room.starting ? "lobby.art" : "lobby.waitHost") }),
        ),
      ),
    ),
  );
}
