// Small building blocks shared by the screens (redesign-game-ui D1, interface v3).
import { getLang, LANGS, setLang, t } from "../../i18n";
import { h } from "../dom";
import { icon, type IconName } from "../icons";

/** A small quiet label: role marks, statuses, waiting notes. */
export function chip(text: string | Node, cls = ""): HTMLElement {
  return h("span", { class: `chip ${cls}`.trim() }, typeof text === "string" ? h("span", { text }) : text);
}

/** A button with an icon and a label. */
export function iconButton(name: IconName, label: string, attrs: Record<string, string | boolean | ((e: Event) => void) | undefined> = {}): HTMLButtonElement {
  const b = h("button", { type: "button", ...attrs }) as HTMLButtonElement;
  b.append(icon(name), h("span", { text: label }));
  return b;
}

/** A square icon-only button with an accessible label (48 px). */
export function roundButton(name: IconName, label: string, onclick: () => void): HTMLButtonElement {
  const b = h("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, onclick }) as HTMLButtonElement;
  b.append(icon(name));
  return b;
}

/** A key cap: the only way keys appear in text. */
export function keycap(text: string): HTMLElement {
  return h("kbd", { class: "key", text });
}

/** The language switch: a quiet text button naming the other language (two languages). */
export function langToggle(): HTMLElement {
  const wrap = h("div", { class: "lang", role: "group", "aria-label": t("pause.language") });
  for (const l of LANGS) {
    const on = l === getLang();
    wrap.append(h("button", { type: "button", class: on ? "on" : "", "aria-pressed": on ? "true" : "false", lang: l, onclick: () => setLang(l), text: t(`lang.${l}`) }));
  }
  return wrap;
}

/** The wordmark: the mouse-hole mark and the game name. */
export function wordmark(): HTMLElement {
  return h("div", { class: "wordmark" }, icon("hole", "i logo"), h("span", { text: t("app.title") }));
}
