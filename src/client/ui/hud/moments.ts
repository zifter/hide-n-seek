// Phase moments (redesign-game-ui D4.8-D4.16, D7): role reveal, «КОТ ПРОСНУЛСЯ!» / «ИЩИ!», the catch
// starburst, caught → ghost, and the round-end banner. Overlays that never take input from a player
// who controls a body; a tap or key skips them; results always win over anything running.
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
  starburst: 900,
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

/** Round-end replay length in ms of buffer (D4.16): min(680, (1600 - freezeLeft - wipe) / 2). */
export function finalReplayMs(freezeLeftMs: number): { wipeMs: number; replayMs: number } {
  const wipeMs = freezeLeftMs > 0 ? 120 : 240;
  return { wipeMs, replayMs: Math.min(680, Math.floor((MOMENT_MS.roundEnd - freezeLeftMs - wipeMs) / 2)) };
}

export class Moments {
  readonly el: HTMLElement;
  private timers: number[] = [];
  private current: { tag: FrameTag; node: HTMLElement; done: () => void } | null = null;
  private burst: { node: HTMLElement; names: string[]; until: number } | null = null;
  readonly slots = new SlotPool();
  private keyHandler = () => this.skip();

  constructor(private readonly clock: { now(): number; setTimeout(f: () => void, ms: number): number; clearTimeout(id: number): void } = { now: () => performance.now(), setTimeout: (f, ms) => window.setTimeout(f, ms), clearTimeout: (id) => window.clearTimeout(id) }) {
    this.el = h("div", { class: "moments" });
    this.el.addEventListener("pointerdown", this.keyHandler);
  }

  /** The tag of the moment showing now, for the frame probe. */
  get tag(): FrameTag {
    return this.current?.tag ?? (this.burst ? "catch" : "none");
  }

  get showing(): string | null {
    return this.current?.node.dataset.moment ?? null;
  }

  private after(ms: number, f: () => void): void {
    this.timers.push(this.clock.setTimeout(f, ms));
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
    if (this.burst) {
      this.burst.node.remove();
      this.burst = null;
      this.slots.give("moment", this.slots.inUse("moment"));
    }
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
  reveal(role: MomentRole, touch: boolean): void {
    const cat = role === "seeker";
    const controls: [string, IconName, MessageKey][] = cat
      ? [[t("key.lmb"), "net", "touch.net"], ["Q", "trap", "reveal.items"], ["Space", "jump", "touch.jump"]]
      : [["Q", "mask", "touch.transform"], ["E", "cheese", "touch.cheese"], ["Space", "jump", "touch.jump"]];
    const node = h(
      "div",
      { class: "moment reveal", role: "status" },
      h(
        "div",
        { class: "panel reveal-card" },
        h("span", { class: `emblem ${cat ? "lemon" : "cyan"}` }, icon(cat ? "paw" : "mouse")),
        h(
          "div",
          { class: "reveal-text" },
          h("div", { class: `reveal-title ${cat ? "cat" : "mouse"}`, text: t(cat ? "reveal.cat" : "reveal.mouse") }),
          h("p", { text: t(cat ? "reveal.catGoal" : "reveal.mouseGoal") }),
          h("div", { class: "reveal-keys" }, ...controls.map(([k, ic, label]) => h("span", { class: "badge" }, touch ? icon(ic) : h("b", { text: k }), t(label)))),
        ),
      ),
    );
    this.show("none", "reveal", node, MOMENT_MS.reveal);
    void play(node.firstElementChild!, "revealIn");
  }

  /** A short banner: «КОТ ПРОСНУЛСЯ!» for mice, «ИЩИ!» with a wipe for the cat (D4.9, D4.10). */
  banner(key: MessageKey, tone: "lemon" | "magenta" | "cyan", wipe = false): void {
    const node = h("div", { class: "moment banner" }, h("div", { class: `banner-text tone-${tone}`, text: t(key) }));
    if (wipe) node.prepend(h("div", { class: "wipe" }));
    this.show("none", "banner", node, MOMENT_MS.banner);
    if (wipe) void play(node.firstElementChild!, "wipe");
    void play(node.lastElementChild!, "bannerIn");
  }

  /**
   * The catch starburst for everyone still playing (D4.14): names from one `caught` message, no
   * points, 10 confetti. A second catch while it shows restarts it with the merged names and no
   * new confetti.
   */
  starburst(names: string[], withCheese: boolean): void {
    const now = this.clock.now();
    const merged = this.burst && this.burst.until > now ? [...this.burst.names, ...names] : names;
    const fresh = !this.burst;
    if (!this.burst) {
      const node = h("div", { class: "moment-burst" }, h("div", { class: "burst" }));
      this.el.append(node);
      this.burst = { node, names: merged, until: 0 };
    }
    this.burst.names = merged;
    this.burst.until = now + MOMENT_MS.starburst;
    const b = this.burst.node.firstElementChild as HTMLElement;
    const line = merged.length === 1 ? t("catch.one", { name: merged[0]! }) : merged.length === 2 ? t("catch.two", { a: merged[0]!, b: merged[1]! }) : t("catch.many", { n: merged.length });
    const parts: Node[] = [h("div", { class: "big", text: t("catch.title") }), h("div", { text: line })];
    if (withCheese) parts.push(h("div", { class: "small", text: t("catch.withCheese") }));
    b.replaceChildren(...parts);
    void play(b, "starburstIn");
    if (fresh && !reducedMotion()) this.confetti(this.burst.node, 10);
    const node = this.burst.node;
    this.after(MOMENT_MS.starburst, () => {
      if (this.burst?.node === node && this.clock.now() >= this.burst.until - 1) {
        node.remove();
        this.burst = null;
        this.slots.give("moment", this.slots.inUse("moment"));
      }
    });
  }

  private confetti(host: HTMLElement, n: number): void {
    const granted = this.slots.take("moment", n);
    const colors = ["var(--magenta)", "var(--cyan)", "var(--lemon)", "var(--orange)", "var(--white)"];
    for (let i = 0; i < granted; i++) {
      const p = h("i", { class: "confetti-piece", style: `left:${45 + ((i * 37) % 20) - 10}%;top:30%;background:${colors[i % colors.length]}` });
      host.append(p);
      const dx = ((i * 53) % 160) - 80;
      void play(p, "confetti", { keyframes: [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: `translate(${dx}px,${120 + ((i * 29) % 80)}px) rotate(${360 + i * 40}deg)` }] }).then(() => p.remove());
    }
  }

  /**
   * The caught player (D4.15): a freeze stamp, then the ghost panel. Ghost controls are live at
   * `ghostAt`; `onGhost` fires then (or at once on a tap). Results cancel the ghost entry.
   */
  caught(onGhost: () => void, hasReplay = false): CaughtTimeline {
    const tl = caughtTimeline(reducedMotion(), hasReplay);
    const node = h("div", { class: "moment caught" }, h("div", { class: "burst stamp" }, h("div", { class: "big", text: t("catch.title") })));
    if (tl.replay) node.append(h("span", { class: "bug lemon replay-bug" }, icon("replay"), h("span", { text: t("catch.replay") })));
    let fired = false;
    const toGhost = () => {
      if (fired) return;
      fired = true;
      onGhost();
      this.ghostPanel();
    };
    this.show("caught", "caught", node, tl.ghostAt, toGhost);
    void play(node.firstElementChild!, "starburstIn");
    return tl;
  }

  private ghostPanel(): void {
    const node = h("div", { class: "moment ghost-intro" }, h("div", { class: "panel ghost-card" }, h("span", { class: "emblem ghost" }, icon("sparkle")), h("div", {}, h("h2", { text: t("ghost.title") }), h("p", { text: t("ghost.body") }))));
    // Deferred so that `finish()` from the caught moment does not remove it.
    this.after(0, () => {
      this.show("none", "ghost", node, MOMENT_MS.ghostPanel);
      void play(node.firstElementChild!, "punch");
    });
  }

  /**
   * Round end (D4.16): results win over anything running. Ends the running moment (a caught
   * player goes straight here, never to the ghost view), shows the outcome banner and calls
   * `onResults` within 1.6 s, or at once on a tap.
   */
  roundEnd(outcomeKey: MessageKey, onResults: () => void): void {
    const freezeLeft = this.current?.tag === "caught" ? Math.min(MOMENT_MS.caughtFreeze, 300) : 0;
    // Cancel the ghost entry: drop the caught moment's done() so the ghost panel never opens.
    if (this.current?.tag === "caught") this.current.done = () => {};
    for (const id of this.timers.splice(0)) this.clock.clearTimeout(id);
    this.finish();
    const { wipeMs } = finalReplayMs(freezeLeft);
    const node = h("div", { class: "moment round-end" }, h("div", { class: "wipe" }), h("div", { class: "banner-text wordmark", text: t(outcomeKey) }));
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      onResults();
    };
    this.show("roundEnd", "roundEnd", node, MOMENT_MS.roundEnd, go);
    void play(node.firstElementChild!, wipeMs === 120 ? "wipeShort" : "wipe");
    void play(node.lastElementChild!, "punch");
  }

  destroy(): void {
    this.finish();
    this.el.remove();
  }
}
