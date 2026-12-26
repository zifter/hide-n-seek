// Player card: the join form, also opened by a room link (redesign-game-ui D4.5). It locks
// exactly the colours the room lookup reports as taken (the server decides which count), and shows a
// live preview and the running-round note.
import { PALETTE, ROOM } from "../../../shared/constants";
import { sanitizeName } from "../../../shared/identity";
import { onLangChange, t } from "../i18n";
import type { LookupResult } from "../../net/api";
import { clear, colorHex, h } from "../dom";
import { roundButton } from "./common";

export interface JoinFormOptions {
  code: string;
  lookup: LookupResult;
  /** Returns an error message (already translated) or null on success. */
  submit(name: string, color: number, anyColor: boolean): Promise<string | null>;
  back(): void;
  refresh(): Promise<LookupResult | null>;
  /** The seat of a stored token expired: say so and prefill the last name and color. */
  expired?: boolean;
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

const inPalette = (c: number) => Number.isInteger(c) && c >= 0 && c < PALETTE.length;

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode
  }
}

export function joinForm(root: HTMLElement, opts: JoinFormOptions): { setError(msg: string, taken?: number[]): void; destroy(): void } {
  let name = stored(NAME_KEY);
  let taken = new Set(opts.lookup.takenColors);
  const last = Number(stored(COLOR_KEY) || NaN);
  const free = () => PALETTE.map((_, i) => i).filter((i) => !taken.has(i));
  /** Any free one: friends who open the link together should not all be offered the same. */
  const anyFree = () => free()[Math.floor(Math.random() * free().length)] ?? -1;
  let color = inPalette(last) && !taken.has(last) ? last : anyFree();
  /** Pressed here, not offered or remembered: only then another colour will not do. */
  let picked = false;
  let error = "";
  let busy = false;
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
            picked = true;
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
      const err = await opts.submit(n, color, !picked);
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
        // At the top: a phone does not show the whole form.
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
        opts.expired ? h("p", { class: "note", role: "status", text: t("join.expired") }) : null,
        h("label", { class: "caption", for: "join-name", text: t("join.name") }),
        input,
        h("label", { class: "caption", text: t("join.color") }),
        swatches,
        running ? h("p", { class: "note info", text: t("join.running") }) : null,
        h("button", { type: "submit", class: "primary big", disabled: busy || color < 0, text: busy ? t("lobby.art") : t("join.submit") }),
      ),
    );
    if (!name) input.focus({ preventScroll: true });
    if (error) el.querySelector(".error")?.scrollIntoView?.({ block: "nearest" });
  };

  render();
  const off = onLangChange(render);
  return {
    setError(msg: string, newTaken?: number[]) {
      error = msg;
      busy = false;
      if (newTaken) {
        taken = new Set(newTaken);
        if (taken.has(color)) {
          color = anyFree();
          picked = false;
        }
      }
      render();
    },
    destroy() {
      off();
      el.remove();
    },
  };
}

