// Player card: the join form, also opened by a room link (redesign-game-ui D4.5). It locks
// exactly the colors the room lookup reports as taken (the server decides which count), shows a
// live preview, the running-round note, and, for a direct link, the art loading progress with its
// retries and the box fallback, without ever blocking the join.
import { PALETTE, ROOM } from "../../../shared/constants";
import { sanitizeName } from "../../../shared/identity";
import { loadArt, onArtStatus } from "../../art/assets";
import { onLangChange, t } from "../../i18n";
import type { LookupResult } from "../../net/api";
import { clear, colorHex, h } from "../dom";
import { roundButton } from "./common";

export interface JoinFormOptions {
  code: string;
  lookup: LookupResult;
  /** Returns an error message (already translated) or null on success. */
  submit(name: string, color: number): Promise<string | null>;
  back(): void;
  refresh(): Promise<LookupResult | null>;
  /** The seat of a stored token expired: say so and prefill the last name and color. */
  expired?: boolean;
  /**
   * Art loading progress for a direct link (defaults to the shared art load when the room has a
   * level); null = no art loads from this form (the room's next map is not resolved yet).
   */
  art?: null | ((onProgress: (f: number) => void, onStatus: (s: { type: "retry"; attempt: number } | { type: "failed" }) => void) => () => void);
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

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode
  }
}

const defaultArt: NonNullable<JoinFormOptions["art"]> = (onProgress, onStatus) => {
  let live = true;
  const off = onArtStatus((s) => live && onStatus(s));
  loadArt((l, total) => live && onProgress(total ? l / total : 0)).then(
    () => live && onProgress(1),
    () => {},
  );
  return () => {
    live = false;
    off();
  };
};

export function joinForm(root: HTMLElement, opts: JoinFormOptions): { setError(msg: string, taken?: number[]): void; destroy(): void } {
  let name = stored(NAME_KEY);
  let taken = new Set(opts.lookup.takenColors);
  const last = Number(stored(COLOR_KEY));
  let color = Number.isInteger(last) && last >= 0 && last < PALETTE.length && !taken.has(last) ? last : PALETTE.findIndex((_, i) => !taken.has(i));
  let error = "";
  let busy = false;
  let progress = -1;
  let artNote = "";
  const el = h("div", { class: "screen-wrap join-screen" });
  root.append(el);

  const render = () => {
    clear(el);
    const input = h("input", { class: "name-input", id: "join-name", maxlength: ROOM.nameMaxLength, value: name, autocomplete: "nickname", placeholder: t("join.name") }) as HTMLInputElement;
    const preview = h("span", { class: "pname", text: name.trim() || t("join.name") });
    input.addEventListener("input", () => {
      name = input.value;
      preview.textContent = name.trim() || t("join.name");
    });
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
          "aria-label": `${t("join.color")} ${i + 1}${off ? ` (${t("join.colorTakenShort")})` : ""}`,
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
      store(NAME_KEY, n);
      store(COLOR_KEY, String(color));
      busy = true;
      render();
      const err = await opts.submit(n, color);
      busy = false;
      if (err) {
        error = err;
        render();
      }
    };
    const running = opts.lookup.phase === "hiding" || opts.lookup.phase === "seeking";
    el.append(
      h("div", { class: "title-top" }, roundButton("back", t("join.back"), opts.back)),
      h(
        "form",
        { class: "panel sheet join-form", onsubmit: submit },
        h(
          "div",
          { class: "player-card" },
          h("span", { class: "dot big-dot", style: color >= 0 ? `background:${colorHex(PALETTE[color]!)}` : "" }),
          h("div", { class: "player-card-text" }, preview, h("span", { class: "muted small", text: `${t("join.title", { code: opts.code })} · ${t("join.players", { n: opts.lookup.playerCount })}` })),
        ),
        progress >= 0 ? h("div", { class: "bar", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(progress * 100), "aria-label": t("solo.loading", { p: Math.round(progress * 100) }) }, h("i", { style: `width:${Math.round(progress * 100)}%` })) : null,
        artNote ? h("p", { class: "muted small art-note", text: artNote }) : null,
        opts.expired ? h("p", { class: "note", role: "status", text: t("join.expired") }) : null,
        h("label", { class: "caption", for: "join-name", text: t("join.name") }),
        input,
        h("label", { class: "caption", text: t("join.color") }),
        swatches,
        running ? h("p", { class: "note info", text: t("join.running") }) : null,
        h("button", { type: "submit", class: "primary big", disabled: busy || color < 0, text: t("join.submit") }),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
      ),
    );
    if (!name) input.focus({ preventScroll: true });
  };

  const stopArt = opts.art !== null && (opts.lookup.level || opts.art)
    ? (opts.art ?? defaultArt)(
        (f) => {
          const before = Math.round(progress * 20);
          progress = f;
          if (f >= 1) artNote = "";
          if (Math.round(f * 20) !== before) render();
        },
        (s) => {
          artNote = s.type === "retry" ? t("art.retry", { n: s.attempt }) : t("art.failed");
          render();
        },
      )
    : null;
  if (stopArt && progress < 0) progress = 0;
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
    destroy() {
      off();
      stopArt?.();
      el.remove();
    },
  };
}

