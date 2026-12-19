// Small building blocks shared by the screens (redesign-game-ui D1).
import { getLang, LANGS, setLang, t } from "../../i18n";
import { h } from "../dom";
import { icon, type IconName } from "../icons";

/** A skewed broadcast label. */
export function bug(text: string | Node, cls = ""): HTMLElement {
  return h("span", { class: `bug ${cls}`.trim() }, h("span", {}, text));
}

/** A button with an icon and a label. */
export function iconButton(name: IconName, label: string, attrs: Record<string, string | boolean | ((e: Event) => void) | undefined> = {}): HTMLButtonElement {
  const b = h("button", { type: "button", ...attrs }) as HTMLButtonElement;
  b.append(icon(name), h("span", { text: label }));
  return b;
}

/** A square round-cornered icon-only button with an accessible label (at least 48 px). */
export function roundButton(name: IconName, label: string, onclick: () => void): HTMLButtonElement {
  const b = h("button", { type: "button", class: "round", "aria-label": label, title: label, onclick }) as HTMLButtonElement;
  b.append(icon(name));
  return b;
}

/** The RU/EN switch. The screen that owns it re-renders on a language change. */
export function langToggle(): HTMLElement {
  const wrap = h("div", { class: "lang", role: "group", "aria-label": t("pause.language") });
  for (const l of LANGS) wrap.append(h("button", { type: "button", class: l === getLang() ? "on" : "", "aria-pressed": l === getLang() ? "true" : "false", onclick: () => setLang(l), text: l.toUpperCase(), title: t(`lang.${l}`) }));
  return wrap;
}

/** The «НОРКИ!» wordmark in its bulb frame. */
export function wordmark(): HTMLElement {
  return h("div", { class: "bulbs" }, h("span", { class: "wordmark", text: `${t("app.title")}!` }));
}
