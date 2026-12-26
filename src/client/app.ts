// The app shell: title, friends (create or join by code), the join form, room links, solo, settings,
// and the room session (specs game-rooms, game-hosting, solo-play, game-ui).
import { PALETTE } from "../shared/constants";
import type { ClientMsg, JoinError, RoomView, SoloSettings } from "../shared/protocol";
import { deepLinkLetters, normalizeRoomCode } from "../shared/roomCode";
import type { Game } from "./game/game";
import type { GameSession } from "./game/session";
import type { InputSource, MouseLook } from "./input/input";
import type { TouchInput } from "./input/touch";
import { createRoom, lookupRoom, type LookupResult } from "./net/api";
import { storedToken, type JoinInfo } from "./net/socket";
import { saveSettings, type Settings } from "./settings";
import { h } from "./ui/dom";
import type { Feedback } from "./ui/feedback";
import { t } from "./ui/i18n";
import { setReduceMotion } from "./ui/motion";
import { loadRoomChoice } from "./ui/room-settings";
import type { Router } from "./ui/router";
import { friendsScreen } from "./ui/screens/friends";
import { joinForm } from "./ui/screens/join";
import { settingsSheet } from "./ui/screens/settings";
import { titleScreen } from "./ui/screens/title";
import { soloOf, soloPanel } from "./ui/solo";
import { upright } from "./ui/turn-phone";

export interface AppDeps {
  /** The engine and the room, loading behind the menus; rejects if the code cannot be loaded (asking again retries). */
  game(): Promise<Game>;
  router: Router;
  root: HTMLElement;
  input: InputSource;
  mouseLook(): MouseLook;
  lockMouse(byItself?: boolean): void;
  settings: Settings;
  feedback: Feedback;
  /** Assumed until the server says no. */
  botsAvailable(): boolean;
  touch: boolean;
  /** The touch controls stay, whatever presses them (`?touch=1`). */
  touchForced?: boolean;
  /** Builds the touch layer inside the session root (phones and tablets). */
  makeTouch?: (root: HTMLElement) => TouchInput;
  /** Resumes the slow look around behind the menus; returns its stop. */
  backdrop(): () => void;
  /** A session begins, by whatever way: nothing may cover the live scene any more. */
  uncover(): void;
  /** Called when a setting changes. */
  onSettings?(s: Settings): void;
}

const NAME_KEY = "nooks:name";
const COLOR_KEY = "nooks:color";

function stored(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function joinErrorText(code: JoinError): string {
  return code === "full" ? t("join.full") : code === "color_taken" ? t("join.colorTaken") : code === "bad_name" ? t("join.nameInvalid") : t("error.generic");
}

function apiError(e: string): string {
  return e === "rate_limited" ? t("error.rateLimited") : e === "network" ? t("error.network") : e === "bots_unavailable" ? t("solo.unavailable") : t("error.generic");
}

export class App {
  session: GameSession | null = null;
  private stopBackdrop: (() => void) | null = null;
  private sessionRoot = h("div", { class: "session room" });
  readonly touchControls: TouchInput | null;
  /** Touch mode: a phone or tablet, or any device as soon as a finger touches the screen, until a mouse is pressed. */
  touchMode: boolean;

  constructor(private readonly d: AppDeps) {
    d.root.append(this.sessionRoot);
    this.touchControls = d.makeTouch?.(this.sessionRoot) ?? null;
    this.touchMode = d.touch;
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" && !this.touchMode) {
        this.touchMode = true;
        this.session?.touchChanged();
      } else if (e.pointerType === "mouse" && this.touchMode && !d.touchForced) {
        // The touch layer lies over the game view and would take every press of the mouse.
        this.touchMode = false;
        this.session?.touchChanged();
        if (this.session?.wantsMouse && !(e.target as Element | null)?.closest?.("button")) d.lockMouse();
      }
    }, { capture: true });
    // Browser Back (also Android's): close the top overlay, go back a menu, or ask before leaving a
    // round. Every menu step and the room push a history entry, so Back never leaves the site.
    window.addEventListener("popstate", () => this.onBack());
  }

  /** A history step the app made itself (closing an overlay from its button), not the user's Back. */
  private ownPop = false;

  private onBack(): void {
    if (this.ownPop) {
      this.ownPop = false;
      return;
    }
    if (this.d.router.overlayNames.length) {
      // Every overlay pushed its own entry, which Back just used.
      this.d.router.close();
      return;
    }
    if (this.session) {
      this.keepEntry();
      this.session.askLeave();
      return;
    }
    if (!this.d.router.back()) this.title();
  }

  /** Puts back the entry Back just used: the room's own path while in a room. */
  private keepEntry(): void {
    history.pushState({ nooks: 1 }, "", this.session ? `/${this.session.code}` : location.pathname);
  }

  /** Opens an overlay with its own history entry, so Back closes it. */
  private openOverlay(name: string, factory: Parameters<Router["open"]>[1]): void {
    this.push();
    this.d.router.open(name, factory);
  }

  /** Closes an overlay from inside (its button): its history entry goes too. */
  private closeOverlay(name: string): void {
    if (!this.d.router.close(name)) return;
    this.ownPop = true;
    history.back();
  }

  private push(path = location.pathname): void {
    history.pushState({ nooks: 1 }, "", path);
  }

  /** The first screen: a room link opens its join form (or rejoins with a stored token), else the title. */
  async route(): Promise<void> {
    const letters = deepLinkLetters(location.pathname);
    const code = letters && normalizeRoomCode(letters);
    if (code) {
      // Without what a sentence has left at the end of the link.
      if (location.pathname.length !== code.length + 1) history.replaceState(null, "", `/${code}`);
      const token = storedToken(code);
      const game = token ? await this.game() : null;
      if (token && !game) {
        history.replaceState(null, "", "/");
        return this.title(t("error.network"));
      }
      if (game) return this.enter(game, code, { name: stored(NAME_KEY) || t("solo.defaultName"), color: Number(stored(COLOR_KEY)) || 0 });
      const lookup = await lookupRoom(code);
      if (lookup?.exists) return this.showJoin(code, lookup);
      history.replaceState(null, "", "/");
      return this.title(t("start.notFound"));
    }
    if (location.pathname === "/") return this.title();
    history.replaceState(null, "", "/");
    this.title(t(letters ? "start.badCode" : "start.noPage"));
  }

  /** The engine and the room's frame, or null when they cannot be loaded. */
  private async game(): Promise<Game | null> {
    try {
      return await this.d.game();
    } catch (e) {
      console.warn("the game code did not load", e);
      return null;
    }
  }

  /** The server has no bots: the title, if it is up, loses its button. */
  botsGone(): void {
    if (this.d.router.screenName === "title") this.title();
  }

  title(error?: string): void {
    this.leaveSession();
    this.stopBackdrop ??= this.d.backdrop();
    this.d.router.show("title", () =>
      titleScreen(
        {
          friends: () => this.friends(),
          solo: this.d.botsAvailable() ? () => this.solo() : undefined,
          settings: () => this.openSettings(),
        },
        error,
      ),
    );
  }

  private friends(): void {
    this.push();
    this.d.router.show(
      "friends",
      () =>
        friendsScreen({
          create: async () => {
            const res = await createRoom(undefined, loadRoomChoice());
            if ("error" in res) return apiError(res.error);
            const lookup = await lookupRoom(res.code);
            if (!lookup) return t("error.network");
            this.showJoin(res.code, lookup, res.hostTicket);
            return null;
          },
          join: async (code) => {
            const lookup = await lookupRoom(code);
            if (!lookup) return t("error.network");
            if (!lookup.exists) return t("start.notFound");
            this.showJoin(code, lookup);
            return null;
          },
          back: () => this.d.router.back() || this.title(),
        }),
      { push: true },
    );
  }

  private showJoin(code: string, lookup: LookupResult, ticket?: string, error?: { code: JoinError; taken?: number[] }): void {
    let form: ReturnType<typeof joinForm> | null = null;
    let left = false;
    this.stopBackdrop ??= this.d.backdrop();
    if (!error) this.push();
    this.d.router.show(
      "join",
      () => {
        const el = h("div", { class: "screen-host" });
        form = joinForm(el, {
          code,
          lookup: error?.taken ? { ...lookup, takenColors: error.taken } : lookup,
          expired: error?.code === "expired",
          submit: async (name, color, anyColor) => {
            const game = await this.game();
            if (left) return null;
            if (!game) return t("error.network");
            this.enter(game, code, { name, color, anyColor, ...(ticket ? { ticket } : {}) });
            return null;
          },
          back: () => {
            history.replaceState(null, "", "/");
            this.title();
          },
          refresh: () => lookupRoom(code),
        });
        if (error && error.code !== "expired") form.setError(joinErrorText(error.code), error.taken);
        return { el, leave: () => ((left = true), form?.destroy()) };
      },
      { push: true },
    );
  }

  /** The server refused the join: back to the form with the reason; the ticket stays for a retry. */
  private joinRefused(code: string, join: { ticket?: string }, err: JoinError, taken?: number[]): void {
    this.leaveSession();
    this.stopBackdrop ??= this.d.backdrop();
    void lookupRoom(code).then((lookup) => {
      if (!lookup?.exists) return this.title(t("conn.roomGone"));
      this.showJoin(code, lookup, join.ticket, { code: err, ...(taken ? { taken } : {}) });
    });
  }

  private solo(): void {
    this.push();
    let stop: (() => void) | null = null;
    let left = false;
    this.d.router.show(
      "solo",
      () => {
        const el = h("div", { class: "screen-host" });
        stop = soloPanel(el, {
          start: async (s: SoloSettings, progress) => {
            // The server starts the round as soon as the room exists, so the flat comes first.
            const game = await this.game();
            if (!game) return t("error.network");
            const timer = setInterval(() => progress(game.progress()), 200);
            await game.complete;
            // Also the things a mouse can turn into; they are the same files, so this is short.
            await Promise.race([game.world.load(game.world.map), new Promise((r) => setTimeout(r, 5000))]);
            clearInterval(timer);
            if (left) return null;
            const res = await createRoom(s);
            if ("error" in res) return apiError(res.error);
            if (left) return null;
            const color = Number(stored(COLOR_KEY));
            this.enter(game, res.code, { name: stored(NAME_KEY) || t("solo.defaultName"), color: Number.isInteger(color) && color >= 0 && color < PALETTE.length ? color : 0, ticket: res.hostTicket, ...(upright(this.touchMode) ? {} : { ready: game.world.map.id }) });
            return null;
          },
          back: () => this.d.router.back() || this.title(),
        });
        return { el, leave: () => ((left = true), stop?.()) };
      },
      { push: true },
    );
  }

  /** Solo results: the panel in "change settings" mode; confirming sends the settings and the next round. */
  private changeSolo(room: RoomView, send: (m: ClientMsg) => void, closed: () => void): void {
    if (this.d.router.overlayNames.includes("solo-change")) return;
    let stop: (() => void) | null = null;
    this.openOverlay("solo-change", () => {
      const el = h("div", { class: "overlay" });
      stop = soloPanel(el, {
        change: true,
        now: soloOf(room.settings),
        start: async (s) => {
          send({ t: "soloNext", solo: s });
          this.closeOverlay("solo-change");
          return null;
        },
        back: () => this.closeOverlay("solo-change"),
      });
      return { el, leave: () => (stop?.(), closed()) };
    });
  }

  private enter(game: Game, code: string, join: JoinInfo): void {
    this.d.uncover();
    this.stopBackdrop?.();
    this.stopBackdrop = null;
    this.d.router.clear();
    this.push(`/${code}`);
    this.leaveSession();
    const app = this;
    this.session = game.session(
      {
        root: this.sessionRoot,
        input: this.d.input,
        mouseLook: () => this.d.mouseLook(),
        lockMouse: (byItself) => this.d.lockMouse(byItself),
        cue: (name, at) => this.d.feedback.cue(name, at),
        hush: () => this.d.feedback.hush(),
        speaker: () => this.d.feedback.speaker(),
        get botsAvailable() {
          return app.d.botsAvailable();
        },
        get touch() {
          return app.touchMode;
        },
        touchControls: this.touchControls,
        leave: () => {
          history.replaceState(null, "", "/");
          this.title();
        },
        joinFailed: (err, taken) => this.joinRefused(code, join, err, taken),
        changeSolo: (room, send, closed) => this.changeSolo(room, send, closed),
        closeResultsOverlays: () => this.closeOverlay("solo-change"),
        overlayOpen: () => this.d.router.overlayNames.length > 0,
        openSettings: () => this.openSettings(),
      },
      code,
      join,
    );
  }

  private leaveSession(): void {
    this.session?.dispose();
    this.session = null;
  }

  openSettings(): void {
    this.openOverlay("settings", () =>
      settingsSheet(this.d.settings, {
        change: (s) => {
          Object.assign(this.d.settings, s);
          saveSettings(s);
          setReduceMotion(s.reduceMotion);
          this.d.onSettings?.(s);
        },
        close: () => this.closeOverlay("settings"),
      }),
    );
  }
}
