// Phase moments (redesign-game-ui D4.8-D4.16, D7, interface v3): role reveal, «Кот ищет» / «Ищи»,
// the catch line under the timer with the aim mark, caught → ghost, and the round-end line over a
// darkened scene. Plain plates, opacity and short moves only. Overlays never take input from a
// player who controls a body; a tap or key skips them; results always win over anything running.
import { t, type MessageKey } from "../../i18n";
import { h } from "../dom";
import { icon, type IconName } from "../icons";
import { finishAll, play, reducedMotion, SlotPool } from "../motion";
import type { FrameTag } from "../debug";

export type MomentRole = "seeker" | "hider";

/** Timings (ms) of the moments; tests assert them against the limits. */
export const MOMENT_MS = {
  reveal: 1600,
  banner: 1200,
  catchLine: 2000,
  caughtFreeze: 300,
  ghostHandover: 1600,
  ghostPanel: 2000,
  roundEnd: 1600,
} as const;

export interface CaughtTimeline {
  /** When ghost controls become live, ms after the catch (at most 1.6 s). */
  ghostAt: number;
  replay: boolean;
}

/** The caught player's timeline (D4.15): a freeze, an optional replay, then the ghost view by 1.6 s. */
export function caughtTimeline(reduced: boolean, hasReplay: boolean): CaughtTimeline {
  if (reduced || !hasReplay) return { ghostAt: MOMENT_MS.caughtFreeze, replay: false };
  return { ghostAt: MOMENT_MS.ghostHandover, replay: true };
}

/** Round-end replay length in ms of buffer (D4.16): min(680, (1600 - freezeLeft - dim) / 2). The
 * scene darkens in `wipeMs` (the name stays from the plan's timing table). */
export function finalReplayMs(freezeLeftMs: number): { wipeMs: number; replayMs: number } {
  const wipeMs = freezeLeftMs > 0 ? 120 : 240;
  return { wipeMs, replayMs: Math.min(680, Math.floor((MOMENT_MS.roundEnd - freezeLeftMs - wipeMs) / 2)) };
}

export class Moments {
  readonly el: HTMLElement;
  private timers: number[] = [];
  private current: { tag: FrameTag; node: HTMLElement; done: () => void } | null = null;
  private line: { node: HTMLElement; names: string[]; until: number } | null = null;
  readonly slots = new SlotPool();
  private keyHandler = () => this.skip();

  constructor(private readonly clock: { now(): number; setTimeout(f: () => void, ms: number): number; clearTimeout(id: number): void } = { now: () => performance.now(), setTimeout: (f, ms) => window.setTimeout(f, ms), clearTimeout: (id) => window.clearTimeout(id) }) {
    this.el = h("div", { class: "moments" });
    this.el.addEventListener("pointerdown", this.keyHandler);
  }

  /** The tag of the moment showing now, for the frame probe. */
  get tag(): FrameTag {
    return this.current?.tag ?? (this.line ? "catch" : "none");
  }

  get showing(): string | null {
    return this.current?.node.dataset.moment ?? null;
  }

  private after(ms: number, f: () => void): void {
    this.timers.push(this.clock.setTimeout(f, ms));
  }

  private dropLine(): void {
    if (!this.line) return;
    this.line.node.remove();
    this.line = null;
    this.slots.give("moment", this.slots.inUse("moment"));
  }

  /** Ends the running moment in its final state (results arriving, a tap, a new moment). */
  finish(): void {
    for (const id of this.timers.splice(0)) this.clock.clearTimeout(id);
    finishAll();
    const c = this.current;
    this.current = null;
    if (c) {
      c.node.remove();
      c.done();
    }
    this.dropLine();
    document.removeEventListener("keydown", this.keyHandler, true);
  }

  /** A tap or key skips the moment (the key still reaches the game). */
  skip(): void {
    if (this.current) this.finish();
  }

  private show(tag: FrameTag, name: string, node: HTMLElement, ms: number, done: () => void = () => {}, skippable = true): void {
    this.finish();
    node.dataset.moment = name;
    this.el.append(node);
    this.current = { tag, node, done };
    if (skippable) document.addEventListener("keydown", this.keyHandler, { capture: true, once: true });
    this.after(ms, () => this.finish());
  }

  /** Role reveal at the start of a round (D4.8): at most 1.6 s, never blocks movement. */
  /** `map`: the round's map, named when the room offers a choice (add-map-choice D5). */
  reveal(role: MomentRole, touch: boolean, map?: string): void {
    const cat = role === "seeker";
    const controls: [string, IconName, MessageKey][] = cat
      ? [[t("key.lmb"), "net", "touch.net"], ["Q", "trap", "reveal.items"], ["Space", "jump", "touch.jump"]]
      : [["Q", "mask", "touch.transform"], ["E", "take", "touch.cheese"], ["Space", "jump", "touch.jump"]];
    const node = h(
      "div",
      { class: "moment reveal", role: "status" },
      h(
        "div",
        { class: "plate reveal-card" },
        icon(cat ? "cat" : "mouse", `i big${cat ? " cat" : ""}`),
        h(
          "div",
          { class: "reveal-text" },
          h("h2", { class: "reveal-title", text: t(cat ? "reveal.cat" : "reveal.mouse") }),
          h("p", { text: t(cat ? "reveal.catGoal" : "reveal.mouseGoal") }),
          map ? h("p", { class: "reveal-map caption", text: t("reveal.map", { map }) }) : null,
          h("div", { class: "reveal-keys" }, ...controls.map(([k, ic, label]) => h("span", {}, touch ? icon(ic) : h("kbd", { class: "key", text: k }), h("span", { text: t(label) })))),
        ),
      ),
    );
    this.show("none", "reveal", node, MOMENT_MS.reveal);
    void play(node.firstElementChild!, "revealIn");
  }

  /** A short line under the timer: «Кот ищет» for mice, «Ищи» for the cat (D4.9, D4.10). The
   * tone and wipe arguments of the earlier plan are accepted and ignored: one look for every banner. */
  banner(key: MessageKey, _tone?: string, _wipe = false): void {
    const node = h("div", { class: "moment banner" }, h("div", { class: "plate banner-text", text: t(key) }));
    this.show("none", "banner", node, MOMENT_MS.banner);
    void play(node.lastElementChild!, "bannerIn");
  }

  /**
   * The catch line for everyone still playing (D4.14): names from one `caught` message, how many
   * mice are left, no points; the aim mark flashes for the cat. A second catch while it shows
   * updates it with the merged names.
   */
  catchLine(names: string[], withCheese: boolean, left?: number, hitMark = false): void {
    const now = this.clock.now();
    const merged = this.line && this.line.until > now ? [...this.line.names, ...names] : names;
    if (!this.line) {
      const node = h("div", { class: "moment-catch" }, h("div", { class: "plate catch-line" }));
      this.el.append(node);
      this.line = { node, names: merged, until: 0 };
    }
    this.line.names = merged;
    this.line.until = now + MOMENT_MS.catchLine;
    const plate = this.line.node.firstElementChild as HTMLElement;
    const title = merged.length === 1 ? t("catch.one", { name: merged[0]! }) : merged.length === 2 ? t("catch.two", { a: merged[0]! , b: merged[1]! }) : t("catch.many", { n: merged.length });
    const sub = [left !== undefined ? t("catch.left", { n: left }) : "", withCheese ? t("catch.withCheese") : ""].filter(Boolean).join(" · ");
    plate.replaceChildren(icon("net"), h("div", {}, h("div", { class: "catch-title", text: title }), sub ? h("div", { class: "caption", text: sub }) : null));
    void play(plate, "plateIn");
    if (hitMark && this.slots.take("moment", 1)) {
      const mark = h("div", { class: "hit-mark" });
      this.line.node.append(mark);
      void play(mark, "hitMark").then(() => mark.remove());
    }
    const node = this.line.node;
    this.after(MOMENT_MS.catchLine, () => {
      if (this.line?.node === node && this.clock.now() >= this.line.until - 1) this.dropLine();
    });
  }

  /**
   * The caught player (D4.15): the scene goes grey under «Ты в сачке», then the ghost card. Ghost
   * controls are live at `ghostAt`; `onGhost` fires then (or at once on a tap). Results cancel the
   * ghost entry.
   */
  caught(onGhost: () => void, hasReplay = false): CaughtTimeline {
    const tl = caughtTimeline(reducedMotion(), hasReplay);
    const node = h("div", { class: "moment caught" }, h("div", { class: "caught-card" }, icon("net", "i big danger"), h("h2", { text: t("notice.caughtYou") })));
    if (tl.replay) node.append(h("span", { class: "chip replay-chip" }, icon("replay"), h("span", { text: t("catch.replay") })));
    let fired = false;
    const toGhost = () => {
      if (fired) return;
      fired = true;
      onGhost();
      this.ghostPanel();
    };
    this.show("caught", "caught", node, tl.ghostAt, toGhost);
    void play(node.firstElementChild!, "cardIn");
    return tl;
  }

  private ghostPanel(): void {
    const node = h("div", { class: "moment ghost-intro" }, h("div", { class: "plate ghost-card" }, icon("ghost", "i big"), h("div", {}, h("h2", { text: t("ghost.title") }), h("p", { text: t("ghost.body") }))));
    // Deferred so that `finish()` from the caught moment does not remove it.
    this.after(0, () => {
      this.show("none", "ghost", node, MOMENT_MS.ghostPanel);
      void play(node.firstElementChild!, "cardIn");
    });
  }

  /**
   * Round end (D4.16): results win over anything running. Ends the running moment (a caught
   * player goes straight here, never to the ghost view), darkens the scene under the outcome line
   * and calls `onResults` within 1.6 s, or at once on a tap.
   */
  roundEnd(outcomeKey: MessageKey, onResults: () => void): void {
    const freezeLeft = this.current?.tag === "caught" ? Math.min(MOMENT_MS.caughtFreeze, 300) : 0;
    // Cancel the ghost entry: drop the caught moment's done() so the ghost panel never opens.
    if (this.current?.tag === "caught") this.current.done = () => {};
    for (const id of this.timers.splice(0)) this.clock.clearTimeout(id);
    this.finish();
    const { wipeMs } = finalReplayMs(freezeLeft);
    const node = h("div", { class: "moment round-end" }, h("div", { class: "shade" }), h("h2", { class: "round-end-text", text: t(outcomeKey) }));
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      onResults();
    };
    this.show("roundEnd", "roundEnd", node, MOMENT_MS.roundEnd, go);
    void play(node.firstElementChild!, wipeMs === 120 ? "dimShort" : "dim");
    void play(node.lastElementChild!, "cardIn");
  }

  destroy(): void {
    this.finish();
    this.el.remove();
  }
}
