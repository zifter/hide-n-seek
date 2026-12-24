// The solo panel (spec solo-play), interface v3: a sheet like «Играть с друзьями». Mode, role, number of
// bots, difficulty and the rules of the round, remembered on the device.
import { INFECTION } from "../../shared/constants";
import { infectionOn } from "../../shared/infection-switch";
import type { Difficulty, RoomSettings, RoundMode, SoloRole, SoloSettings } from "../../shared/protocol";
import { changedRules, parseRules, rulesOf, type RoomRules } from "../../shared/room-rules";
import { onLangChange, t, type MessageKey } from "./i18n";
import { clear, h } from "./dom";
import { icon } from "./icons";
import { foldButton, resetButton, ruleRows } from "./room-settings";
import { keepFocus } from "./shop";

type SoloDifficulty = Difficulty;

export interface SoloHandlers {
  /** `progress` shows how much of the flat is in (0 to 1) while the round waits for it. */
  start(s: SoloSettings, progress: (part: number) => void): Promise<string | null>;
  back(): void;
  /** "Change settings" on the results screen: the confirm button starts the next round. */
  change?: boolean;
  /** What to show instead of what this device remembers: the room may have been changed since. */
  now?: SoloSettings;
  /** A message to show at once (the panel rebuilt after a refusal). */
  error?: string;
}

const SOLO_KEY = "nooks:solo";

/** The last solo settings on this device (defaults: mouse, 5 bots, normal). */
export function loadSoloSettings(): SoloSettings {
  let saved: { role?: unknown; bots?: unknown; difficulty?: unknown; mode?: unknown; rules?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(SOLO_KEY) ?? "{}") as typeof saved;
  } catch {
    // ignore
  }
  const role: SoloRole = saved.role === "seeker" || saved.role === "turns" ? saved.role : "mouse";
  const bots = typeof saved.bots === "number" && Number.isInteger(saved.bots) && saved.bots >= 1 && saved.bots <= 9 ? saved.bots : 5;
  const difficulty: SoloDifficulty = saved.difficulty === "easy" || saved.difficulty === "hard" ? saved.difficulty : "normal";
  return { role, bots, difficulty, ...(infectionOn() && saved.mode === "infection" ? { mode: "infection" as const } : {}), ...withRules(parseRules(saved.rules)) };
}

/** The settings of a practice room as this panel has them. */
export function soloOf({ seekerMode, bots, difficulty, mode, rules }: RoomSettings): SoloSettings {
  const role: SoloRole = seekerMode === "host" ? "seeker" : seekerMode === "notHost" ? "mouse" : "turns";
  return { role, bots: Math.min(9, Math.max(1, bots)), difficulty, ...(mode ? { mode } : {}), ...(rules ? { rules } : {}) };
}

/** Only what differs from the usual rules. */
function withRules(chosen: Partial<RoomRules>): Pick<SoloSettings, "rules"> {
  const rules = changedRules(chosen);
  return rules ? { rules } : {};
}

export function saveSoloSettings(s: SoloSettings): void {
  try {
    localStorage.setItem(SOLO_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** The solo panel (add-solo-bots 5.1): mode, role, bots and the rules of the round, remembered. */
export function soloPanel(root: HTMLElement, handlers: SoloHandlers): () => void {
  let { role, bots, difficulty, mode = "hide", rules: chosen = {} } = handlers.now ?? loadSoloSettings();
  let open = false;
  /** Infection needs so many bots beside me; the wish for it stays when there are fewer. */
  const needs = INFECTION.minPlayers - 1;
  const modeNow = (): RoundMode => (bots >= needs ? mode : "hide");
  let busy = false;
  let part: number | null = null;
  let error = handlers.error ?? "";
  let showPart = () => {};
  const render = () => {
    clear(root);
    const choice = <T extends string>(cur: T, v: T, key: MessageKey, set: (v: T) => void) =>
      h("button", { type: "button", disabled: busy, class: `choice${cur === v ? " on" : ""}`, "aria-pressed": cur === v ? "true" : "false", text: t(key), onclick: () => (set(v), render()) });
    const slider = h("input", { type: "range", disabled: busy, min: 1, max: 9, step: 1, value: bots, "aria-label": t("solo.bots", { n: bots }) }) as HTMLInputElement;
    slider.addEventListener("input", () => {
      bots = Number(slider.value);
      showMode();
      showRules();
      label.textContent = t("solo.bots", { n: bots });
    });
    const label = h("span", { text: t("solo.bots", { n: bots }) });
    const setRole = (v: SoloRole) => (role = v);
    const setDiff = (v: SoloDifficulty) => (difficulty = v);
    const seg = (label: string, ...buttons: HTMLElement[]) => h("div", { class: "seg", role: "group", "aria-label": label }, ...buttons);
    const modeBox = h("div", { class: "setting mode" });
    /** Again by itself while the slider moves: the slider must not be replaced then. */
    const showMode = () => {
      const pick = (v: RoundMode, off = false) => h("button", { type: "button", disabled: busy || off, class: `choice${modeNow() === v ? " on" : ""}`, "aria-pressed": modeNow() === v ? "true" : "false", "aria-describedby": "mode-note", text: t(`mode.${v}`), onclick: () => ((mode = v), showMode(), showRules()) });
      const few = bots < needs;
      modeBox.replaceChildren(h("span", { text: t("mode.title") }), seg(t("mode.title"), pick("hide"), pick("infection", few)), h("p", { class: "caption mode-note", id: "mode-note", text: few ? t("mode.needsBots", { n: needs }) : t("mode.about") }));
    };
    showMode();
    const rulesBox = h("div", { class: "rules-of-round" });
    /** By itself too: the sheet stays where it was scrolled to. */
    const showRules = () =>
      keepFocus(rulesBox, () => {
        const set = (r: Partial<RoomRules>) => ((chosen = { ...chosen, ...r }), showRules());
        rulesBox.replaceChildren(
          foldButton(chosen, { open, toggle: () => ((open = !open), showRules()) }, busy),
          ...(open ? [...ruleRows(rulesOf(chosen), { infection: infectionOn() && modeNow() === "infection", set, disabled: busy }), resetButton(!!changedRules(chosen) || mode !== "hide", () => ((chosen = {}), (mode = "hide"), showMode(), showRules()), busy)] : []),
        );
      });
    showRules();
    const back = h("button", { type: "button", class: "icon-btn", "aria-label": t("solo.back"), title: t("solo.back"), onclick: handlers.back }) as HTMLButtonElement;
    back.append(icon("back"));
    const goText = () => (busy && part !== null ? t("solo.loading", { p: Math.floor(part * 100) }) : handlers.change ? t("solo.applyNext") : t("solo.start"));
    const go = h("button", {
      type: "button",
      class: "primary big block",
      disabled: busy,
      text: goText(),
      onclick: async () => {
        const s: SoloSettings = { role, bots, difficulty, ...(infectionOn() && modeNow() === "infection" ? { mode: "infection" as const } : {}), ...withRules(chosen) };
        saveSoloSettings(s);
        busy = true;
        part = handlers.change ? null : 0;
        render();
        const err = await handlers.start(s, (p) => {
          part = p;
          showPart();
        });
        busy = false;
        part = null;
        error = err ?? "";
        if (err) render();
      },
    });
    showPart = () => void (go.textContent = goText());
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
          infectionOn() ? modeBox : null,
          h("div", { class: "setting" }, h("span", { text: t("solo.role") }), seg(t("solo.role"), choice(role, "mouse", "solo.roleMouse", setRole), choice(role, "seeker", "solo.roleSeeker", setRole), choice(role, "turns", "solo.roleTurns", setRole))),
          h("label", { class: "setting" }, label, slider),
          h("div", { class: "setting" }, h("span", { text: t("solo.difficulty") }), seg(t("solo.difficulty"), choice(difficulty, "easy", "bots.easy", setDiff), choice(difficulty, "normal", "bots.normal", setDiff), choice(difficulty, "hard", "bots.hard", setDiff))),
          rulesBox,
          go,
          error ? h("p", { class: "error", role: "alert", text: error }) : null,
        ),
      ),
    );
  };
  render();
  const off = onLangChange(render);
  return () => off();
}

