// Pause (redesign-game-ui D4.20, interface v3): the round keeps running. Live timer, resume, settings, the
// controls of the current role, and leaving with a confirmation.
import { t, type MessageKey } from "../../i18n";
import { clear, h } from "../dom";
import { icon, type IconName } from "../icons";
import { iconButton } from "./common";

export type PauseRole = "seeker" | "hider" | "ghost" | "spectator" | "none";

export interface PauseHandlers {
  resume(): void;
  settings(): void;
  leave(): void;
  /** Seconds left in the phase, read every second while pause is open. */
  secondsLeft(): number | null;
  role(): PauseRole;
  touch: boolean;
  /** The round's map, named when the room offers a choice (add-map-choice: a persistent label). */
  map?: string;
}

const CONTROLS: Record<"seeker" | "hider" | "ghost", [string, IconName, MessageKey][]> = {
  seeker: [["WASD", "jump", "rules.move"], ["key.lmb", "net", "touch.net"], ["Q", "trap", "reveal.items"], ["Space", "jump", "touch.jump"]],
  hider: [["WASD", "jump", "rules.move"], ["Q", "mask", "touch.transform"], ["E", "cheese", "touch.cheese"], ["Space", "jump", "touch.jump"]],
  ghost: [["WASD", "ghost", "rules.fly"], ["key.lmb", "prank", "touch.prank"], ["Space", "up", "touch.up"], ["Shift", "down", "touch.down"]],
};

export function renderPause(root: HTMLElement, handlers: PauseHandlers): () => void {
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
      const rows = role === "seeker" || role === "hider" || role === "ghost" ? CONTROLS[role] : [];
      body = [
        h("h3", { text: t("pause.rules") }),
        h("ul", { class: "rules" }, ...rows.map(([k, ic, label]) => h("li", {}, handlers.touch ? icon(ic) : h("kbd", { class: "key", text: k.startsWith("key.") ? t(k as MessageKey) : k }), h("span", { text: t(label) })))),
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
  return () => window.clearInterval(tick);
}

/** Opens the leave confirmation directly (browser Back inside a room). */
export function confirmLeave(root: HTMLElement): void {
  (root.querySelector(".pause .leave") as HTMLButtonElement | null)?.click();
}
