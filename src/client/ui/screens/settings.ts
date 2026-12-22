// Settings sheet (redesign-game-ui D4.19, interface v3: one sheet, captions over rows), from the
// title gear and from pause: graphics (Auto, Low, Medium or High), sound and haptics, controls,
// language and reduce motion. Changes apply at once and are remembered.
import { getLang, LANGS, onLangChange, setLang, t, type MessageKey } from "../i18n";
import { QUALITY_SETTINGS } from "../../scene/quality";
import type { Settings } from "../../settings";
import { clear, h } from "../dom";
import { icon } from "../icons";
import { setReduceMotion } from "../motion";
import type { Screen } from "../router";
import { roundButton } from "./common";

export interface SettingsHandlers {
  change(s: Settings): void;
  close(): void;
}

export function canVibrate(nav: Partial<Navigator> | undefined = typeof navigator !== "undefined" ? navigator : undefined): boolean {
  return typeof nav?.vibrate === "function";
}

function segmented<T extends string>(label: string, options: [T, string][], value: T, onPick: (v: T) => void): HTMLElement {
  const g = h("div", { class: "seg", role: "radiogroup", "aria-label": label });
  for (const [v, text] of options) {
    g.append(h("button", { type: "button", role: "radio", "aria-checked": v === value ? "true" : "false", class: v === value ? "on" : "", text, onclick: () => onPick(v) }));
  }
  return g;
}

/** A check box button (role switch): a small square that fills with the accent when on. */
function toggle(label: string, value: boolean, onChange: (v: boolean) => void): HTMLElement {
  const b = h("button", { type: "button", role: "switch", class: `switch${value ? " on" : ""}`, "aria-checked": value ? "true" : "false", "aria-label": label, onclick: () => onChange(!value) });
  b.append(icon("check"));
  return h("div", { class: "setting" }, h("span", { text: label }), b);
}

/** A section: a quiet caption over rows separated by lines. */
function section(title: string, ...body: (Node | null)[]): HTMLElement {
  return h("section", { class: "settings-section" }, h("h3", { class: "caption", text: title }), ...body);
}

export function settingsSheet(initial: Settings, handlers: SettingsHandlers, opts: { touch?: boolean } = {}): Screen {
  const el = h("div", { class: "overlay settings-overlay", role: "dialog", "aria-modal": "true", "aria-label": t("settings.title") });
  let s = { ...initial };
  const touch = opts.touch ?? (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
  const set = (patch: Partial<Settings>) => {
    s = { ...s, ...patch };
    if (patch.reduceMotion) setReduceMotion(patch.reduceMotion);
    handlers.change({ ...s });
    render();
  };
  const nameOf = (b: Element | null) => b?.getAttribute("aria-label") ?? b?.textContent ?? "";
  const render = () => {
    // The sheet is drawn anew after a change: the control in use keeps the keyboard focus.
    const focused = el.contains(document.activeElement) ? nameOf(document.activeElement) : "";
    clear(el);
    const sensKey = touch ? "touchSensitivity" : "mouseSensitivity";
    const slider = h("input", { type: "range", min: 0.2, max: 3, step: 0.1, value: s[sensKey], "aria-label": t(touch ? "pause.touchSensitivity" : "pause.mouseSensitivity") }) as HTMLInputElement;
    slider.addEventListener("change", () => set({ [sensKey]: Number(slider.value) } as Partial<Settings>));
    const volume = h("input", { type: "range", min: 0, max: 1, step: 0.05, value: s.volume, "aria-label": t("settings.volume") }) as HTMLInputElement;
    // Moving the slider also unmutes: a silent slider would look broken.
    volume.addEventListener("change", () => set({ volume: Number(volume.value), muted: false }));
    const panel = h(
      "div",
      { class: "panel sheet settings" },
      h("div", { class: "sheet-head" }, h("h2", { text: t("settings.title") }), roundButton("close", t("settings.close"), handlers.close)),
      section(t("settings.quality"), segmented(t("settings.quality"), QUALITY_SETTINGS.map((q) => [q, t(`settings.quality.${q}` as MessageKey)] as [typeof q, string]), s.quality, (q) => set({ quality: q }))),
      section(
        t("settings.sound"),
        h("div", { class: "setting" }, h("span", { text: t("settings.volume") }), volume, h("span", { class: "value", text: `${Math.round(s.volume * 100)}%` })),
        toggle(t("settings.mute"), s.muted, (v) => set({ muted: v })),
        canVibrate() ? toggle(t("settings.haptics"), s.haptics, (v) => set({ haptics: v })) : null,
      ),
      section(t("settings.controls"), h("div", { class: "setting" }, h("span", { text: t(touch ? "pause.touchSensitivity" : "pause.mouseSensitivity") }), slider, h("span", { class: "value", text: `${s[sensKey].toFixed(1)}×` })), toggle(t("pause.invertY"), s.invertY, (v) => set({ invertY: v }))),
      section(t("pause.language"), segmented(t("pause.language"), LANGS.map((l) => [l, t(`lang.${l}` as MessageKey)] as [typeof l, string]), getLang(), (l) => setLang(l))),
      section(t("settings.reduceMotion"), segmented(t("settings.reduceMotion"), [["system", t("settings.rm.system")], ["on", t("settings.rm.on")], ["off", t("settings.rm.off")]], s.reduceMotion, (v) => set({ reduceMotion: v }))),
    );
    el.append(panel);
    if (focused) ([...el.querySelectorAll("button, input")].find((b) => nameOf(b) === focused) as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent) => {
    // The top sheet takes Escape; it does not reach the game's pause toggle.
    if (e.key !== "Escape") return;
    e.stopPropagation();
    handlers.close();
  };
  render();
  let off: (() => void) | null = null;
  let returnFocus: Element | null = null;
  return {
    el,
    enter: () => {
      returnFocus = document.activeElement;
      off = onLangChange(render);
      document.addEventListener("keydown", onKey);
      (el.querySelector(".sheet-head button") as HTMLElement | null)?.focus();
    },
    leave: () => {
      off?.();
      document.removeEventListener("keydown", onKey);
      (returnFocus as HTMLElement | null)?.focus?.();
    },
  };
}
