// A round is played with the phone held sideways. Over the round, and while it is about to start, the whole screen says so;
// in the lobby and on the results a line at the bottom does. A device that does not turn plays upright after one tap.
import { h } from "./dom";
import { t } from "./i18n";
import { icon } from "./icons";

const AS_IS_KEY = "nooks:play-upright";
let asIs = false;
try {
  asIs = sessionStorage.getItem(AS_IS_KEY) === "1";
} catch {
  // No storage: it is asked again after a reload.
}

/** A phone or a tablet held upright, by somebody who did not choose to play like that. */
export const upright = (touch: boolean): boolean => touch && !asIs && innerHeight > innerWidth;

/** From now on this tab plays as the device is held. */
export function playUpright(on = true): void {
  asIs = on;
  try {
    if (on) sessionStorage.setItem(AS_IS_KEY, "1");
    else sessionStorage.removeItem(AS_IS_KEY);
  } catch {
    // It holds until the page is left.
  }
}

/** `line`: between rounds. `starting`: it waits for me, or not. `round`: it is on, with the time left. */
export type TurnState = { at: "off" | "line" } | { at: "starting"; waits: boolean } | { at: "round"; time: string };

export class TurnPhone {
  private readonly title = h("p", { class: "turn-title" });
  private readonly note = h("p", { class: "turn-note num" });
  private readonly play = h("button", { type: "button", class: "quiet", onclick: () => playUpright() });
  private readonly line = h("span", {});
  readonly full = h("div", { class: "turn-phone", role: "status", hidden: true }, icon("rotate"), this.title, this.note, this.play);
  readonly strip = h("div", { class: "turn-strip", role: "status", hidden: true }, icon("rotate"), this.line);
  private shown = "";

  /** `tapped`: a tap on the message, which a browser lets turn the screen itself. */
  constructor(tapped: () => void) {
    this.full.addEventListener("pointerup", (e) => {
      if (e.isTrusted && !(e.target as HTMLElement).closest("button")) tapped();
    });
  }

  update(s: TurnState): void {
    const note = s.at === "round" ? t("turn.running", { time: s.time }) : s.at === "starting" ? t(s.waits ? "turn.waits" : "turn.soon") : "";
    const text = [s.at, note, t("hint.rotate")].join("|");
    if (text === this.shown) return;
    this.shown = text;
    this.full.hidden = s.at === "off" || s.at === "line";
    this.full.classList.toggle("starting", s.at === "starting");
    this.strip.hidden = s.at !== "line";
    this.title.textContent = t("hint.rotate");
    this.note.textContent = note;
    this.play.textContent = t("turn.asIs");
    this.line.textContent = t("turn.line");
  }
}
