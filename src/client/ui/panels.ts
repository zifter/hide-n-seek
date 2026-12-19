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

const OUTCOME_KEY: Record<Outcome, MessageKey> = {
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
  /** Extra sections (the shop), appended by the economy UI. */
  extra?: (room: RoomView) => HTMLElement | null;
}

export function renderResults(root: HTMLElement, room: RoomView, handlers: ResultsHandlers): void {
  clear(root);
  const r = room.results;
  if (!r) return;
  const isHost = room.players.find((p) => p.id === room.self.id)?.host ?? false;
  const rows = h("table", { class: "results-table" });
  rows.append(h("tr", {}, h("th", { text: "" }), h("th", { text: "" }), h("th", { text: t("results.round") }), h("th", { text: t("results.total") })));
  for (const e of r.entries) {
    const total = room.players.find((p) => p.id === e.id)?.score;
    const status =
      e.role === "seeker"
        ? t("role.seeker")
        : e.role === "spectator"
          ? t("role.spectator")
          : e.status === "caught"
            ? t("results.caughtAt", { s: e.at ?? 0 })
            : e.status === "forfeited"
              ? t("results.forfeitedAt", { s: e.at ?? 0 })
              : t("results.survived");
    rows.append(
      h(
        "tr",
        { class: e.id === room.self.id ? "me" : "" },
        h("td", { text: displayName(room.players.find((p) => p.id === e.id), e.name) }),
        h("td", { class: "muted" }, status, e.cheese ? ` · ${t("results.cheeseCount", { n: e.cheese })}` : ""),
        h("td", { class: "num", text: `+${e.points}` }),
        h("td", { class: "num", text: total === undefined ? "–" : String(total) }),
      ),
    );
  }
  const board = [...room.players].sort((a, b) => b.score - a.score);
  root.append(
    h(
      "div",
      { class: "panel results" },
      h("h2", { text: t(OUTCOME_KEY[r.outcome]) }),
      h("p", { class: "muted", text: t("results.delivered", { n: r.delivered }) }),
      r.coins ? h("p", { class: "note", text: t("results.coins", { n: r.coins }) }) : null,
      rows,
      h("ol", { class: "leaderboard" }, ...board.map((p) => h("li", {}, h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }), h("span", { text: p.name }), h("span", { class: "score", text: String(p.score) })))),
      handlers.extra?.(room) ?? null,
      isHost
        ? h(
            "div",
            { class: "row" },
            h("button", { type: "button", class: "primary big", onclick: handlers.next, text: t("results.next") }),
            h("button", { type: "button", onclick: handlers.lobby, text: t("results.toLobby") }),
          )
        : h("p", { class: "muted", text: t("results.waitHost") }),
    ),
  );
}

export interface PauseHandlers {
  resume(): void;
  leave(): void;
  change(s: Settings): void;
}

export function renderPause(root: HTMLElement, settings: Settings, handlers: PauseHandlers, touch: boolean): void {
  clear(root);
  const s = { ...settings };
  const slider = (key: "mouseSensitivity" | "touchSensitivity", label: MessageKey) => {
    const input = h("input", { type: "range", min: 0.2, max: 3, step: 0.1, value: s[key] }) as HTMLInputElement;
    input.addEventListener("input", () => {
      s[key] = Number(input.value);
      handlers.change({ ...s });
    });
    return h("label", { class: "setting" }, h("span", { text: t(label) }), input);
  };
  const quality = h("select", { "aria-label": t("settings.quality") }) as HTMLSelectElement;
  for (const q of ["auto", "low", "medium", "high"] as const) quality.append(h("option", { value: q, text: t(`settings.quality.${q}`), selected: s.quality === q }));
  quality.addEventListener("change", () => {
    s.quality = quality.value as Settings["quality"];
    handlers.change({ ...s });
  });
  const devCheck = (key: "fps" | "stats", label: MessageKey) => {
    const input = h("input", { type: "checkbox", checked: debugState()[key] }) as HTMLInputElement;
    input.addEventListener("change", () => setDebugToggle(key, input.checked));
    return h("label", { class: "setting check" }, input, h("span", { text: t(label) }));
  };
  const check = (key: "invertY" | "toggleCrouch", label: MessageKey) => {
    const input = h("input", { type: "checkbox", checked: s[key] }) as HTMLInputElement;
    input.addEventListener("change", () => {
      s[key] = input.checked;
      handlers.change({ ...s });
    });
    return h("label", { class: "setting check" }, input, h("span", { text: t(label) }));
  };
  const lang = h("div", { class: "lang" }, ...LANGS.map((l) => h("button", { type: "button", class: l === getLang() ? "on" : "", onclick: () => setLang(l), text: t(`lang.${l}`) })));
  root.append(
    h(
      "div",
      { class: "panel pause" },
      h("h2", { text: t("pause.title") }),
      touch ? slider("touchSensitivity", "pause.touchSensitivity") : slider("mouseSensitivity", "pause.mouseSensitivity"),
      check("invertY", "pause.invertY"),
      touch ? check("toggleCrouch", "pause.toggleCrouch") : null,
      h("label", { class: "setting" }, h("span", { text: t("settings.quality") }), quality),
      // Developer toggles only with the debug flag (redesign-game-ui D11).
      debugState().enabled ? h("div", { class: "dev-settings" }, h("h3", { text: t("settings.developer") }), devCheck("fps", "pause.showFps"), devCheck("stats", "pause.showStats")) : null,
      h("div", { class: "setting" }, h("span", { text: t("pause.language") }), lang),
      h("div", { class: "row" }, h("button", { type: "button", class: "primary big", onclick: handlers.resume, text: t("pause.resume") }), h("button", { type: "button", class: "danger", onclick: handlers.leave, text: t("pause.leave") })),
    ),
  );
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
