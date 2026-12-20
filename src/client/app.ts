// The app shell: title, friends (create or join by code), the join form, room links, solo, settings,
// and the room session (specs game-rooms, game-hosting, solo-play, game-ui).
import { PALETTE } from "../shared/constants";
import type { ClientMsg, JoinError, RoomView, SoloSettings } from "../shared/protocol";
import { DEEP_LINK_PATH, normalizeRoomCode } from "../shared/roomCode";
import { GameSession } from "./game/session";
import type { InputSource } from "./input/input";
import { createRoom, lookupRoom, type LookupResult } from "./net/api";
import { storedToken } from "./net/socket";
import type { Stage } from "./scene/stage";
import type { World } from "./scene/world";
import { saveSettings, type Settings } from "./settings";
import { h } from "./ui/dom";
import { t } from "./ui/i18n";
import { setReduceMotion } from "./ui/motion";
import type { Router } from "./ui/router";
import { friendsScreen } from "./ui/screens/friends";
import { joinForm } from "./ui/screens/join";
import { settingsSheet } from "./ui/screens/settings";
import { titleScreen } from "./ui/screens/title";
import { soloPanel } from "./ui/solo";

export interface AppDeps {
  stage: Stage;
  world: World;
  router: Router;
  root: HTMLElement;
  input: InputSource;
  settings: Settings;
  botsAvailable: boolean;
  touch: boolean;
  /** Resumes the slow look around behind the menus; returns its stop. */
  backdrop(): () => void;
  /** Called when the input sensitivity changes. */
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
  private sessionRoot = h("div", { class: "session" });

  constructor(private readonly d: AppDeps) {
    d.root.append(this.sessionRoot);
    // Browser Back (also Android's): close the top overlay, go back a menu, or ask before leaving a
    // round. Every menu step and the room push a history entry, so Back never leaves the site.
    window.addEventListener("popstate", () => this.onBack());
  }

  private onBack(): void {
    if (this.d.router.overlayNames.length) {
      this.d.router.close();
      this.keepEntry();
      return;
    }
    if (this.session) {
      this.keepEntry();
      this.session.askLeave();
      return;
    }
    if (!this.d.router.back()) this.title();
  }

  /** Puts back the history entry Back just used, so the page stays where it is. */
  private keepEntry(): void {
    history.pushState({ nooks: 1 }, "", location.pathname);
  }

  private push(path = location.pathname): void {
    history.pushState({ nooks: 1 }, "", path);
  }

  /** The first screen: a room link opens its join form (or rejoins with a stored token), else the title. */
  async route(): Promise<void> {
    const m = DEEP_LINK_PATH.exec(location.pathname);
    const code = m ? normalizeRoomCode(m[1]!) : null;
    if (code) {
      const token = storedToken(code);
      if (token) return this.enter(code, { name: stored(NAME_KEY) || t("solo.defaultName"), color: Number(stored(COLOR_KEY)) || 0 });
      const lookup = await lookupRoom(code);
      if (lookup?.exists) return this.showJoin(code, lookup);
      history.replaceState(null, "", "/");
      return this.title(t("start.notFound"));
    }
    this.title();
  }

  title(error?: string): void {
    this.leaveSession();
    this.stopBackdrop ??= this.d.backdrop();
    this.d.router.show("title", () =>
      titleScreen(
        {
          friends: () => this.friends(),
          solo: this.d.botsAvailable ? () => this.solo() : undefined,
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
            const res = await createRoom();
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
    if (!error) this.push();
    this.d.router.show(
      "join",
      () => {
        const el = h("div", { class: "screen-host" });
        form = joinForm(el, {
          code,
          lookup: error?.taken ? { ...lookup, takenColors: error.taken } : lookup,
          expired: error?.code === "expired",
          submit: async (name, color) => {
            this.enter(code, { name, color, ...(ticket ? { ticket } : {}) });
            return null;
          },
          back: () => {
            history.replaceState(null, "", "/");
            this.title();
          },
          refresh: () => lookupRoom(code),
        });
        if (error && error.code !== "expired") form.setError(joinErrorText(error.code), error.taken);
        return { el, leave: () => form?.destroy() };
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
    this.d.router.show(
      "solo",
      () => {
        const el = h("div", { class: "screen-host" });
        stop = soloPanel(el, {
          start: async (s: SoloSettings) => {
            const res = await createRoom(s);
            if ("error" in res) return apiError(res.error);
            const color = Number(stored(COLOR_KEY));
            this.enter(res.code, { name: stored(NAME_KEY) || t("solo.defaultName"), color: Number.isInteger(color) && color >= 0 && color < PALETTE.length ? color : 0, ticket: res.hostTicket });
            return null;
          },
          back: () => this.d.router.back() || this.title(),
        });
        return { el, leave: () => stop?.() };
      },
      { push: true },
    );
  }

  /** Solo results: the panel in "change settings" mode; confirming sends the settings and the next round. */
  private changeSolo(_room: RoomView, send: (m: ClientMsg) => void): void {
    if (this.d.router.overlayNames.includes("solo-change")) return;
    let stop: (() => void) | null = null;
    this.d.router.open("solo-change", () => {
      const el = h("div", { class: "overlay" });
      stop = soloPanel(el, {
        change: true,
        start: async (s) => {
          send({ t: "soloNext", solo: s });
          this.d.router.close("solo-change");
          return null;
        },
        back: () => this.d.router.close("solo-change"),
      });
      return { el, leave: () => stop?.() };
    });
  }

  private enter(code: string, join: { name: string; color: number; ticket?: string }): void {
    this.stopBackdrop?.();
    this.stopBackdrop = null;
    this.d.router.clear();
    this.push(`/${code}`);
    this.leaveSession();
    this.session = new GameSession(
      {
        stage: this.d.stage,
        world: this.d.world,
        root: this.sessionRoot,
        input: this.d.input,
        botsAvailable: this.d.botsAvailable,
        touch: this.d.touch,
        leave: () => {
          history.replaceState(null, "", "/");
          this.title();
        },
        joinFailed: (err, taken) => this.joinRefused(code, join, err, taken),
        changeSolo: (room, send) => this.changeSolo(room, send),
        closeResultsOverlays: () => this.d.router.close("solo-change"),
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
    this.d.router.open("settings", () =>
      settingsSheet(this.d.settings, {
        change: (s) => {
          Object.assign(this.d.settings, s);
          saveSettings(s);
          setReduceMotion(s.reduceMotion);
          this.d.world.setQuality(s.quality);
          this.d.onSettings?.(s);
        },
        close: () => this.d.router.close("settings"),
      }),
    );
  }
}
