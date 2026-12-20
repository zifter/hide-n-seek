// App flow: start screen → join form → room (lobby, game, results). Room links use
// location.origin (design D14); the code comes from the path (game-hosting deep links).
import { BUILD } from "../shared/build";
import { guardedSessionStore, isSafePhase, VersionWatch } from "./net/version";
import type { ClientMsg, ServerMsg, RoomView } from "../shared/protocol";
import { DEEP_LINK_PATH, normalizeRoomCode } from "../shared/roomCode";
import { Game, type GamePlugin } from "./game/game";
import { onLangChange, t, type MessageKey } from "./i18n";
import { createRoom, features, lookupRoom } from "./net/api";
import { artLoaded, loadArt, onArtStatus } from "./art/assets";
import { initialLevel } from "./art/quality";
import { Session } from "./net/session";
import { GameSocket, type ConnState } from "./net/socket";
import { loadSettings, saveSettings, type Settings } from "./settings";
import { clear, h } from "./ui/dom";
import { mapName, mapRefusalText, offersMapChoice, rejoinCard, renderConn } from "./ui/panels";
import { OUTCOME_KEY, renderResults, type ResultsHandlers } from "./ui/screens/results";
import { confirmLeave, renderPause } from "./ui/screens/pause";
import { renderLobby } from "./ui/screens/lobby";
import { soloPanel } from "./ui/start";
import { joinForm } from "./ui/screens/join";
import { Router } from "./ui/router";
import { Feedback } from "./ui/feedback";
import { titleScreen } from "./ui/screens/title";
import { friendsScreen } from "./ui/screens/friends";
import { settingsSheet } from "./ui/screens/settings";

export interface AppOptions {
  plugins?: () => GamePlugin[];
  /** Tests: this page's build and how it reloads (build-version-refresh). */
  version?: { build: string; reload: () => void };
  resultsExtra?: (room: RoomView, send: (m: import("../shared/protocol").ClientMsg) => void) => HTMLElement | null;
}

export class App {
  /** The tab's session storage, guarded (it may be denied, full or fail later): tokens and the reload guard. */
  private store = guardedSessionStore();
  private session = new Session(this.store);
  private cleanup: (() => void) | null = null;
  /** The current room session (dev hook and tests). */
  current: RoomSession | null = null;
  settings: Settings = loadSettings();

  /** Sound cues and haptics (D6, D9). */
  readonly feedback = new Feedback(() => this.settings);

  /** Menu screens (title, friends) and their Back history (redesign-game-ui D2). */
  readonly router: Router;
  /** New builds reach returning players (build-version-refresh). */
  readonly version: VersionWatch;
  private buildLabel: HTMLElement;
  private versionPrompt: HTMLElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly opts: AppOptions = {},
  ) {
    this.router = new Router(root);
    // Build label (a small corner tag outside rounds) and the "new version" prompt.
    this.buildLabel = h("div", { class: "build-label", "aria-hidden": "true", text: `v ${BUILD}` });
    this.versionPrompt = h("div", { class: "version-prompt", role: "status", hidden: true });
    document.body.append(this.buildLabel, this.versionPrompt);
    this.version = new VersionWatch({
      build: opts.version?.build ?? BUILD,
      reload: opts.version?.reload ?? (() => location.reload()),
      prompt: (b) => this.showVersionPrompt(b),
      store: this.store,
    });
    // Audio starts on the first gesture; button presses click (D9).
    const unlock = () => this.feedback.unlock();
    window.addEventListener("pointerdown", unlock, { once: true, capture: true });
    window.addEventListener("keydown", unlock, { once: true, capture: true });
    root.addEventListener("click", (e) => {
      if ((e.target as Element | null)?.closest?.("button")) this.feedback.cue("tap");
    });
    window.addEventListener("popstate", (e) => {
      // Back inside a room asks before leaving (D2): put the guard back and show the confirmation.
      if (this.current && this.roomGuard && DEEP_LINK_PATH.test(location.pathname)) {
        history.pushState({ roomGuard: true }, "", location.pathname);
        this.current.openPause(true);
        return;
      }
      // Back inside the menus goes back a menu screen; anything else re-routes by the URL.
      if ((e.state as { menu?: string } | null)?.menu === undefined && this.router.screenName === "friends" && !DEEP_LINK_PATH.test(location.pathname)) {
        this.router.back();
        return;
      }
      this.route();
    });
  }

  /** A room's phase (or the title): the build label shows outside rounds; a waiting update reloads when safe. */
  onPhase(phase: string | null): void {
    const safe = isSafePhase(phase);
    this.buildLabel.hidden = !safe;
    this.version.phase(safe);
  }

  private showVersionPrompt(serverBuild: string | null): void {
    const p = this.versionPrompt;
    p.replaceChildren();
    p.hidden = !serverBuild;
    if (!serverBuild) return;
    p.append(h("span", { text: t("version.new") }), h("button", { type: "button", class: "secondary", text: t("version.reload"), onclick: () => this.version.reloadNow() }));
  }

  /**
   * Shows the screen for the URL. Resolves when its first screen is mounted (a room link mounts
   * after its lookup), rejects if mounting fails, so the start-up can wait for it (boot watchdog).
   */
  route(error?: string): Promise<void> {
    this.cleanup?.();
    this.cleanup = null;
    this.router.clear();
    clear(this.root);
    const m = DEEP_LINK_PATH.exec(location.pathname);
    const code = m ? normalizeRoomCode(m[1]!) : null;
    if (code) return this.openRoom(code);
    this.showStart(error);
    return Promise.resolve();
  }

  private go(path: string): void {
    history.pushState(null, "", path);
    this.route();
  }

  /** Bots are offered only when the server has them (BOTS_ENABLED and a matching level stamp). */
  private bots: boolean | null = null;
  /** The maps bots can play on this server (the solo panel's map control). */
  private botMaps: string[] = [];

  private showStart(error?: string): void {
    // The title is a safe moment: a waiting update reloads now (also when coming back from a room).
    this.onPhase(null);
    if (this.bots === null) {
      void features().then((f) => {
        // A late answer counts only while the title is still shown and no room is open: inside a
        // room the welcome tells the build, at the room's own phase.
        if (this.router.screenName === "title" && !this.current) this.version.server(f.build, true);
        this.bots = f.bots;
        this.botMaps = f.botMaps ?? [];
        if (f.bots && this.router.screenName === "title") this.route();
      });
    }
    this.router.show("title", () =>
      titleScreen(
        {
          friends: () => this.showFriends(),
          ...(this.bots ? { solo: () => this.showSolo() } : {}),
          settings: () => this.openSettings(),
        },
        error,
      ),
    );
  }

  private showFriends(): void {
    history.pushState({ menu: "friends" }, "", location.pathname);
    this.router.show(
      "friends",
      () =>
        friendsScreen({
          back: () => history.back(),
          create: async () => {
            const r = await createRoom();
            if ("error" in r) return r.error === "rate_limited" ? t("error.rateLimited") : r.error === "network" ? t("error.network") : t("error.generic");
            this.session.setTicket(r.code, r.hostTicket);
            this.go(`/${r.code}`);
            return null;
          },
          join: async (code) => {
            const l = await lookupRoom(code);
            if (!l) return t("error.network");
            if (!l.exists) return t("start.notFound");
            this.go(`/${code}`);
            return null;
          },
        }),
      { push: true },
    );
  }

  /** Settings from the title (redesign-game-ui D4.19). */
  openSettings(): void {
    this.openSettingsFor(undefined, (s) => this.saveSettings(s));
  }

  /** Settings as a sheet over anything, also from pause. */
  openSettingsFor(touch: boolean | undefined, change: (s: Settings) => void): void {
    this.router.open("settings", () => settingsSheet(this.settings, { change, close: () => this.router.close("settings") }, touch === undefined ? {} : { touch }));
  }

  /** Solo (add-solo-bots, kitchen pilot): the art starts loading when the panel opens (D10). */
  private showSolo(error?: string): void {
    this.cleanup?.();
    this.router.clear();
    clear(this.root);
    const screen = h("div", { class: "screen-wrap" });
    this.root.append(screen);
    // No art before the room resolves the round's map (add-map-choice D4): the solo round starts at
    // once, and its intro and hiding phase cover the pack load.
    this.cleanup = soloPanel(screen, {
      ...(error ? { error } : {}),
      back: () => this.route(),
      maps: this.botMaps,
      start: async ({ role, bots, difficulty, map }) => {
        // Dev and playtests: `?level=grandma-house` starts a solo room on another shipped level.
        const dev = import.meta.env.DEV ? new URLSearchParams(location.search).get("level") : null;
        // Dev stress harness (add-halt-s-tier 3.2): `?tier=S` plays every round in that tier.
        const devTier = import.meta.env.DEV ? new URLSearchParams(location.search).get("tier") : null;
        // The panel's resolved map goes even when it is the only one offered (it may not be the
        // default house: review of PR #23); none offered = the server's default.
        const r = await createRoom({ role, bots, difficulty }, dev ?? (this.botMaps.length ? map : null), devTier);
        // The player left the panel (Back) while the room was being created: a late answer acts on
        // nothing, neither reopening solo nor entering a room (fix-solo-late-answer).
        if (!screen.isConnected) return null;
        if ("error" in r) {
          if (r.error === "bots_unavailable" && r.level) {
            // Readiness changed since the title asked: forget that map and rebuild the panel with
            // the maps left (its picker and selection follow), naming the map; with none left,
            // solo is unavailable and Back returns (re-review of PR #23).
            this.botMaps = this.botMaps.filter((m) => m !== r.level);
            // One map left: the picker is hidden, so name the map the next start plays.
            const msg =
              this.botMaps.length === 1
                ? t("solo.unavailableMapNext", { map: mapName(r.level), next: mapName(this.botMaps[0]) })
                : this.botMaps.length
                  ? t("solo.unavailableMap", { map: mapName(r.level) })
                  : t("solo.unavailable");
            this.showSolo(msg);
            return msg;
          }
          return r.error === "bots_unavailable" ? t("solo.unavailable") : r.error === "client_update" ? t("map.update") : r.error === "rate_limited" ? t("error.rateLimited") : r.error === "network" ? t("error.network") : t("error.generic");
        }
        this.session.setTicket(r.code, r.hostTicket);
        history.pushState(null, "", `/${r.code}`);
        this.cleanup?.();
        clear(this.root);
        let name = t("solo.defaultName");
        try {
          name = localStorage.getItem("nooks:name") || name;
        } catch {
          // ignore
        }
        this.enterRoom(r.code, { name, color: 0 });
        return null;
      },
    });
  }

  /** Set when the stored seat expired, so the join form says so (redesign-game-ui D4.21). */
  private expiredCode: string | null = null;

  /** The seat of this tab is gone: back to the join form of the same room with a notice. */
  seatExpired(code: string): void {
    this.session.clearToken(code);
    this.expiredCode = code;
    this.route();
  }

  private async openRoom(code: string): Promise<void> {
    // A tab that already holds a token for this room (page reload) rejoins directly.
    if (this.session.token(code)) {
      this.enterRoom(code, null);
      return;
    }
    const wrap = h("div", { class: "screen-wrap" });
    this.root.append(wrap);
    const l = await lookupRoom(code);
    if (!l || !l.exists) {
      this.showStartWithError(l ? t("start.notFound") : t("error.network"));
      return;
    }
    // A direct link into a running round: its map is resolved, so its art starts loading while the
    // player types a name (D10). A lobby or results room fetches nothing yet (add-map-choice D4).
    const running = !!l.level && (l.phase === "hiding" || l.phase === "seeking");
    if (running) loadArt().catch(() => {});
    let pending: ((err: string | null) => void) | null = null;
    let room: RoomSession | null = null;
    const expired = this.expiredCode === code;
    this.expiredCode = null;
    const form = joinForm(wrap, {
      code,
      lookup: l,
      expired,
      ...(running ? {} : { art: null }),
      back: () => this.go("/"),
      refresh: () => lookupRoom(code),
      submit: (name, color) =>
        new Promise<string | null>((resolve) => {
          pending = resolve;
          if (room) {
            room.retryJoin(name, color);
            return;
          }
          room = this.enterRoom(code, { name, color }, {
            onJoined: () => {
              form.destroy();
              wrap.remove();
              pending?.(null);
            },
            onJoinError: (code, params) => {
              const msg = code === "client_update" ? t("map.update") : code === "color_taken" ? t("join.colorTaken") : code === "room_full" ? t("join.full") : code === "name_invalid" ? t("join.nameInvalid") : code === "room_not_found" ? t("start.notFound") : t("error.generic");
              form.setError(msg, Array.isArray(params?.taken) ? (params.taken as number[]) : undefined);
              pending?.(msg);
            },
          });
        }),
    });
    this.cleanup = () => {
      form.destroy();
      (room as RoomSession | null)?.destroy();
    };
  }

  private showStartWithError(msg: string): void {
    history.replaceState(null, "", "/");
    this.route(msg);
  }

  private enterRoom(code: string, join: { name: string; color: number } | null, cb: { onJoined?: () => void; onJoinError?: (code: string, params?: Record<string, unknown>) => void } = {}): RoomSession {
    const rs = new RoomSession(this, this.root, code, this.session, join, cb, this.opts);
    this.current = rs;
    // A guard entry so the browser Back button asks before leaving the room.
    history.pushState({ roomGuard: true }, "", location.pathname);
    this.roomGuard = true;
    this.cleanup = () => rs.destroy();
    return rs;
  }

  saveSettings(s: Settings): void {
    this.settings = s;
    saveSettings(s);
  }

  /** True while a Back guard entry sits on top of a room (D2). */
  private roomGuard = false;

  toStart(): void {
    this.roomGuard = false;
    this.current = null;
    this.go("/");
  }
}

/** One joined room: socket, lobby/results panels, the 3D game, pause and connection overlays. */

export class RoomSession {
  socket: GameSocket;
  game: Game | null = null;
  private room: RoomView | null = null;
  private layer: HTMLElement;
  private panel: HTMLElement;
  private pause: HTMLElement;
  private conn: HTMLElement;
  private joined = false;
  private copied = false;
  /** Art loading progress shown in the lobby (0..1), undefined before it starts. */
  private art: number | undefined;
  private offLang: () => void;
  private plugins: GamePlugin[];

  constructor(
    private readonly app: App,
    root: HTMLElement,
    private readonly code: string,
    session: Session,
    private join: { name: string; color: number } | null,
    private readonly cb: { onJoined?: () => void; onJoinError?: (code: string, params?: Record<string, unknown>) => void },
    private readonly opts: AppOptions,
  ) {
    this.layer = h("div", { class: "room" });
    this.panel = h("div", { class: "panel-layer" });
    this.pause = h("div", { class: "pause-layer", hidden: true });
    this.conn = h("div", { class: "conn", hidden: true });
    this.layer.append(this.panel, this.pause, this.conn);
    root.append(this.layer);
    this.plugins = opts.plugins?.() ?? [];
    const proto = location.protocol === "https:" ? "wss" : "ws";
    this.socket = new GameSocket(`${proto}://${location.host}/ws/${code}`, code, session, {
      create: (url) => new WebSocket(url) as unknown as import("./net/socket").SocketLike,
      now: () => Date.now(),
      setTimeout: (f, ms) => window.setTimeout(f, ms),
      clearTimeout: (hd) => window.clearTimeout(hd as number),
    }, {
      message: (m) => this.onMessage(m),
      state: (s) => this.onConn(s),
    });
    // A stored token returns straight to the room: say so until the welcome arrives (D4.21).
    if (!join) {
      this.panel.hidden = false;
      this.panel.append(rejoinCard(code));
    }
    this.socket.start(join);
    this.offLang = onLangChange(() => {
      this.renderPanels();
      this.game?.touch.relabel();
      if (!this.pause.hidden) this.openPause();
    });
  }

  retryJoin(name: string, color: number): void {
    this.join = { name, color };
    this.socket.retryJoin(this.join);
  }

  destroy(): void {
    this.offLang();
    this.socket.leave();
    this.game?.destroy();
    this.layer.remove();
  }

  private ensureGame(): Game {
    if (!this.game) {
      this.game = new Game(this.layer, {
        send: (m) => this.socket.send(m),
        serverNow: () => this.socket.clock.serverNow(),
        settings: () => this.app.settings,
        pause: () => this.openPause(),
        plugins: this.plugins,
        cue: (c) => this.app.feedback.cue(c),
      });
      this.layer.prepend(this.game.renderer.domElement);
      this.game.start();
    }
    return this.game;
  }

  /** Why the last map choice or round start was refused, on the lobby or results panel (add-map-choice). */
  private mapStatus: string | null = null;

  private onMessage(msg: ServerMsg): void {
    if (msg.t === "error" && !this.joined && ["color_taken", "room_full", "name_invalid", "room_not_found"].includes(msg.code)) {
      this.cb.onJoinError?.(msg.code, msg.params);
      return;
    }
    // The socket turns this into the reload card (and settles a fresh join through onConn).
    if (msg.t === "error" && msg.code === "client_update") return;
    // A refused map choice or start: the host is on the lobby or results panel, where HUD hints do
    // not show, so the panel says why (review of PR #23).
    const refusal = msg.t === "error" ? mapRefusalText(msg.code, msg.params) : null;
    if (refusal && this.room && (this.room.phase === "lobby" || this.room.phase === "results")) {
      this.mapStatus = refusal;
      this.renderPanels();
      return;
    }
    if (msg.t === "welcome") {
      this.joined = true;
      this.cb.onJoined?.();
      this.setRoom(msg.room);
      this.app.version.server(msg.build, isSafePhase(msg.room.phase));
    }
    if (msg.t === "roomState") this.setRoom(msg.room);
    const g = this.ensureGame();
    g.message(msg);
  }

  private setRoom(room: RoomView): void {
    const prevPhase = this.room?.phase;
    if (room.phase !== prevPhase) this.mapStatus = null;
    if (room.phase !== prevPhase) this.app.onPhase(room.phase);
    const prevRole = this.room?.self.role;
    // Host migration (redesign-game-ui D4.6): controls follow `host`; everyone sees who it is now.
    const prevHost = this.room?.players.find((p) => p.host)?.id;
    const host = room.players.find((p) => p.host);
    if (prevHost && host && host.id !== prevHost) this.game?.addNotice(t("notice.newHost", { name: host.bot ? t(host.bot as MessageKey) : host.name }));
    this.room = room;
    const g = this.ensureGame();
    g.setRoom(room);
    this.watchArt(room);
    if (room.phase === "hiding" && prevPhase !== "hiding") g.wantImmersive = true;
    // Round end (D4.16): the outcome banner first, then the results within 1.6 s or on a tap.
    // Results win over any moment running, and close pause.
    if ((prevPhase === "hiding" || prevPhase === "seeking") && room.phase === "results" && room.results) {
      this.holdResults = true;
      if (!this.pause.hidden) this.closePause();
      const outcome = room.results.outcome;
      // Roles are "none" once the round is over, so the role from the round decides win or lose.
      const won = (outcome === "seeker" && prevRole === "seeker") || ((outcome === "hiders" || outcome === "cheese") && (prevRole === "hider" || prevRole === "ghost"));
      this.app.feedback.cue(outcome === "cold" || outcome === "none" || outcome === "abandoned" ? "replay" : won ? "win" : "lose");
      g.moments.roundEnd(OUTCOME_KEY[room.results.outcome], () => {
        this.holdResults = false;
        this.renderPanels();
      });
    }
    this.renderPanels();
  }

  /** Art loading for the lobby bar and the in-round notice (D4.7, D12); one shared load. */
  private watchArt(room: RoomView): void {
    if (!room.level || this.art !== undefined) return;
    // Only for a resolved round, or a pack already loaded: the lobby never starts a download (add-map-choice D4).
    if (room.phase !== "hiding" && room.phase !== "seeking" && !artLoaded()) return;
    this.art = 0;
    const g = this.ensureGame();
    g.artStatus = 0;
    const off = onArtStatus((st) => {
      if (st.type === "failed") {
        g.artStatus = "failed";
        window.setTimeout(() => g.artStatus === "failed" && (g.artStatus = null), 6000);
      }
    });
    void loadArt((l, total) => {
      this.art = total ? l / total : 0;
      g.artStatus = this.art;
      if (this.room?.phase === "lobby") this.renderPanels();
    }).then(
      () => {
        this.art = 1;
        g.artStatus = null;
        off();
        if (this.room?.phase === "lobby") this.renderPanels();
      },
      () => off(),
    );
  }

  /** The results tab on phones (D4.17). */
  private resultsTab: "board" | "awards" | "shop" = "board";

  /** True while the round-end banner plays before the results (D4.16). */
  private holdResults = false;

  /** "Change settings" after a solo round: the panel's confirm sends the settings with the next round (D12). */
  private showSoloChange(): void {
    const room = this.room;
    if (!room) return;
    this.soloChange = true;
    clear(this.panel);
    const wrap = h("div", { class: "screen-wrap" });
    this.panel.append(wrap);
    const close = soloPanel(wrap, {
      change: true,
      back: () => {
        close();
        this.soloChange = false;
        this.renderPanels();
      },
      // The maps this room offers (add-map-choice D5). A player-range or bot reason depends on the
      // roster, which these settings change, so the server checks the map with the new roster.
      maps: (room.maps ?? []).filter((m) => m.reason !== "unknown" && m.reason !== "client_support").map((m) => m.id),
      // The room's current choice, not the remembered one: unchanged, it is not sent at all.
      ...(room.nextLevel ? { map: room.nextLevel } : {}),
      start: async ({ role, bots, difficulty, map }) => {
        const mode = role === "seeker" ? { seekerMode: "me" as const, botsSeek: false } : role === "mouse" ? { seekerMode: "notMe" as const, botsSeek: true } : { seekerMode: "rotate" as const, botsSeek: true };
        const level = offersMapChoice(room) && map !== room.nextLevel ? { level: map } : {};
        this.sendFromPanel({ v: 2, t: "nextRound", settings: { bots, difficulty, ...mode, ...level } });
        close();
        this.soloChange = false;
        return null;
      },
    });
  }

  private soloChange = false;

  /** A host action from the lobby or results panel: the previous refusal no longer applies. */
  private sendFromPanel(m: ClientMsg): void {
    if (this.mapStatus) {
      this.mapStatus = null;
      this.renderPanels();
    }
    this.socket.send(m);
  }

  private renderPanels(): void {
    const room = this.room;
    if (!room) return;
    if (this.soloChange && room.phase === "results") return;
    this.soloChange = false;
    if (room.phase === "lobby") {
      this.panel.hidden = false;
      this.watchArt(room);
      const link = `${location.origin}/${room.code}`;
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      renderLobby(this.panel, room, {
        ...(typeof nav.share === "function" ? { share: () => void nav.share!({ title: t("app.title"), url: link }).catch(() => {}) } : {}),
        start: () => this.sendFromPanel({ v: 2, t: "start" }),
        send: (m) => this.sendFromPanel(m),
        status: this.mapStatus,
        copyLink: async () => {
          try {
            await navigator.clipboard.writeText(`${location.origin}/${room.code}`);
            this.copied = true;
            this.renderPanels();
            setTimeout(() => {
              this.copied = false;
              this.renderPanels();
            }, 2000);
            return true;
          } catch {
            return false;
          }
        },
      }, this.copied, this.art);
    } else if (room.phase === "results" && this.holdResults) {
      this.panel.hidden = true;
    } else if (room.phase === "results") {
      this.panel.hidden = false;
      const handlers: ResultsHandlers = {
        next: () => this.sendFromPanel({ v: 2, t: "nextRound" }),
        lobby: () => this.sendFromPanel({ v: 2, t: "toLobby" }),
        send: (m) => this.sendFromPanel(m),
        status: this.mapStatus,
        changeSettings: () => this.showSoloChange(),
        ...(this.opts.resultsExtra ? { extra: (r: RoomView) => this.opts.resultsExtra!(r, (m) => this.socket.send(m)) } : {}),
      };
      renderResults(this.panel, room, handlers, this.resultsTab, (tab) => {
        this.resultsTab = tab;
        this.renderPanels();
      });
      document.exitPointerLock?.();
    } else {
      this.panel.hidden = true;
      clear(this.panel);
    }
  }

  private stopPause: (() => void) | null = null;

  /** Pause (D4.20): the round keeps running; settings open as a sheet over it. */
  openPause(confirm = false): void {
    const g = this.game;
    if (g) g.paused = true;
    document.exitPointerLock?.();
    this.pause.hidden = false;
    this.stopPause?.();
    this.stopPause = renderPause(this.pause, {
      touch: g?.touchMode ?? false,
      ...(this.room && offersMapChoice(this.room) ? { map: mapName(this.room.level) } : {}),
      role: () => this.room?.self.role ?? "none",
      secondsLeft: () => (this.room?.phaseEndsAt ? Math.max(0, Math.ceil((this.room.phaseEndsAt - this.socket.clock.serverNow()) / 1000)) : null),
      resume: () => this.closePause(true),
      settings: () => this.app.openSettingsFor(g?.touchMode ?? false, (s) => {
        const before = this.app.settings.quality;
        this.app.saveSettings(s);
        if (g && s.quality !== before) g.setQuality(initialLevel(s.quality, g.touchMode), s.quality !== "auto");
      }),
      leave: () => {
        this.socket.leave();
        this.app.toStart();
      },
    });
    if (confirm) confirmLeave(this.pause);
  }

  closePause(relock = false): void {
    this.stopPause?.();
    this.stopPause = null;
    this.pause.hidden = true;
    const g = this.game;
    if (g) {
      g.paused = false;
      if (relock && !g.touchMode && g.isPlaying()) g.keyboard.requestLock();
    }
  }


  private onConn(state: ConnState): void {
    if (state === "failed" && !this.joined) {
      this.cb.onJoinError?.("network");
      return;
    }
    // A fresh join refused for a missing map feature settles the join form with the reason; the
    // reload card below offers the way out (a rejoin shows only the card).
    if (state === "update" && !this.joined) {
      this.cb.onJoinError?.("client_update");
      clear(this.panel); // the «getting back in» card of a rejoin: no welcome will come
    }
    if (state === "expired") {
      // Our slot is gone: back to the join form for this room, with a notice.
      this.app.seatExpired(this.code);
      return;
    }
    renderConn(this.conn, state, {
      playHere: () => this.socket.playHere(),
      reload: () => location.reload(),
      toStart: () => this.app.toStart(),
    });
  }
}

