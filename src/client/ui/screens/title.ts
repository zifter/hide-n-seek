// Title screen (redesign-game-ui D4.2, interface v3): the 3D scene behind, the wordmark, one line
// about the game, «Играть с друзьями» and «Тренировка с ботами» (only when the server has bots),
// then settings and the language at the bottom.
import { onLangChange, t } from "../i18n";
import { clear, h } from "../dom";
import type { Screen } from "../router";
import { iconButton, langToggle, wordmark } from "./common";

export interface TitleHandlers {
  friends(): void;
  /** Present when the server has bots. */
  solo?: () => void;
  settings(): void;
}

export function titleScreen(handlers: TitleHandlers, error?: string): Screen {
  const el = h("div", { class: "screen-wrap title-screen" });
  const render = () => {
    clear(el);
    el.append(
      h("div", { class: "title-shade" }),
      h(
        "main",
        { class: "title-main" },
        h("h1", { class: "title-mark" }, wordmark()),
        h("p", { class: "tagline", text: t("app.tagline") }),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
        h(
          "div",
          { class: "title-actions" },
          h("button", { type: "button", class: "primary big", onclick: handlers.friends, text: t("start.friends") }),
          handlers.solo ? h("button", { type: "button", class: "secondary big", onclick: handlers.solo, text: t("start.solo") }) : null,
        ),
      ),
      h("div", { class: "title-foot" }, iconButton("settings", t("settings.title"), { class: "quiet", "aria-label": t("settings.title"), onclick: handlers.settings }), langToggle()),
    );
  };
  render();
  let off: (() => void) | null = null;
  return {
    el,
    enter: () => {
      off = onLangChange(render);
      (el.querySelector(".title-actions button") as HTMLButtonElement | null)?.focus({ preventScroll: true });
    },
    leave: () => off?.(),
  };
}
