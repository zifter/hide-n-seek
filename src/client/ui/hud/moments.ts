// Phase moments for milestone 1 (redesign-game-ui D4.8-D4.16, interface v3): the role reveal at the
// round start, «Кот ищет» / «Ищи» when seeking starts, and the catch line under the timer. They
// never take input (the player keeps control) and each lasts at most 2 s; the results screen
// replaces whatever is showing.
import type { Outcome } from "../../../shared/protocol";
import { t } from "../i18n";
import { controlItems } from "../controls";
import { h } from "../dom";
import { icon } from "../icons";
import { play } from "../motion";

export const MOMENT_MS = { reveal: 1600, firstReveal: 5000, banner: 1200, free: 1600, catchLine: 2000, finale: 2000, hitMark: 360 } as const;

export class Moments {
  readonly el = h("div", { class: "moments" });
  private timers: number[] = [];
  /** Until then a key or a tap does not dismiss the reveal (a newcomer's first steps). */
  private keepUntil = 0;
  /** Any key or tap dismisses the reveal; the input still goes to the game (not consumed). */
  private dismiss = () => void (performance.now() >= this.keepUntil && this.el.querySelector('[data-moment="reveal"]')?.remove());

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
  roundEnd(outcome: Outcome, replay = false): void {
    this.clear();
    const key = ({ seeker: "results.seeker", hiders: "results.hiders", cheese: "results.cheese", last: "results.last", aborted: "results.abandoned", empty: "results.none", cold: "results.cold" } as const)[outcome];
    this.show(h("div", { class: `moment round-end${replay ? " over-replay" : ""}`, "data-moment": "round-end" }, h("div", { class: "shade" }), h("div", { class: "round-end-text", text: t(key) })), 1200, "bannerIn");
  }

  private show(node: HTMLElement, ms: number, kind: "revealIn" | "bannerIn" | "plateIn" | "hitMark"): void {
    this.el.append(node);
    void play(node, kind);
    this.timers.push(window.setTimeout(() => node.remove(), ms));
  }

  /** The role reveal under the timer: who you are, the goal and this device's controls. */
  reveal(role: "seeker" | "hider", opts: { touch: boolean; newcomer: boolean }): void {
    this.clear();
    this.keepUntil = opts.newcomer ? performance.now() + MOMENT_MS.reveal : 0;
    const card = h(
      "div",
      { class: "plate reveal-card" },
      icon(role === "seeker" ? "cat" : "mouse", `i big${role === "seeker" ? " cat" : ""}`),
      h("div", { class: "reveal-text" }, h("span", { class: "reveal-title", text: t(role === "seeker" ? "reveal.cat" : "reveal.mouse") }), h("p", { text: t(role === "seeker" ? "reveal.catGoal" : "reveal.mouseGoal") }), h("div", { class: "reveal-keys" }, ...controlItems(role, opts.touch, "span"))),
    );
    this.show(h("div", { class: `moment reveal ${role}`, "data-moment": "reveal" }, card), opts.newcomer ? MOMENT_MS.firstReveal : MOMENT_MS.reveal, "revealIn");
  }

  /** Seeking starts: the cat is told to go, the mice that the cat is looking. */
  seek(role: "seeker" | "hider" | "other"): void {
    this.clear();
    const text = role === "seeker" ? t("moment.seek") : t("moment.catAwake");
    this.show(h("div", { class: "moment banner", "data-moment": "banner" }, h("div", { class: "plate banner-text", text })), MOMENT_MS.banner, "bannerIn");
  }

  /** The finale begins; the line under the timer says what is different in it. */
  finale(seconds: number): void {
    // A catch of the same moment stays; what comes second stands below.
    const below = this.el.querySelector('[data-moment="catch"]') ? " below" : "";
    this.show(h("div", { class: `moment banner${below}`, "data-moment": "finale" }, h("div", { class: "plate banner-text", text: t("moment.finale", { s: seconds }) })), MOMENT_MS.finale, "plateIn");
  }

  /** A friend has opened the cage I was in. */
  free(): void {
    this.clear();
    this.show(h("div", { class: "moment banner", "data-moment": "free" }, h("div", { class: "plate banner-text", text: t("moment.free") })), MOMENT_MS.free, "plateIn");
  }

  /**
   * A catch: who went into the net and how many are left. The caught player reads "you", and the
   * name of the `other` one if two went in together. `caged`: I, or somebody else, went into the cage.
   */
  caught(names: string[], left: number, me = false, other: string | null = null, cheese = false, caged: "me" | "other" | null = null): void {
    const who = me ? (names.length === 2 && other ? t("catch.youAnd", { name: other }) : t("notice.caughtYou")) : names.length === 1 ? t("catch.one", { name: names[0]! }) : names.length === 2 ? t("catch.two", { a: names[0]!, b: names[1]! }) : t("catch.many", { n: names.length });
    const title = cheese ? `${who} ${t("catch.withCheese")}` : who;
    const line = h("div", { class: "plate catch-line" }, icon("net"), h("div", {}, h("div", { class: "catch-title", text: title }), h("div", { class: "caption", text: caged === "me" ? t("catch.cagedYou") : caged ? `${t("catch.caged")} · ${t("catch.left", { n: left })}` : t("catch.left", { n: left }) })));
    const below = this.el.querySelector('[data-moment="finale"]') ? " below" : "";
    this.show(h("div", { class: `moment-catch${below}`, "data-moment": "catch" }, line), MOMENT_MS.catchLine, "plateIn");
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
