// Start screen (create room, join by code) and the join form (name, color) — game-rooms.
import { PALETTE, ROOM } from "../../shared/constants";
import { sanitizeName } from "../../shared/identity";
import { normalizeRoomCode } from "../../shared/roomCode";
import { getLang, LANGS, onLangChange, setLang, t } from "../i18n";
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
