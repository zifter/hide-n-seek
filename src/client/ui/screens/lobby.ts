// Lobby (redesign-game-ui D4.6, interface v3): the room code large, copy and share, three lines of
// rules for newcomers, the player list as rows with quiet marks, the host's bot controls, and the
// start button with its reason (host) or the waiting line (guests), and the art bar.
// Host controls follow `host` in each room state, so a host change moves them at the next state.
import { PALETTE, ROOM } from "../../../shared/constants";
import type { ClientMsg, PlayerInfo, RoomView } from "../../../shared/protocol";
import { t, type MessageKey } from "../../i18n";
import { clear, colorHex, h } from "../dom";
import { icon } from "../icons";
import { iconButton } from "./common";
import { botControls, mapRow } from "../panels";

export interface LobbyHandlers {
  start(): void;
  copyLink(): Promise<boolean>;
  /** Present where the device can share (navigator.share). */
  share?: () => void;
  /** Host bot settings (setBots / setSeekerMode, add-solo-bots D11). */
  send?(msg: ClientMsg): void;
  /** Why the last map choice or start was refused (add-map-choice), shown by the start button. */
  status?: string | null;
}

export { displayName } from "../panels";
import { displayName } from "../panels";

export function playerRow(p: PlayerInfo, selfId: string, extra?: Node | null): HTMLElement {
  const mark = (text: string, ic?: Parameters<typeof icon>[0], cls = "") => h("span", { class: `mark ${cls}`.trim() }, ic ? icon(ic) : null, h("span", { text }));
  return h(
    "li",
    { class: `row${p.connected ? "" : " offline"}` },
    h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }),
    h("span", { class: "pname", text: displayName(p), title: displayName(p) }),
    p.id === selfId ? mark(t("lobby.you"), undefined, "you") : null,
    h("span", { class: "grow" }),
    p.leader ? mark(t("lobby.leader")) : null,
    p.leaving ? mark(t("bot.leaving")) : null,
    p.waiting ? mark(t("bot.waiting")) : null,
    p.bot ? mark(t("bot.badge"), "bot", "bot") : null,
    p.host ? mark(t("lobby.host"), "host", "host") : null,
    !p.connected ? mark(t("lobby.offline"), "signal", "off") : null,
    extra ?? null,
  );
}

export function renderLobby(root: HTMLElement, room: RoomView, handlers: LobbyHandlers, copied: boolean, art?: number): void {
  clear(root);
  const me = room.self.id;
  const isHost = room.players.find((p) => p.id === me)?.host ?? false;
  const connected = room.players.filter((p) => p.connected).length;
  const canStart = connected >= ROOM.minPlayersToStart;
  const reason = !canStart ? t("lobby.needTwo") : connected < ROOM.recommendedPlayers ? t("lobby.recommend4") : "";
  const list = h("ul", { class: "rows players" });
  for (const p of room.players) list.append(playerRow(p, me));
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
        art !== undefined && art < 1
          ? h("div", { class: "art-row" }, h("span", { class: "caption", text: `${t("lobby.art")} ${Math.round(art * 100)}%` }), h("div", { class: "bar", role: "progressbar", "aria-valuenow": Math.round(art * 100), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${Math.round(art * 100)}%` })))
          : null,
        h("ul", { class: "how" }, rule("cheese", "lobby.rule.cheese"), rule("mask", "lobby.rule.mask"), rule("net", "lobby.rule.net")),
      ),
      h(
        "section",
        { class: "lobby-players" },
        h("h2", { class: "list-head" }, h("span", { text: t("lobby.players") }), h("span", { class: "muted count", text: `${room.players.length}/${ROOM.maxPlayers}` })),
        list,
        mapRow(room, handlers.send),
        handlers.send ? botControls(room, handlers.send) : null,
        h(
          "div",
          { class: "lobby-foot" },
          handlers.status ? h("p", { class: "caption panel-status", role: "alert", text: handlers.status }) : null,
          reason ? h("p", { class: "caption", id: "lobby-reason", text: reason }) : null,
          isHost && room.bots?.available && connected < ROOM.recommendedPlayers ? h("p", { class: "caption", text: t("bots.offer") }) : null,
          isHost
            ? h("button", { type: "button", class: "primary big block", disabled: !canStart, onclick: handlers.start, "aria-describedby": reason ? "lobby-reason" : undefined, text: t("lobby.start") })
            : h("p", { class: "wait", role: "status", text: t("lobby.waitHost") }),
        ),
      ),
    ),
  );
}
