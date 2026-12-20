// The solo panel (add-solo-bots 5.1), interface v3: a sheet like «Играть с друзьями».
import { DEFAULT_LEVEL, RANDOM_LEVEL } from "../../shared/level/levels";
import { onLangChange, t, type MessageKey } from "../i18n";
import { clear, h } from "./dom";
import { icon } from "./icons";
import { mapName } from "./panels";

export type SoloRole = "seeker" | "mouse" | "turns";
export type SoloDifficulty = "easy" | "normal" | "hard";

export interface SoloSettings {
  role: SoloRole;
  bots: number;
  difficulty: SoloDifficulty;
  /** A map id or "random" (add-map-choice D5); remembered. */
  map: string;
}

export interface SoloHandlers {
  start(s: SoloSettings): Promise<string | null>;
  back(): void;
  /** Subscribes to art loading progress (0-1); returns an unsubscribe. */
  progress?(cb: (f: number) => void): () => void;
  /** "Change settings" on the results screen: the confirm button starts the next round. */
  change?: boolean;
  /** The maps bots can play (from the server); the map control shows when there is more than one. */
  maps?: readonly string[];
  /** The map to show selected instead of the remembered one (the room's current choice, in change mode). */
  map?: string;
  /** A message to show at once (the panel rebuilt after a refusal). */
  error?: string;
}

const SOLO_KEY = "nooks:solo";

/** The last solo settings on this device (defaults: mouse, 5 bots, normal). */
export function loadSoloSettings(): SoloSettings {
  let saved: { role?: unknown; bots?: unknown; difficulty?: unknown; map?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(SOLO_KEY) ?? "{}") as typeof saved;
  } catch {
    // ignore
  }
  const role: SoloRole = saved.role === "seeker" || saved.role === "turns" ? saved.role : "mouse";
  const bots = typeof saved.bots === "number" && Number.isInteger(saved.bots) && saved.bots >= 1 && saved.bots <= 9 ? saved.bots : 5;
  const difficulty: SoloDifficulty = saved.difficulty === "easy" || saved.difficulty === "hard" ? saved.difficulty : "normal";
  const map = typeof saved.map === "string" && saved.map.length <= 32 ? saved.map : DEFAULT_LEVEL;
  return { role, bots, difficulty, map };
}

export function saveSoloSettings(s: SoloSettings): void {
  try {
    localStorage.setItem(SOLO_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** The solo panel (add-solo-bots 5.1): role, number of bots and difficulty, remembered. */
export function soloPanel(root: HTMLElement, handlers: SoloHandlers): () => void {
  let { role, bots, difficulty, map } = loadSoloSettings();
  if (handlers.map) map = handlers.map;
  const maps = handlers.maps ?? [];
  // A remembered map the server no longer offers for bots: the default (or the first offered).
  if (!handlers.map && map !== RANDOM_LEVEL && !maps.includes(map)) map = maps.includes(DEFAULT_LEVEL) || !maps.length ? DEFAULT_LEVEL : maps[0]!;
  let busy = false;
  let error = handlers.error ?? "";
  let progress = 0;
  const render = () => {
    clear(root);
    const choice = <T extends string>(cur: T, v: T, key: MessageKey, set: (v: T) => void) =>
      h("button", { type: "button", class: `choice${cur === v ? " on" : ""}`, "aria-pressed": cur === v ? "true" : "false", text: t(key), onclick: () => (set(v), render()) });
    const slider = h("input", { type: "range", min: 1, max: 9, step: 1, value: bots, "aria-label": t("solo.bots", { n: bots }) }) as HTMLInputElement;
    slider.addEventListener("input", () => {
      bots = Number(slider.value);
      label.textContent = t("solo.bots", { n: bots });
    });
    const label = h("span", { text: t("solo.bots", { n: bots }) });
    const setRole = (v: SoloRole) => (role = v);
    const setDiff = (v: SoloDifficulty) => (difficulty = v);
    const setMap = (v: string) => (map = v);
    const mapChoice = (v: string) =>
      h("button", { type: "button", class: `choice${map === v ? " on" : ""}`, "aria-pressed": map === v ? "true" : "false", "data-map": v, text: mapName(v), onclick: () => (setMap(v), render()) });
    const seg = (label: string, ...buttons: HTMLElement[]) => h("div", { class: "seg", role: "group", "aria-label": label }, ...buttons);
    const back = h("button", { type: "button", class: "icon-btn", "aria-label": t("solo.back"), title: t("solo.back"), onclick: handlers.back }) as HTMLButtonElement;
    back.append(icon("back"));
    root.append(
      h(
        "div",
        { class: "screen-wrap solo-screen" },
        h("div", { class: "title-top" }, back),
        h(
          "main",
          { class: "panel sheet solo" },
          h("h2", { text: handlers.change ? t("solo.change") : t("solo.title") }),
          h("p", { class: "muted small", text: t("solo.pilot") }),
          h("div", { class: "setting" }, h("span", { text: t("solo.role") }), seg(t("solo.role"), choice(role, "mouse", "solo.roleMouse", setRole), choice(role, "seeker", "solo.roleSeeker", setRole), choice(role, "turns", "solo.roleTurns", setRole))),
          h("label", { class: "setting" }, label, slider),
          h("div", { class: "setting" }, h("span", { text: t("solo.difficulty") }), seg(t("solo.difficulty"), choice(difficulty, "easy", "bots.easy", setDiff), choice(difficulty, "normal", "bots.normal", setDiff), choice(difficulty, "hard", "bots.hard", setDiff))),
          maps.length > 1 ? h("div", { class: "setting solo-map" }, h("span", { text: t("map.title") }), seg(t("map.title"), ...maps.map(mapChoice), mapChoice(RANDOM_LEVEL))) : null,
          h("button", {
            type: "button",
            class: "primary big block",
            disabled: busy,
            text: busy && !handlers.change ? t("solo.loading", { p: Math.round(progress * 100) }) : handlers.change ? t("solo.applyNext") : t("solo.start"),
            onclick: async () => {
              const s = { role, bots, difficulty, map };
              saveSoloSettings(s);
              busy = true;
              render();
              const err = await handlers.start(s);
              busy = false;
              error = err ?? "";
              if (err) render();
            },
          }),
          progress > 0 && progress < 1 && !handlers.change ? h("div", { class: "bar", role: "progressbar", "aria-valuenow": Math.round(progress * 100), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${Math.round(progress * 100)}%` })) : null,
          error ? h("p", { class: "error", role: "alert", text: error }) : null,
        ),
      ),
    );
  };
  const unsub =
    handlers.progress?.((f) => {
      const before = Math.round(progress * 20);
      progress = f;
      if (Math.round(f * 20) !== before) render();
    }) ?? (() => {});
  render();
  const off = onLangChange(render);
  return () => {
    unsub();
    off();
  };
}

