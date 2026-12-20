// Lobby, results, pause and connection panels (game-rooms, round-lifecycle, realtime-sync).
import { ROOM } from "../../shared/constants";
import type { ClientMsg, RoomView } from "../../shared/protocol";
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

/**
 * Host room controls (add-solo-bots D11, D12), the same in the lobby and on the results screen:
 * number of bots within capacity, difficulty, who seeks and whether bots seek. Only the host sees
 * them, and only when the room can have bots. A request the server rejects leaves the shown value
 * as the next room state says.
 */
export function botControls(room: RoomView, send: (msg: ClientMsg) => void): HTMLElement | null {
  const b = room.bots;
  const isHost = room.players.find((p) => p.id === room.self.id)?.host ?? false;
  if (!b || !b.available || !isHost) return null;
  const choice = (on: boolean, key: MessageKey, msg: ClientMsg) =>
    h("button", { type: "button", class: `choice${on ? " on" : ""}`, "aria-pressed": on ? "true" : "false", text: t(key), onclick: () => send(msg) });
  const canAdd = b.count < b.max && b.reservations === 0;
  const seekBox = h("input", { type: "checkbox", ...(b.botsSeek ? { checked: true } : {}) }) as HTMLInputElement;
  seekBox.addEventListener("change", () => send({ v: 2, t: "setSeekerMode", mode: b.seekerMode, botsSeek: seekBox.checked }));
  return h(
    "div",
    { class: "panel-section bots" },
    h("h3", { text: t("bots.title") }),
    h(
      "div",
      { class: "row stepper" },
      h("button", { type: "button", "aria-label": t("bots.remove"), disabled: b.count <= 0, text: "−", onclick: () => send({ v: 2, t: "setBots", count: b.count - 1 }) }),
      h("span", { class: "count", text: t("bots.count", { n: b.count }) }),
      h("button", { type: "button", "aria-label": t("bots.add"), disabled: !canAdd, text: "+", onclick: () => send({ v: 2, t: "setBots", count: b.count + 1 }) }),
    ),
    b.reservations > 0 ? h("p", { class: "note", text: t("bots.reserved") }) : null,
    h(
      "div",
      { class: "row" },
      choice(b.difficulty === "easy", "bots.easy", { v: 2, t: "setBots", difficulty: "easy" }),
      choice(b.difficulty === "normal", "bots.normal", { v: 2, t: "setBots", difficulty: "normal" }),
      choice(b.difficulty === "hard", "bots.hard", { v: 2, t: "setBots", difficulty: "hard" }),
    ),
    h("span", { class: "muted", text: t("bots.whoSeeks") }),
    h(
      "div",
      { class: "row" },
      choice(b.seekerMode === "rotate", "bots.rotate", { v: 2, t: "setSeekerMode", mode: "rotate" }),
      choice(b.seekerMode === "me", "bots.me", { v: 2, t: "setSeekerMode", mode: "me" }),
      choice(b.seekerMode === "notMe", "bots.notMe", { v: 2, t: "setSeekerMode", mode: "notMe" }),
    ),
    // "Bots seek too" matters in take turns and in "never me" (D9: no bot seeks unless allowed); only
    // "always me" makes it moot.
    b.seekerMode !== "me" ? h("label", { class: "row bots-seek" }, seekBox, h("span", { text: t("bots.botsSeek") })) : null,
  );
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
        p.leaving ? h("span", { class: "badge", text: t("bot.leaving") }) : null,
        p.waiting ? h("span", { class: "badge", text: t("bot.waiting") }) : null,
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
