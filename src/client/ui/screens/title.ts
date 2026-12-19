// Title screen (redesign-game-ui D4.2): wordmark, the show bug, «В эфир с друзьями» and
// «Репетиция в одиночку» (only when the server has bots), language and settings.
import { onLangChange, t } from "../../i18n";
import { clear, h } from "../dom";
import type { Screen } from "../router";
import { bug, iconButton, langToggle, roundButton, wordmark } from "./common";

export interface TitleHandlers {
  friends(): void;
  /** Present when the server has bots. */
  solo?: () => void;
  settings(): void;
}

export function titleScreen(handlers: TitleHandlers, error?: string): Screen {
  const el = h("div", { class: "screen-wrap title-screen" });
  // The pre-rendered still of the kitchen set fades in when loaded; the CSS stage paints first (D12a).
  const still = h("img", { class: "title-still", alt: "", "aria-hidden": "true", decoding: "async", fetchpriority: "low", src: "/ui/title-1600.webp", srcset: "/ui/title-800.webp 800w, /ui/title-1600.webp 1600w", sizes: "100vw" }) as HTMLImageElement;
  still.addEventListener("load", () => still.classList.add("loaded"));
  const render = () => {
    clear(el);
    el.append(
      still,
      h("div", { class: "title-beams" }),
      h("div", { class: "title-top" }, langToggle(), roundButton("gear", t("settings.title"), handlers.settings)),
      h(
        "main",
        { class: "title-main" },
        h("h1", { class: "title-mark" }, wordmark()),
        bug(t("app.tagline"), "live tagline"),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
        h(
          "div",
          { class: "title-actions" },
          iconButton("friends", t("start.friends"), { class: "primary big", onclick: handlers.friends }),
          handlers.solo ? iconButton("play", t("start.solo"), { class: "secondary big", onclick: handlers.solo }) : null,
        ),
      ),
      h("div", { class: "title-foot" }, bug(t("title.onAir"))),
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
