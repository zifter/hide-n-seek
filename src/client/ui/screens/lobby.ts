// Lobby (redesign-game-ui D4.6): the code as LED tiles, copy and share, the contestant list with
// markers, the start button with its reason (host) or the waiting bug (guests), and the art bar.
// Host controls follow `host` in each room state, so a host change moves them at the next state.
import { PALETTE, ROOM } from "../../../shared/constants";
import type { ClientMsg, PlayerInfo, RoomView } from "../../../shared/protocol";
import { t, type MessageKey } from "../../i18n";
import { clear, colorHex, h } from "../dom";
import { icon } from "../icons";
import { bug, iconButton } from "./common";
import { botControls } from "../panels";

export interface LobbyHandlers {
  start(): void;
  copyLink(): Promise<boolean>;
  /** Present where the device can share (navigator.share). */
  share?: () => void;
  /** Host bot settings (setBots / setSeekerMode, add-solo-bots D11). */
  send?(msg: ClientMsg): void;
}

/** A player's display name: bots get their localized name. */
export function displayName(p: { name: string; bot?: string } | undefined, fallback = "?"): string {
  if (!p) return fallback;
  return p.bot ? t(p.bot as MessageKey) : p.name;
}

export function playerRow(p: PlayerInfo, selfId: string, extra?: Node | null): HTMLElement {
  const chip = (text: string, cls = "") => h("span", { class: `badge ${cls}`.trim(), text });
  const crown = p.host ? h("span", { class: "badge host" }, icon("crown"), t("lobby.host")) : null;
  return h(
    "li",
    { class: p.connected ? "" : "offline" },
    h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }),
    h("span", { class: "pname", text: displayName(p), title: displayName(p) }),
    p.id === selfId ? chip(t("lobby.you"), "you") : null,
    crown,
    p.bot ? chip(t("bot.badge"), "bot") : null,
    p.leaving ? chip(t("bot.leaving")) : null,
    p.waiting ? chip(t("bot.waiting")) : null,
    p.leader ? chip(t("lobby.leader")) : null,
    !p.connected ? chip(t("lobby.offline"), "off") : null,
    extra ?? null,
  );
}

export function renderLobby(root: HTMLElement, room: RoomView, handlers: LobbyHandlers, copied: boolean, art?: number): void {
  clear(root);
  const me = room.self.id;
  const isHost = room.players.find((p) => p.id === me)?.host ?? false;
  const connected = room.players.filter((p) => p.connected).length;
  const tiles = h("div", { class: "code-tiles", "aria-label": `${t("lobby.code")}: ${room.code.split("").join(" ")}` });
  for (const ch of room.code) tiles.append(h("span", { class: "led", text: ch }));
  const canStart = connected >= ROOM.minPlayersToStart;
  const reason = !canStart ? t("lobby.needTwo") : connected < ROOM.recommendedPlayers ? t("lobby.recommend4") : "";
  const list = h("ul", { class: "players" });
  for (const p of room.players) list.append(playerRow(p, me));
  root.append(
    h(
      "div",
      { class: "lobby-grid" },
      h(
        "section",
        { class: "panel lobby-code" },
        h("span", { class: "muted", text: t("lobby.code") }),
        tiles,
        h(
          "div",
          { class: "row lobby-actions" },
          iconButton(copied ? "check" : "copy", copied ? t("lobby.copied") : t("lobby.copyLink"), { onclick: () => void handlers.copyLink() }),
          handlers.share ? iconButton("share", t("lobby.share"), { onclick: handlers.share }) : null,
        ),
        art !== undefined && art < 1
          ? h("div", { class: "art-row" }, h("span", { class: "muted small", text: `${t("lobby.art")} ${Math.round(art * 100)}%` }), h("div", { class: "led-bar", role: "progressbar", "aria-valuenow": Math.round(art * 100), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${Math.round(art * 100)}%` })))
          : null,
      ),
      h(
        "section",
        { class: "panel lobby-players" },
        h("h2", {}, t("lobby.players"), h("span", { class: "muted count", text: ` ${room.players.length}/${ROOM.maxPlayers}` })),
        list,
        isHost
          ? iconButton("play", t("lobby.start"), { class: "primary big", disabled: !canStart, onclick: handlers.start, "aria-describedby": reason ? "lobby-reason" : undefined })
          : h("div", { class: "wait" }, bug(t("lobby.waitHost"), "live")),
        reason ? h("p", { class: "note", id: "lobby-reason", text: reason }) : null,
        isHost && room.bots?.available && connected < ROOM.recommendedPlayers ? h("p", { class: "note", text: t("bots.offer") }) : null,
        handlers.send ? botControls(room, handlers.send) : null,
      ),
    ),
  );
}
