// Pause (redesign-game-ui D4.20, interface v3): the round keeps running. Live timer, resume, settings, the
// controls of the current role, and leaving with a confirmation.
import { cageOn } from "../../../shared/cage-switch";
import { onLangChange, t, type MessageKey } from "../i18n";
import { controlItems, type Without } from "../controls";
import { clear, h } from "../dom";
import { iconButton } from "./common";

export type PauseRole = "seeker" | "hider" | "caged" | "ghost" | "spectator" | "none";

export interface PauseHandlers {
  resume(): void;
  settings(): void;
  leave(): void;
  /** Seconds left in the phase, read every second while pause is open. */
  secondsLeft(): number | null;
  role(): PauseRole;
  /** In Infection the rules are others; `first`: I am the cat that has the echo. */
  infection?(): { first: boolean } | null;
  /** What the round does not have (controls.ts). */
  without?(): Without;
  touch: boolean;
  /** The round's map, named when the room offers a choice (add-map-choice: a persistent label). */
  map?: string;
}

export interface PauseView {
  /** Draws it again for a new role or language; the page that is open stays open. */
  refresh(): void;
  close(): void;
}

export function renderPause(root: HTMLElement, handlers: PauseHandlers): PauseView {
  let mode: "main" | "rules" | "confirm" = "main";
  const clock = () => {
    const s = handlers.secondsLeft();
    return s === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const render = () => {
    clear(root);
    const timer = h("span", { class: "num pause-timer", role: "timer", text: clock() });
    const head = h("div", { class: "sheet-head" }, h("h2", { text: t("pause.title") }), timer);
    let body: Node[];
    if (mode === "rules") {
      const role = handlers.role();
      const playing = role === "seeker" || role === "hider" || role === "caged" || role === "ghost" ? role : null;
      const infection = handlers.infection?.() ?? null;
      const without: Without = { ...handlers.without?.(), ...(infection ? { cage: true } : {}), ...(infection && !infection.first ? { echo: true } : {}) };
      const goal: MessageKey | null = playing === "seeker" ? (infection ? (infection.first ? "reveal.infectionCat" : "reveal.turnedGoal") : "reveal.catGoal") : playing === "hider" ? (infection ? "reveal.infectionMouse" : "reveal.mouseGoal") : null;
      const tip = playing && (infection && playing === "hider" ? (without.shop ? "rules.tip.infectionHiderNoCoins" : "rules.tip.infectionHider") : infection && playing === "seeker" ? "rules.tip.infectionSeeker" : (`rules.tip.${playing}` as const));
      body = [
        h("h3", { text: t("pause.rules") }),
        ...(goal ? [h("p", { text: t(goal) })] : []),
        ...(tip ? [h("p", { class: "muted", text: t(tip) })] : []),
        ...(cageOn() && !without.cage && (playing === "hider" || playing === "seeker") ? [h("p", { class: "muted", text: t(playing === "hider" ? "rules.tip.cageHider" : "rules.tip.cageSeeker") })] : []),
        h("ul", { class: "rules" }, ...(playing ? controlItems(playing, handlers.touch, "li", without) : [])),
        h("button", { type: "button", class: "secondary big", onclick: () => ((mode = "main"), render()), text: t("join.back") }),
      ];
    } else if (mode === "confirm") {
      body = [
        h("p", { text: t("pause.leaveConfirm") }),
        h("div", { class: "row pause-row" }, h("button", { type: "button", class: "danger-fill big", onclick: handlers.leave, text: t("pause.leaveYes") }), h("button", { type: "button", class: "primary big", onclick: () => ((mode = "main"), render()), text: t("pause.stay") })),
      ];
    } else {
      body = [
        h("p", { class: "muted", text: t("pause.live") }),
        ...(handlers.map ? [h("p", { class: "caption pause-map", text: t("map.current", { map: handlers.map }) })] : []),
        h("button", { type: "button", class: "primary big block", onclick: handlers.resume }, h("span", { text: t("pause.resume") }), handlers.touch ? null : h("kbd", { class: "key", text: "Esc" })),
        h("div", { class: "row pause-row" }, iconButton("settings", t("settings.title"), { class: "secondary", onclick: handlers.settings }), h("button", { type: "button", class: "secondary", onclick: () => ((mode = "rules"), render()), text: t("pause.rules") })),
        iconButton("leave", t("pause.leave"), { class: "danger leave", onclick: () => ((mode = "confirm"), render()) }),
      ];
    }
    root.append(h("div", { class: "panel pause", role: "dialog", "aria-modal": "true", "aria-label": t("pause.title") }, head, ...body));
    (root.querySelector(".panel button") as HTMLButtonElement | null)?.focus({ preventScroll: true });
  };
  render();
  const tick = window.setInterval(() => {
    const el = root.querySelector(".pause-timer");
    if (el) el.textContent = clock();
  }, 1000);
  const offLang = onLangChange(render);
  return {
    refresh: render,
    close: () => {
      offLang();
      window.clearInterval(tick);
    },
  };
}

/** Opens the leave confirmation directly (browser Back inside a room). */
export function confirmLeave(root: HTMLElement): void {
  (root.querySelector(".pause .leave") as HTMLButtonElement | null)?.click();
}
