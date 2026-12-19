// Lobby, results, pause and connection panels (game-rooms, round-lifecycle, realtime-sync).
import { ROOM } from "../../shared/constants";
import type { RoomView } from "../../shared/protocol";
import type { Outcome } from "../../shared/state";
import { LANGS, getLang, setLang, t, type MessageKey } from "../i18n";
import type { ConnState } from "../net/socket";
import type { Settings } from "../settings";
import { clear, colorHex, h } from "./dom";
import { icon, type IconName } from "./icons";
import { debugState, setDebugToggle } from "./debug";
import { PALETTE } from "../../shared/constants";

/** A player's display name: bots get their localized cute name (owner decision). */
export function displayName(p: { name: string; bot?: string } | undefined, fallback = "?"): string {
  if (!p) return fallback;
  return p.bot ? t(p.bot as MessageKey) : p.name;
}

export function playerList(room: RoomView, scores = false): HTMLElement {
  const ul = h("ul", { class: "players" });
  for (const p of room.players) {
    ul.append(
      h(
        "li",
        { class: p.connected ? "" : "offline" },
        h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }),
        h("span", { class: "pname", text: displayName(p) }),
        p.bot ? h("span", { class: "badge bot", text: t("bot.badge") }) : null,
        p.id === room.self.id ? h("span", { class: "badge", text: t("lobby.you") }) : null,
        p.host ? h("span", { class: "badge host", text: t("lobby.host") }) : null,
        p.leader ? h("span", { class: "badge", text: t("lobby.leader") }) : null,
        !p.connected ? h("span", { class: "badge", text: t("lobby.offline") }) : null,
        scores ? h("span", { class: "score", text: String(p.score) }) : null,
      ),
    );
  }
  return ul;
}

export interface ConnHandlers {
  playHere(): void;
  reload(): void;
  toStart(): void;
}

/** Connection overlays (redesign-game-ui D4.21): reconnecting is a small non-blocking bug; the
 * blocking states are one card each with the action that resolves it. */
export function renderConn(root: HTMLElement, state: ConnState, handlers: ConnHandlers): void {
  clear(root);
  root.hidden = state === "open" || state === "connecting";
  if (root.hidden) return;
  if (state === "reconnecting") {
    root.className = "conn toast";
    root.setAttribute("role", "status");
    root.append(icon("signal"), h("span", { text: t("conn.reconnecting") }));
    return;
  }
  root.className = "conn modal";
  const card = (ic: IconName, title: string, primary: [string, () => void], secondary?: [string, () => void]) =>
    h(
      "div",
      { class: "panel conn-card", role: "alertdialog", "aria-label": title },
      h("span", { class: "emblem" }, icon(ic)),
      h("h2", { text: title }),
      h("button", { type: "button", class: "primary big", onclick: primary[1], text: primary[0] }),
      secondary ? h("button", { type: "button", class: "link", onclick: secondary[1], text: secondary[0] }) : null,
    );
  const box =
    state === "replaced"
      ? card("signal", t("conn.replaced"), [t("conn.playHere"), handlers.playHere])
      : state === "reload"
        ? card("replay", t("conn.reload"), [t("conn.reloadButton"), handlers.reload])
        : state === "gone"
          ? card("close", t("conn.roomGone"), [t("conn.toStart"), handlers.toStart])
          : card("wifi-off", t("conn.failed"), [t("conn.retry"), handlers.reload], [t("conn.toStart"), handlers.toStart]);
  root.append(box);
  (box.querySelector("button") as HTMLButtonElement | null)?.focus();
}

/** Shown while a tab with a stored token returns to its room (redesign-game-ui D4.21). */
export function rejoinCard(code: string): HTMLElement {
  return h("div", { class: "panel conn-card rejoin", role: "status" }, h("span", { class: "emblem" }, icon("signal")), h("h2", { text: t("conn.rejoining") }), h("p", { class: "muted", text: t("join.title", { code }) }));
}
