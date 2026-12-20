// Start screen (create room, join by code) and the join form (name, color) — game-rooms.
import { PALETTE, ROOM } from "../../shared/constants";
import { sanitizeName } from "../../shared/identity";
import { normalizeRoomCode } from "../../shared/roomCode";
import { getLang, LANGS, onLangChange, setLang, t, type MessageKey } from "../i18n";
import type { LookupResult } from "../net/api";
import { clear, colorHex, h } from "./dom";

export function langSwitch(): HTMLElement {
  const wrap = h("div", { class: "lang" });
  const render = () => {
    clear(wrap);
    for (const l of LANGS) {
      wrap.append(h("button", { type: "button", class: l === getLang() ? "on" : "", onclick: () => setLang(l), text: l.toUpperCase(), title: t(`lang.${l}`) }));
    }
  };
  render();
  onLangChange(render);
  return wrap;
}

export interface StartHandlers {
  create(): Promise<string | null>; // returns an error message key or null
  join(code: string): Promise<string | null>;
  /** Present when the server has bots: opens the solo panel. */
  solo?: () => void;
}

export type SoloRole = "seeker" | "mouse" | "turns";
export type SoloDifficulty = "easy" | "normal" | "hard";

export interface SoloSettings {
  role: SoloRole;
  bots: number;
  difficulty: SoloDifficulty;
}

export interface SoloHandlers {
  start(s: SoloSettings): Promise<string | null>;
  back(): void;
  /** Subscribes to art loading progress (0-1); returns an unsubscribe. */
  progress?(cb: (f: number) => void): () => void;
  /** "Change settings" on the results screen: the confirm button starts the next round. */
  change?: boolean;
}

const SOLO_KEY = "nooks:solo";

/** The last solo settings on this device (defaults: mouse, 5 bots, normal). */
export function loadSoloSettings(): SoloSettings {
  let saved: { role?: unknown; bots?: unknown; difficulty?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(SOLO_KEY) ?? "{}") as typeof saved;
  } catch {
    // ignore
  }
  const role: SoloRole = saved.role === "seeker" || saved.role === "turns" ? saved.role : "mouse";
  const bots = typeof saved.bots === "number" && Number.isInteger(saved.bots) && saved.bots >= 1 && saved.bots <= 9 ? saved.bots : 5;
  const difficulty: SoloDifficulty = saved.difficulty === "easy" || saved.difficulty === "hard" ? saved.difficulty : "normal";
  return { role, bots, difficulty };
}

export function saveSoloSettings(s: SoloSettings): void {
  try {
    localStorage.setItem(SOLO_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** The solo panel (add-solo-bots 5.1): role, number of bots and difficulty, remembered. */
export function soloPanel(root: HTMLElement, handlers: SoloHandlers): () => void {
  let { role, bots, difficulty } = loadSoloSettings();
  let busy = false;
  let error = "";
  let progress = 0;
  const render = () => {
    clear(root);
    const choice = <T extends string>(cur: T, v: T, key: MessageKey, set: (v: T) => void) =>
      h("button", { type: "button", class: `choice${cur === v ? " on" : ""}`, "aria-pressed": cur === v ? "true" : "false", text: t(key), onclick: () => (set(v), render()) });
    const slider = h("input", { type: "range", min: 1, max: 9, step: 1, value: bots, "aria-label": t("solo.bots", { n: bots }) }) as HTMLInputElement;
    slider.addEventListener("input", () => {
      bots = Number(slider.value);
      label.textContent = t("solo.bots", { n: bots });
    });
    const label = h("span", { text: t("solo.bots", { n: bots }) });
    const setRole = (v: SoloRole) => (role = v);
    const setDiff = (v: SoloDifficulty) => (difficulty = v);
    root.append(
      h(
        "div",
        { class: "screen start solo" },
        handlers.change ? null : langSwitch(),
        h("h2", { text: handlers.change ? t("solo.change") : t("solo.title") }),
        h("p", { class: "muted", text: t("solo.pilot") }),
        h(
          "div",
          { class: "setting" },
          h("span", { text: t("solo.role") }),
          h("div", { class: "row" }, choice(role, "mouse", "solo.roleMouse", setRole), choice(role, "seeker", "solo.roleSeeker", setRole), choice(role, "turns", "solo.roleTurns", setRole)),
        ),
        h("label", { class: "setting" }, label, slider),
        h(
          "div",
          { class: "setting" },
          h("span", { text: t("solo.difficulty") }),
          h("div", { class: "row" }, choice(difficulty, "easy", "bots.easy", setDiff), choice(difficulty, "normal", "bots.normal", setDiff), choice(difficulty, "hard", "bots.hard", setDiff)),
        ),
        h("button", {
          type: "button",
          class: "primary big",
          disabled: busy,
          text: busy && !handlers.change ? t("solo.loading", { p: Math.round(progress * 100) }) : handlers.change ? t("solo.applyNext") : t("solo.start"),
          onclick: async () => {
            const s = { role, bots, difficulty };
            saveSoloSettings(s);
            busy = true;
            render();
            const err = await handlers.start(s);
            busy = false;
            error = err ?? "";
            if (err) render();
          },
        }),
        progress > 0 && progress < 1 && !handlers.change ? h("p", { class: "muted", text: t("solo.loading", { p: Math.round(progress * 100) }) }) : null,
        h("button", { type: "button", class: "link", text: t("solo.back"), onclick: handlers.back }),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
      ),
    );
  };
  const unsub =
    handlers.progress?.((f) => {
      const before = Math.round(progress * 20);
      progress = f;
      if (Math.round(f * 20) !== before) render();
    }) ?? (() => {});
  render();
  const off = onLangChange(render);
  return () => {
    unsub();
    off();
  };
}

export function startScreen(root: HTMLElement, handlers: StartHandlers): () => void {
  let error = "";
  let busy = false;
  let codeValue = "";
  const render = () => {
    clear(root);
    const code = h("input", { class: "code-input", maxlength: 4, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: t("start.codePlaceholder"), value: codeValue, "aria-label": t("start.joinByCode") }) as HTMLInputElement;
    code.addEventListener("input", () => {
      codeValue = code.value.toUpperCase();
      code.value = codeValue;
    });
    const submitJoin = async (e: Event) => {
      e.preventDefault();
      const c = normalizeRoomCode(codeValue);
      if (!c) {
        error = t("start.badCode");
        return render();
      }
      busy = true;
      render();
      const err = await handlers.join(c);
      busy = false;
      error = err ?? "";
      if (err) render();
    };
    root.append(
      h(
        "div",
        { class: "screen start" },
        langSwitch(),
        h("h1", { class: "title", text: t("app.title") }),
        h("p", { class: "tagline", text: t("app.tagline") }),
        h("button", {
          type: "button",
          class: "primary big",
          disabled: busy,
          text: busy ? t("start.creating") : t("start.create"),
          onclick: async () => {
            busy = true;
            render();
            const err = await handlers.create();
            busy = false;
            error = err ?? "";
            if (err) render();
          },
        }),
        h("form", { class: "join-code", onsubmit: submitJoin }, h("label", { text: t("start.joinByCode") }), code, h("button", { type: "submit", disabled: busy, text: t("start.join") })),
        handlers.solo ? h("button", { type: "button", class: "big solo-entry", disabled: busy, text: t("start.solo"), onclick: handlers.solo }) : null,
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
      ),
    );
  };
  render();
  return onLangChange(render);
}

export interface JoinFormOptions {
  code: string;
  lookup: LookupResult;
  /** Returns an error message (already translated) or null on success. */
  submit(name: string, color: number): Promise<string | null>;
  back(): void;
  refresh(): Promise<LookupResult | null>;
}

export function joinForm(root: HTMLElement, opts: JoinFormOptions): { setError(msg: string, taken?: number[]): void; destroy(): void } {
  let name = (() => {
    try {
      return localStorage.getItem("nooks:name") ?? "";
    } catch {
      return "";
    }
  })();
  let taken = new Set(opts.lookup.takenColors);
  let color = PALETTE.findIndex((_, i) => !taken.has(i));
  let error = "";
  let busy = false;
  const render = () => {
    clear(root);
    const input = h("input", { class: "name-input", maxlength: ROOM.nameMaxLength, value: name, autocomplete: "nickname", "aria-label": t("join.name"), placeholder: t("join.name") }) as HTMLInputElement;
    input.addEventListener("input", () => (name = input.value));
    const swatches = h("div", { class: "swatches", role: "radiogroup", "aria-label": t("join.color") });
    PALETTE.forEach((c, i) => {
      const off = taken.has(i);
      swatches.append(
        h("button", {
          type: "button",
          class: `swatch${i === color ? " on" : ""}${off ? " taken" : ""}`,
          style: `background:${colorHex(c)}`,
          disabled: off,
          role: "radio",
          "aria-checked": i === color ? "true" : "false",
          onclick: () => {
            color = i;
            render();
          },
        }),
      );
    });
    const submit = async (e: Event) => {
      e.preventDefault();
      const n = sanitizeName(name);
      if (!n) {
        error = t("join.nameInvalid");
        return render();
      }
      if (color < 0 || taken.has(color)) return;
      try {
        localStorage.setItem("nooks:name", n);
      } catch {
        /* private mode */
      }
      busy = true;
      render();
      const err = await opts.submit(n, color);
      busy = false;
      if (err) {
        error = err;
        render();
      }
    };
    root.append(
      h(
        "div",
        { class: "screen join" },
        langSwitch(),
        h("h2", { text: t("join.title", { code: opts.code }) }),
        h("p", { class: "muted", text: t("join.players", { n: opts.lookup.playerCount }) }),
        opts.lookup.phase === "hiding" || opts.lookup.phase === "seeking" ? h("p", { class: "note", text: t("join.running") }) : null,
        h(
          "form",
          { class: "join-form", onsubmit: submit },
          h("label", { text: t("join.name") }),
          input,
          h("label", { text: t("join.color") }),
          swatches,
          h("button", { type: "submit", class: "primary big", disabled: busy || color < 0, text: t("join.submit") }),
        ),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
        h("button", { type: "button", class: "link", onclick: opts.back, text: t("join.back") }),
      ),
    );
    if (!name) input.focus();
  };
  render();
  const off = onLangChange(render);
  return {
    setError(msg: string, newTaken?: number[]) {
      error = msg;
      busy = false;
      if (newTaken) {
        taken = new Set(newTaken);
        if (taken.has(color)) color = PALETTE.findIndex((_, i) => !taken.has(i));
      }
      render();
    },
    destroy: off,
  };
}
