// Host bot controls and the connection panels (game-rooms, realtime-sync, add-solo-bots),
// interface v3 (redesign-game-ui D1, D4.21).
import { DEFAULT_LEVEL, LEVELS, RANDOM_LEVEL } from "../../shared/level/levels";
import type { ClientMsg, RoomView } from "../../shared/protocol";
import { hasMessage, t, type MessageKey } from "../i18n";
import type { ConnState } from "../net/socket";
import { clear, h } from "./dom";
import { icon, type IconName } from "./icons";

/** A player's display name: bots get their localized name (owner decision). */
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
  const seg = (label: string, options: [boolean, MessageKey, ClientMsg][]) =>
    h(
      "div",
      { class: "seg", role: "group", "aria-label": label },
      ...options.map(([on, key, msg]) => h("button", { type: "button", class: `choice${on ? " on" : ""}`, "aria-pressed": on ? "true" : "false", text: t(key), onclick: () => send(msg) })),
    );
  const canAdd = b.count < b.max && b.reservations === 0;
  const seekBox = h("input", { type: "checkbox", class: "check", ...(b.botsSeek ? { checked: true } : {}) }) as HTMLInputElement;
  seekBox.addEventListener("change", () => send({ v: 2, t: "setSeekerMode", mode: b.seekerMode, botsSeek: seekBox.checked }));
  const step = (ic: IconName, label: string, disabled: boolean, count: number) => {
    const btn = h("button", { type: "button", class: "icon-btn secondary", "aria-label": label, title: label, disabled, onclick: () => send({ v: 2, t: "setBots", count }) }) as HTMLButtonElement;
    btn.append(icon(ic));
    return btn;
  };
  return h(
    "div",
    { class: "panel-section bots" },
    h("h3", { class: "caption", text: t("bots.title") }),
    h(
      "div",
      { class: "setting stepper" },
      h("span", { class: "count", text: t("bots.count", { n: b.count }) }),
      h("span", { class: "row" }, step("minus", t("bots.remove"), b.count <= 0, b.count - 1), step("plus", t("bots.add"), !canAdd, b.count + 1)),
    ),
    b.reservations > 0 ? h("p", { class: "caption", text: t("bots.reserved") }) : null,
    h(
      "div",
      { class: "setting" },
      h("span", { text: t("solo.difficulty") }),
      seg(t("solo.difficulty"), [
        [b.difficulty === "easy", "bots.easy", { v: 2, t: "setBots", difficulty: "easy" }],
        [b.difficulty === "normal", "bots.normal", { v: 2, t: "setBots", difficulty: "normal" }],
        [b.difficulty === "hard", "bots.hard", { v: 2, t: "setBots", difficulty: "hard" }],
      ]),
    ),
    h(
      "div",
      { class: "setting" },
      h("span", { text: t("bots.whoSeeks") }),
      seg(t("bots.whoSeeks"), [
        [b.seekerMode === "rotate", "bots.rotate", { v: 2, t: "setSeekerMode", mode: "rotate" }],
        [b.seekerMode === "me", "bots.me", { v: 2, t: "setSeekerMode", mode: "me" }],
        [b.seekerMode === "notMe", "bots.notMe", { v: 2, t: "setSeekerMode", mode: "notMe" }],
      ]),
    ),
    // "Bots seek too" matters in take turns and in "never me" (D9: no bot seeks unless allowed); only
    // "always me" makes it moot.
    b.seekerMode !== "me" ? h("label", { class: "setting bots-seek" }, h("span", { text: t("bots.botsSeek") }), seekBox) : null,
  );
}

export interface ConnHandlers {
  playHere(): void;
  reload(): void;
  toStart(): void;
}

/** Connection overlays (redesign-game-ui D4.21): reconnecting is a small non-blocking line; the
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
      icon(ic, "i big"),
      h("h2", { text: title }),
      h("button", { type: "button", class: "primary big block", onclick: primary[1], text: primary[0] }),
      secondary ? h("button", { type: "button", class: "quiet", onclick: secondary[1], text: secondary[0] }) : null,
    );
  const box =
    state === "replaced"
      ? card("signal", t("conn.replaced"), [t("conn.playHere"), handlers.playHere])
      : state === "reload"
        ? card("replay", t("conn.reload"), [t("conn.reloadButton"), handlers.reload])
        : state === "update"
          ? card("replay", t("map.update"), [t("conn.reloadButton"), handlers.reload], [t("conn.toStart"), handlers.toStart])
        : state === "gone"
          ? card("close", t("conn.roomGone"), [t("conn.toStart"), handlers.toStart])
          : card("signal-off", t("conn.failed"), [t("conn.retry"), handlers.reload], [t("conn.toStart"), handlers.toStart]);
  root.append(box);
  (box.querySelector("button") as HTMLButtonElement | null)?.focus();
}

/** Shown while a tab with a stored token returns to its room (redesign-game-ui D4.21). */
export function rejoinCard(code: string): HTMLElement {
  return h("div", { class: "panel conn-card rejoin", role: "status" }, icon("signal", "i big"), h("h2", { text: t("conn.rejoining") }), h("p", { class: "muted", text: t("join.title", { code }) }));
}

/** A map's display name (its registry name key; the id when the key is unknown). */
export function mapName(id: string | undefined): string {
  if (!id) return "";
  if (id === RANDOM_LEVEL) return t("map.random");
  const key = LEVELS[id]?.name;
  return key && hasMessage(key) ? t(key as MessageKey) : id;
}

/** The text for a refused map choice (`level_refused`) or start (`no_map`), or null for other codes. */
export function mapRefusalText(code: string, params?: Record<string, unknown>): string | null {
  const reason = typeof params?.reason === "string" ? params.reason : "";
  const key = code === "level_refused" ? `map.reason.${reason}` : code === "no_map" ? `map.none.${reason}` : "";
  return key && hasMessage(key) ? t(key) : null;
}

/** Map choice is shown once the room offers more than one map (add-map-choice D5; one public map today). */
export function offersMapChoice(room: RoomView): boolean {
  return (room.maps?.length ?? 0) > 1;
}

/**
 * The map row (add-map-choice D5): each map's name and player range, plus «Random». The host picks
 * (a map the players connected now cannot play is disabled with why); others see the choice.
 */
export function mapRow(room: RoomView, send: ((msg: ClientMsg) => void) | undefined, next = false): HTMLElement | null {
  if (!offersMapChoice(room)) return null;
  const isHost = room.players.find((p) => p.id === room.self.id)?.host ?? false;
  const chosen = room.nextLevel ?? DEFAULT_LEVEL;
  const head = h(
    "h3",
    { class: "caption" },
    h("span", { text: next ? t("map.next", { map: mapName(chosen) }) : t("map.title") }),
    // The map just played, beside the next choice (review of PR #23).
    next && room.level ? h("span", { class: "map-current muted", text: ` · ${t("map.played", { map: mapName(room.level) })}` }) : null,
  );
  if (!isHost || !send) return h("div", { class: "panel-section maps", "data-maps": "" }, head, next ? null : h("p", { class: "map-chosen", text: mapName(chosen) }));
  const option = (id: string, reason?: string) => {
    const e = LEVELS[id];
    const on = id === chosen;
    const range = e ? t("map.players", { min: e.players.min, max: e.players.max }) : "";
    return h(
      "button",
      {
        type: "button",
        class: `choice map-choice${on ? " on" : ""}`,
        "aria-pressed": on ? "true" : "false",
        "data-map": id,
        disabled: !!reason && !on,
        title: reason ? t(`map.reason.${reason}` as MessageKey) : range,
        onclick: () => !on && send({ v: 2, t: "setLevel", level: id }),
      },
      h("span", { class: "map-name", text: mapName(id) }),
      range ? h("span", { class: "map-range", text: range }) : null,
    );
  };
  const current = room.maps!.find((m) => m.id === chosen);
  return h(
    "div",
    { class: "panel-section maps", "data-maps": "" },
    head,
    h("div", { class: "seg map-seg", role: "group", "aria-label": t("map.title") }, ...room.maps!.map((m) => option(m.id, m.reason)), option(RANDOM_LEVEL)),
    current?.reason ? h("p", { class: "caption map-reason", role: "status", text: t(`map.reason.${current.reason}` as MessageKey) }) : null,
    // Why each other map is disabled, in view (a disabled button shows no hover title on touch
    // screens; review of PR #23).
    ...room.maps!.filter((m) => m.reason && m.id !== chosen).map((m) => h("p", { class: "caption map-why", "data-map": m.id, text: `${mapName(m.id)}: ${t(`map.reason.${m.reason}` as MessageKey)}` })),
  );
}
