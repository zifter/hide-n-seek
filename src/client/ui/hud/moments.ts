// Phase moments for milestone 1 (redesign-game-ui D4.8-D4.16, interface v3): the role reveal at the
// round start, «Кот ищет» / «Ищи» when seeking starts, and the catch line under the timer. They
// never take input (the player keeps control) and each lasts at most 2 s; the results screen
// replaces whatever is showing.
import { t } from "../i18n";
import { controlItems, type Without } from "../controls";
import { h } from "../dom";
import { icon } from "../icons";
import { play } from "../motion";

export const MOMENT_MS = { reveal: 1600, firstReveal: 5000, turned: 2000, banner: 1200, free: 1600, catchLine: 2000, finale: 2000, hitMark: 360 } as const;

export class Moments {
  readonly el = h("div", { class: "moments" });
  private timers: number[] = [];
  /** Until then a key or a tap does not dismiss the reveal (a newcomer's first steps). */
  private keepUntil = 0;
  /** Any key or tap dismisses the reveal; the input still goes to the game (not consumed). */
  private dismiss = () => void (performance.now() >= this.keepUntil && this.endCard());

  constructor() {
    window.addEventListener("keydown", this.dismiss, { passive: true });
    window.addEventListener("pointerdown", this.dismiss, { passive: true });
  }

  dispose(): void {
    this.clear();
    window.removeEventListener("keydown", this.dismiss);
    window.removeEventListener("pointerdown", this.dismiss);
  }

  /** The round-end line over the darkened scene; above a replay it leaves the middle free and dark comes last. */
  roundEnd(text: string, replay = false): void {
    this.clear();
    this.show(h("div", { class: `moment round-end${replay ? " over-replay" : ""}`, "data-moment": "round-end" }, h("div", { class: "shade" }), h("div", { class: "round-end-text", text })), 1200, "bannerIn");
  }

  /** A card is on screen: it says everything itself, and what else there is to say waits for its end. */
  get card(): boolean {
    return this.el.querySelector('[data-moment="reveal"]') !== null;
  }

  /** Puts the card away: the player is past it. */
  endCard(): void {
    this.el.querySelector('[data-moment="reveal"]')?.remove();
  }

  private show(node: HTMLElement, ms: number, kind: "revealIn" | "bannerIn" | "plateIn" | "hitMark"): void {
    this.el.append(node);
    void play(node, kind);
    this.timers.push(window.setTimeout(() => node.remove(), ms));
  }

  /** The role reveal under the timer: who you are, the goal and this device's controls. */
  reveal(role: "seeker" | "hider", opts: { touch: boolean; newcomer: boolean; infection?: boolean; without?: Without }): void {
    this.clear();
    this.keepUntil = opts.newcomer ? performance.now() + MOMENT_MS.reveal : 0;
    const cat = role === "seeker";
    const goal = t(opts.infection ? (cat ? "reveal.infectionCat" : "reveal.infectionMouse") : cat ? "reveal.catGoal" : "reveal.mouseGoal");
    this.role(role, t(cat ? "reveal.cat" : "reveal.mouse"), goal, opts.touch, opts.newcomer ? MOMENT_MS.firstReveal : MOMENT_MS.reveal, opts.without ?? {});
  }

  /** Infection: I am a cat from now on, without what only the first one has. */
  turned(touch: boolean): void {
    this.clear();
    // Whoever still holds a key from the run reads it too.
    this.keepUntil = performance.now() + MOMENT_MS.turned;
    this.role("seeker", t("reveal.turned"), t("reveal.turnedGoal"), touch, MOMENT_MS.turned, { cage: true, echo: true }, "turned");
  }

  private role(role: "seeker" | "hider", title: string, goal: string, touch: boolean, ms: number, without: Without, look: string = role): void {
    const card = h(
      "div",
      { class: "plate reveal-card" },
      icon(role === "seeker" ? "cat" : "mouse", `i big${role === "seeker" ? " cat" : ""}`),
      h("div", { class: "reveal-text" }, h("span", { class: "reveal-title", text: title }), h("p", { text: goal }), h("div", { class: "reveal-keys" }, ...controlItems(role, touch, "span", without))),
    );
    this.show(h("div", { class: `moment reveal ${look}`, "data-moment": "reveal" }, card), ms, "revealIn");
  }

  /** Seeking starts: the cat is told to go, the mice that the cat is looking. */
  seek(role: "seeker" | "hider" | "other"): void {
    this.clear();
    const text = role === "seeker" ? t("moment.seek") : t("moment.catAwake");
    this.show(h("div", { class: "moment banner", "data-moment": "banner" }, h("div", { class: "plate banner-text", text })), MOMENT_MS.banner, "bannerIn");
  }

  /** The finale begins; the line under the timer says what is different in it. */
  finale(seconds: number): void {
    this.late(t("moment.finale", { s: seconds }));
  }

  /** Infection: one mouse is left, `name`, or null for me. */
  lastMouse(name: string | null): void {
    this.late(name === null ? t("moment.lastYou") : t("moment.last", { name }));
  }

  /** My card "Now you're a cat" stands where the lines go: they come after it. */
  private afterTurned(show: () => void): void {
    if (this.el.querySelector(".moment.turned")) this.timers.push(window.setTimeout(show, Math.max(0, this.keepUntil - performance.now())));
    else show();
  }

  private late(text: string): void {
    this.afterTurned(() => this.lateLine(text));
  }

  private lateLine(text: string): void {
    // A catch of the same moment stays; what comes second stands below.
    const below = this.el.querySelector('[data-moment="catch"]') ? " below" : "";
    this.show(h("div", { class: `moment banner${below}`, "data-moment": "finale" }, h("div", { class: "plate banner-text", text })), MOMENT_MS.finale, "plateIn");
  }

  /** A friend has opened the cage I was in. */
  free(): void {
    this.clear();
    this.show(h("div", { class: "moment banner", "data-moment": "free" }, h("div", { class: "plate banner-text", text: t("moment.free") })), MOMENT_MS.free, "plateIn");
  }

  /**
   * A catch: who went into the net and how many are left. The caught player reads "you", and the
   * name of the `other` one if two went in together. `caged`: I, or somebody else, went into the cage; `turned`: they are cats now.
   */
  caught(names: string[], left: number, me = false, other: string | null = null, cheese = false, caged: "me" | "other" | null = null, turned = false): void {
    const who = me ? (names.length === 2 && other ? t("catch.youAnd", { name: other }) : t("notice.caughtYou")) : names.length === 1 ? t("catch.one", { name: names[0]! }) : names.length === 2 ? t("catch.two", { a: names[0]!, b: names[1]! }) : t("catch.many", { n: names.length });
    const title = cheese ? `${who} ${t("catch.withCheese")}` : who;
    const now = turned ? t(names.length > 1 ? "catch.turnedMany" : "catch.turned") : caged ? t("catch.caged") : "";
    const caption = caged === "me" ? t("catch.cagedYou") : turned && me ? t("catch.turnedYou") : [...(now ? [now] : []), t("catch.left", { n: left })].join(" · ");
    const line = h("div", { class: "plate catch-line" }, icon("net"), h("div", {}, h("div", { class: "catch-title", text: title }), h("div", { class: "caption", text: caption })));
    this.afterTurned(() => {
      // "The cat is looking" is old news now, and so is the catch before this one; what else is there keeps its place.
      for (const old of this.el.querySelectorAll('[data-moment="banner"], [data-moment="catch"]')) old.remove();
      const below = this.el.querySelector('[data-moment="finale"], [data-moment="free"]') ? " below" : "";
      this.show(h("div", { class: `moment-catch${below}`, "data-moment": "catch" }, line), MOMENT_MS.catchLine, "plateIn");
    });
  }

  /** The cat's own catch: a short mark at the centre of the screen (spec game-ui). */
  hit(): void {
    this.show(h("div", { class: "hit-mark", "data-moment": "hit" }), MOMENT_MS.hitMark, "hitMark");
  }

  /** Removes everything at once (results, leaving). */
  clear(): void {
    for (const id of this.timers.splice(0)) window.clearTimeout(id);
    this.el.replaceChildren();
  }
}
