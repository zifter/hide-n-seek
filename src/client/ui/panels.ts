// Host bot controls and the connection panels (game-rooms, realtime-sync, bot-players), interface v3
// (redesign-game-ui D1, D4.21).
import { BOTS, INFECTION, ROOM } from "../../shared/constants";
import { infectionOn } from "../../shared/infection-switch";
import type { ClientMsg, PlayerView, ResultLine, RoomView, RoundMode } from "../../shared/protocol";
import { t, type MessageKey } from "./i18n";
import type { ConnState } from "../net/socket";
import { clear, h } from "./dom";
import { icon, type IconName } from "./icons";

/** A player's display name: bots get their localized name. */
export function displayName(p: Pick<PlayerView, "name" | "bot" | "botName"> | undefined, fallback = "?"): string {
  if (!p) return fallback;
  return p.bot && p.botName ? t(`bot.name.${p.botName}` as MessageKey) : p.name;
}

/** The name a result line was scored under: players who left are no longer in the room. */
export const lineName = (l: ResultLine | undefined): string => displayName(l && { name: l.name, bot: !!l.botName, ...(l.botName ? { botName: l.botName } : {}) });

export interface Choice {
  on: boolean;
  text: string;
  /** Finds the button again when the screen is drawn anew (keepFocus). */
  focus: string;
  disabled?: boolean;
  describedBy?: string;
  pick(): void;
}

/** One of a few values, side by side. */
export function choices(label: string, options: Choice[]): HTMLElement {
  return h("div", { class: "seg", role: "group", "aria-label": label }, ...options.map((o) => h("button", { type: "button", class: `choice${o.on ? " on" : ""}`, disabled: !!o.disabled, "aria-pressed": String(o.on), "aria-describedby": o.describedBy, "data-focus": o.focus, text: o.text, onclick: o.pick })));
}

/**
 * The mode of the next rounds: the host chooses, the others read it. Infection needs enough players; with fewer it says so
 * and cannot be chosen, and one that was chosen before waits for them.
 */
export function modeControl(room: RoomView, selfId: string, send: (msg: ClientMsg) => void): HTMLElement | null {
  if (!infectionOn()) return null;
  const chosen = room.settings.mode === "infection";
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  const now = room.players.filter((p) => p.connected).length;
  const few = now < INFECTION.minPlayers;
  const n = INFECTION.minPlayers;
  const note = h("p", { class: "caption mode-note", id: "mode-note", text: few ? (chosen ? t("mode.few", { n }) : isHost ? t("mode.needs", { n, now }) : "") : chosen || isHost ? t("mode.about") : "" });
  if (!isHost) return h("div", { class: "panel-section mode" }, h("div", { class: "setting" }, h("span", { text: t("mode.title") }), h("strong", { text: t(chosen ? "mode.infection" : "mode.hide") })), note.textContent ? note : null);
  const pick = (on: boolean, mode: RoundMode, disabled = false) => ({ on, text: t(`mode.${mode}`), focus: `mode-${mode}`, disabled, describedBy: "mode-note", pick: () => send({ t: "settings", mode }) });
  return h("div", { class: "panel-section mode" }, h("div", { class: "setting" }, h("span", { text: t("mode.title") }), choices(t("mode.title"), [pick(!chosen, "hide"), pick(chosen, "infection", few && !chosen)])), note);
}

const maxBots = (room: RoomView): number => Math.min(BOTS.maxBots, ROOM.maxPlayers - room.players.filter((p) => !p.bot).length);

/** How many the next round will have, with so many bots chosen; they are not all listed before it starts. */
export const playersNext = (room: RoomView, bots?: number): number => room.players.filter((p) => p.connected && !(p.bot && bots !== undefined)).length + Math.min(bots ?? 0, maxBots(room));

/**
 * The bots and who seeks, the same in the lobby and on the results screen: number of bots within the room limit, difficulty,
 * who seeks and whether bots seek. The host changes them, if the server has bots; the others read them. `asked`: the number
 * the host has asked for at this moment, before the room has it.
 */
export function botControls(room: RoomView, selfId: string, botsAvailable: boolean, send: (msg: ClientMsg) => void, asked: () => number = () => room.settings.bots): HTMLElement | null {
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  const s = room.settings;
  const bots = room.players.filter((p) => p.bot).length;
  if (!isHost) {
    const row = (label: MessageKey, value: string) => h("div", { class: "setting" }, h("span", { text: t(label) }), h("strong", { text: value }));
    const who = t(s.seekerMode === "turns" ? "bots.rotate" : s.seekerMode === "host" ? "room.hostSeeks" : "room.hostHides");
    return h("div", { class: "panel-section bots" }, bots ? row("solo.difficulty", t(`bots.${s.difficulty}`)) : null, row("bots.whoSeeks", bots && s.botsSeek && s.seekerMode !== "host" ? `${who} · ${t("room.botsToo")}` : who));
  }
  if (!botsAvailable) return null;
  const max = maxBots(room);
  /** What the next round gets: after a friend has gone, the bots that made way are only listed again when it starts. */
  const count = () => Math.min(asked(), max);
  const seg = (label: string, options: [boolean, MessageKey, ClientMsg][]) => choices(label, options.map(([on, key, msg]) => ({ on, text: t(key), focus: key, pick: () => send(msg) })));
  const seekBox = h("input", { type: "checkbox", class: "check", "data-focus": "bots-seek", ...(s.botsSeek ? { checked: true } : {}) }) as HTMLInputElement;
  seekBox.addEventListener("change", () => send({ t: "settings", botsSeek: seekBox.checked }));
  // The screen is not drawn anew between quick presses: each one counts from the number of that moment and shows its own.
  const step = (ic: IconName, label: string, by: number) => {
    const press = () => {
      send({ t: "settings", bots: Math.max(0, Math.min(max, count() + by)) });
      show();
    };
    const btn = h("button", { type: "button", class: "icon-btn secondary", "aria-label": label, title: label, "data-focus": `bots-${ic}`, onclick: press }) as HTMLButtonElement;
    btn.append(icon(ic));
    return btn;
  };
  const shown = h("span", { class: "count" });
  const [minus, plus] = [step("minus", t("bots.remove"), -1), step("plus", t("bots.add"), 1)];
  const show = () => {
    shown.textContent = t("bots.count", { n: count() });
    minus.disabled = count() <= 0;
    plus.disabled = count() >= max;
  };
  show();
  return h(
    "div",
    { class: "panel-section bots" },
    h("h3", { class: "caption", text: t("bots.title") }),
    h("div", { class: "setting stepper" }, shown, h("span", { class: "row" }, minus, plus)),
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
