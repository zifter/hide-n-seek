// Lobby, results, pause and connection panels (game-rooms, round-lifecycle, realtime-sync).
import { ROOM } from "../../shared/constants";
import type { ClientMsg, RoomView } from "../../shared/protocol";
import type { Outcome } from "../../shared/state";
import { LANGS, getLang, setLang, t, type MessageKey } from "../i18n";
import type { ConnState } from "../net/socket";
import type { Settings } from "../settings";
import { clear, colorHex, h } from "./dom";
import { PALETTE } from "../../shared/constants";

/** A player's display name: bots get their localized cute name (owner decision). */
export function displayName(p: { name: string; bot?: string } | undefined, fallback = "?"): string {
  if (!p) return fallback;
  return p.bot ? t(p.bot as MessageKey) : p.name;
}

export interface LobbyHandlers {
  start(): void;
  copyLink(): Promise<boolean>;
  /** Host bot settings (setBots / setSeekerMode). */
  send?(msg: ClientMsg): void;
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

export function renderLobby(root: HTMLElement, room: RoomView, h_: LobbyHandlers, copied: boolean): void {
  clear(root);
  const me = room.self.id;
  const isHost = room.players.find((p) => p.id === me)?.host ?? false;
  const connected = room.players.filter((p) => p.connected).length;
  const link = `${location.origin}/${room.code}`;
  root.append(
    h(
      "div",
      { class: "panel lobby" },
      h("div", { class: "code-box" }, h("span", { class: "muted", text: t("lobby.code") }), h("strong", { class: "code", text: room.code })),
      h("div", { class: "link-row" }, h("code", { text: link }), h("button", { type: "button", onclick: () => void h_.copyLink(), text: copied ? t("lobby.copied") : t("lobby.copyLink") })),
      h("h3", { text: t("lobby.players") }),
      playerList(room),
      isHost
        ? h("button", { type: "button", class: "primary big", disabled: connected < ROOM.minPlayersToStart, onclick: h_.start, text: t("lobby.start") })
        : h("p", { class: "muted", text: t("lobby.waitHost") }),
      connected < ROOM.minPlayersToStart ? h("p", { class: "note", text: t("lobby.needTwo") }) : connected < ROOM.recommendedPlayers ? h("p", { class: "note", text: t("lobby.recommend4") }) : null,
      isHost && room.bots?.available && connected < ROOM.recommendedPlayers ? h("p", { class: "note", text: t("bots.offer") }) : null,
      h_.send ? botControls(room, h_.send) : null,
    ),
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
  /** Host bot settings on the results screen. */
  send?(msg: ClientMsg): void;
  /** Solo rooms: reopen the solo panel; its confirm sends the settings and the next round together. */
  changeSettings?(): void;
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
      h("ol", { class: "leaderboard" }, ...board.map((p) => h("li", {}, h("span", { class: "dot", style: `background:${colorHex(PALETTE[p.color] ?? 0xffffff)}` }), h("span", { text: displayName(p) }), h("span", { class: "score", text: String(p.score) })))),
      handlers.extra?.(room) ?? null,
      handlers.send && !room.bots?.solo ? botControls(room, handlers.send) : null,
      isHost
        ? h(
            "div",
            { class: "row" },
            h("button", { type: "button", class: "primary big", onclick: handlers.next, text: t("results.next") }),
            room.bots?.solo && room.bots.available && handlers.changeSettings ? h("button", { type: "button", onclick: handlers.changeSettings, text: t("solo.change") }) : null,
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
  const check = (key: "invertY" | "showFps" | "showStats", label: MessageKey) => {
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
      h("label", { class: "setting" }, h("span", { text: t("settings.quality") }), quality),
      check("showFps", "pause.showFps"),
      check("showStats", "pause.showStats"),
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

/** Connection overlays: reconnecting (non-blocking), replaced (Play here), reload, gone, failed. */
export function renderConn(root: HTMLElement, state: ConnState, handlers: ConnHandlers): void {
  clear(root);
  root.hidden = state === "open" || state === "connecting";
  if (root.hidden) return;
  if (state === "reconnecting") {
    root.className = "conn toast";
    root.append(h("span", { class: "spinner" }), h("span", { text: t("conn.reconnecting") }));
    return;
  }
  root.className = "conn modal";
  const box = h("div", { class: "panel" });
  if (state === "replaced") box.append(h("p", { text: t("conn.replaced") }), h("button", { type: "button", class: "primary big", onclick: handlers.playHere, text: t("conn.playHere") }));
  else if (state === "reload") box.append(h("p", { text: t("conn.reload") }), h("button", { type: "button", class: "primary big", onclick: handlers.reload, text: t("conn.reloadButton") }));
  else {
    box.append(h("p", { text: t(state === "gone" ? "conn.roomGone" : "conn.failed") }));
    box.append(h("button", { type: "button", class: "primary", onclick: state === "failed" ? handlers.reload : handlers.toStart, text: state === "failed" ? t("conn.retry") : t("conn.toStart") }));
    if (state === "failed") box.append(h("button", { type: "button", class: "link", onclick: handlers.toStart, text: t("conn.toStart") }));
  }
  root.append(box);
}
