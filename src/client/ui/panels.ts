// Host bot controls and the connection panels (game-rooms, realtime-sync, bot-players), interface v3
// (redesign-game-ui D1, D4.21).
import { BOTS, ROOM } from "../../shared/constants";
import type { ClientMsg, PlayerView, RoomView } from "../../shared/protocol";
import { t, type MessageKey } from "./i18n";
import type { ConnState } from "../net/socket";
import { clear, h } from "./dom";
import { icon, type IconName } from "./icons";

/** A player's display name: bots get their localized name. */
export function displayName(p: Pick<PlayerView, "name" | "bot" | "botName"> | undefined, fallback = "?"): string {
  if (!p) return fallback;
  return p.bot && p.botName ? t(`bot.name.${p.botName}` as MessageKey) : p.name;
}

/**
 * Host room controls, the same in the lobby and on the results screen: number of bots within the
 * room limit, difficulty, who seeks and whether bots seek. Only the host sees them, and only when
 * the server has bots.
 */
export function botControls(room: RoomView, selfId: string, botsAvailable: boolean, send: (msg: ClientMsg) => void): HTMLElement | null {
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  if (!botsAvailable || !isHost) return null;
  const s = room.settings;
  const bots = room.players.filter((p) => p.bot).length;
  const humans = room.players.length - bots;
  const max = Math.min(BOTS.maxBots, ROOM.maxPlayers - humans);
  const seg = (label: string, options: [boolean, MessageKey, ClientMsg][]) =>
    h(
      "div",
      { class: "seg", role: "group", "aria-label": label },
      ...options.map(([on, key, msg]) => h("button", { type: "button", class: `choice${on ? " on" : ""}`, "aria-pressed": on ? "true" : "false", text: t(key), onclick: () => send(msg) })),
    );
  const seekBox = h("input", { type: "checkbox", class: "check", ...(s.botsSeek ? { checked: true } : {}) }) as HTMLInputElement;
  seekBox.addEventListener("change", () => send({ t: "settings", botsSeek: seekBox.checked }));
  const step = (ic: IconName, label: string, disabled: boolean, count: number) => {
    const btn = h("button", { type: "button", class: "icon-btn secondary", "aria-label": label, title: label, disabled, onclick: () => send({ t: "settings", bots: count }) }) as HTMLButtonElement;
    btn.append(icon(ic));
    return btn;
  };
  return h(
    "div",
    { class: "panel-section bots" },
    h("h3", { class: "caption", text: t("bots.title") }),
    h("div", { class: "setting stepper" }, h("span", { class: "count", text: t("bots.count", { n: bots }) }), h("span", { class: "row" }, step("minus", t("bots.remove"), bots <= 0, bots - 1), step("plus", t("bots.add"), bots >= max, bots + 1))),
    h(
      "div",
      { class: "setting" },
      h("span", { text: t("solo.difficulty") }),
      seg(t("solo.difficulty"), [
        [s.difficulty === "easy", "bots.easy", { t: "settings", difficulty: "easy" }],
        [s.difficulty === "normal", "bots.normal", { t: "settings", difficulty: "normal" }],
        [s.difficulty === "hard", "bots.hard", { t: "settings", difficulty: "hard" }],
      ]),
    ),
    h(
      "div",
      { class: "setting" },
      h("span", { text: t("bots.whoSeeks") }),
      seg(t("bots.whoSeeks"), [
        [s.seekerMode === "turns", "bots.rotate", { t: "settings", seekerMode: "turns" }],
        [s.seekerMode === "host", "bots.me", { t: "settings", seekerMode: "host" }],
        [s.seekerMode === "notHost", "bots.notMe", { t: "settings", seekerMode: "notHost" }],
      ]),
    ),
    s.seekerMode !== "host" ? h("label", { class: "setting bots-seek" }, h("span", { text: t("bots.botsSeek") }), seekBox) : null,
  );
}

export interface ConnHandlers {
  playHere(): void;
  reload(): void;
  toStart(): void;
}

/** Connection overlays: reconnecting is a small non-blocking line; the blocking states are one card each. */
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
      icon(ic, "i big"),
      h("h2", { text: title }),
      h("button", { type: "button", class: "primary big block", onclick: primary[1], text: primary[0] }),
      secondary ? h("button", { type: "button", class: "quiet", onclick: secondary[1], text: secondary[0] }) : null,
    );
  const box =
    state === "replaced"
      ? card("signal", t("conn.replaced"), [t("conn.playHere"), handlers.playHere], [t("conn.toStart"), handlers.toStart])
      : state === "reload"
        ? card("replay", t("conn.reload"), [t("conn.reloadButton"), handlers.reload])
        : state === "gone"
          ? card("close", t("conn.roomGone"), [t("conn.toStart"), handlers.toStart])
          : card("signal", t("conn.failed"), [t("conn.retry"), handlers.reload], [t("conn.toStart"), handlers.toStart]);
  root.append(box);
  (box.querySelector("button") as HTMLButtonElement | null)?.focus();
}
