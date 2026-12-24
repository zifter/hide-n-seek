// HUD components (redesign-game-ui D5, interface v3): built once, then patched from each HudView.
// Every DOM write goes through `text`/`show`/`attr`, which compare first and report the write, so a
// quiet round costs a few writes per second. Rings change one CSS custom property on one element.
// Layout: the round's goal top left (cheese and mice as pips, then the event feed), the timer and
// the phase top centre, coins top right, the action tiles bottom left; the centre stays clear but for the ring of the net gun.
import { t } from "../i18n";
import { h } from "../dom";
import { icon } from "../icons";
import type { HudAction, HudView } from "./view";

/** Splits a hint into a leading key cap ("Q Стать: тапок", "E Положить сыр") and the rest. */
export function splitKeyHint(hint: string): { key: string; text: string } {
  const m = /^(Q|E|R|Space|Esc|Shift|[ЛП]КМ|LMB|RMB)\s+(.+)$/u.exec(hint);
  return m ? { key: m[1]!, text: m[2]! } : { key: "", text: hint };
}

export class Hud {
  readonly el: HTMLElement;
  private phase: HTMLElement;
  private feed: HTMLElement;
  private timer: HTMLElement;
  private mice: HTMLElement;
  private miceDots: HTMLElement;
  private miceKey = "";
  private cheese: HTMLElement;
  private cheesePips: SVGSVGElement[] = [];
  private coins: HTMLElement;
  private hint: HTMLElement;
  private hintKey: HTMLElement;
  private hintText: HTMLElement;
  private prompt: HTMLElement;
  private promptKey: HTMLElement;
  private promptText: HTMLElement;
  private bar: HTMLElement;
  private aim: HTMLElement;
  private backstage: HTMLElement;
  private backstageSecs: HTMLElement;
  private spectator: HTMLElement;
  private rotate: HTMLElement;
  private center: HTMLElement;
  private fps: HTMLElement;
  private loading: HTMLElement;
  private stats: HTMLElement;
  private actionsKey = "";
  private actionEls = new Map<string, { root: HTMLElement; label: HTMLElement; badge: HTMLElement; icon: SVGSVGElement }>();
  private last = new Map<object, string>();
  private labels: [HTMLElement, Parameters<typeof t>[0]][] = [];

  constructor(private readonly onWrite: () => void = () => {}) {
    const label = (key: Parameters<typeof t>[0]) => {
      const el = h("span", { class: "lbl" });
      this.labels.push([el, key]);
      return el;
    };
    this.cheesePips = [0, 1, 2].map(() => icon("cheese", "i pip-cheese"));
    this.cheese = h("div", { class: "stat hud-cheese" }, label("hud.cheeseLabel"), h("span", { class: "pips" }, ...this.cheesePips));
    this.miceDots = h("span", { class: "pips" });
    this.mice = h("div", { class: "stat hud-mice" }, label("hud.miceLabel"), this.miceDots);
    this.feed = h("div", { class: "hud-feed", "aria-live": "polite" });
    this.timer = h("div", { class: "hud-timer num", role: "timer" });
    this.phase = h("div", { class: "hud-phase" });
    this.coins = h("span", { class: "hud-coins num" }, icon("coin"), h("span", {}));
    this.hintKey = h("kbd", { class: "key", hidden: true });
    this.hintText = h("span", {});
    this.hint = h("div", { class: "hud-hint" }, this.hintKey, this.hintText);
    this.promptKey = h("kbd", { class: "key", hidden: true });
    this.promptText = h("span", {});
    this.prompt = h("div", { class: "hud-hint hud-prompt", hidden: true }, this.promptKey, this.promptText);
    this.bar = h("div", { class: "hud-actions" });
    this.aim = h("i", { class: "hud-aim", hidden: true });
    this.backstageSecs = h("div", { class: "num backstage-secs" });
    this.backstage = h("div", { class: "hud-backstage", hidden: true }, h("span", { class: "backstage-title" }), this.backstageSecs, h("span", { class: "backstage-hint" }), h("div", { class: "backstage-tip" }, icon("mask"), h("span", {})));
    this.spectator = h("div", { class: "hud-spectator plate", hidden: true }, h("span", { text: "" }));
    this.rotate = h("div", { class: "hud-rotate", hidden: true });
    this.rotate.append(icon("rotate"), h("span", {}));
    this.center = h("div", { class: "hud-center plate", hidden: true });
    this.fps = h("div", { class: "hud-fps", hidden: true });
    this.loading = h("div", { class: "hud-loading", role: "status", hidden: true }, h("span", {}));
    this.stats = h("div", { class: "hud-stats", hidden: true });
    this.el = h(
      "div",
      { class: "hud", hidden: true },
      h("div", { class: "hud-tl" }, this.cheese, this.mice, this.feed),
      h("div", { class: "hud-tc" }, this.timer, this.phase, this.loading),
      h("div", { class: "hud-tr" }, this.coins),
      h("div", { class: "hud-hints" }, this.prompt, this.hint),
      this.bar,
      this.aim,
      this.backstage,
      this.spectator,
      this.center,
      this.rotate,
      this.fps,
      this.stats,
    );
  }

  private text(el: Element, v: string): void {
    if (this.last.get(el) === v) return;
    this.last.set(el, v);
    el.textContent = v;
    this.onWrite();
  }

  private show(el: HTMLElement, on: boolean): void {
    if (el.hidden === !on) return;
    el.hidden = !on;
    this.onWrite();
  }

  private attr(el: Element, name: string, v: string): void {
    if (el.getAttribute(name) === v) return;
    el.setAttribute(name, v);
    this.onWrite();
  }

  update(v: HudView): void {
    this.show(this.el, v.visible);
    if (!v.visible) return;
    this.attr(this.el, "data-role", v.role);
    for (const [el, key] of this.labels) this.text(el, t(key));
    this.text(this.feed, v.feed.join("\n"));
    this.show(this.feed, v.feed.length > 0);
    this.text(this.timer, v.timer.text);
    this.attr(this.timer, "data-tone", v.timer.tone);
    this.text(this.phase, v.phase);
    this.attr(this.phase, "data-guide", String(v.guide));
    this.show(this.cheese, v.cheese !== null);
    if (v.cheese !== null) {
      this.attr(this.cheese, "data-tone", v.cheeseWarn ? "warn" : "plain");
      this.attr(this.cheese, "aria-label", `${t("hud.cheeseLabel")}: ${v.cheese}/3`);
      this.cheesePips.forEach((pip, i) => {
        const on = i < v.cheese!;
        this.attr(pip.querySelector("use")!, "href", `#i-${on ? "cheese-fill" : "cheese"}`);
        this.attr(pip, "class", `i pip-cheese${on ? " on" : ""}`);
      });
    }
    this.show(this.mice, v.mice !== null);
    if (v.mice) {
      const { left, caged, cats = 0, total } = v.mice;
      const key = `${left}/${total}${caged ? ` ${caged}` : ""}${cats ? ` c${cats}` : ""}`;
      if (key !== this.miceKey) {
        this.miceKey = key;
        this.miceDots.replaceChildren(...Array.from({ length: total }, (_, i) => h("i", { class: `pip-mouse${i < left ? "" : i < left + caged ? " caged" : i < left + caged + cats ? " cat" : " out"}` })));
        this.mice.setAttribute("aria-label", `${t("hud.miceLabel")}: ${left}/${total}${caged ? `, ${t("hud.caged", { n: caged })}` : ""}${cats ? `, ${t("hud.cats", { n: cats })}` : ""}`);
        this.onWrite();
      }
    }
    this.show(this.coins, v.coins !== null);
    if (v.coins !== null) {
      this.text(this.coins.lastElementChild!, v.coins);
      this.attr(this.coins, "aria-label", `${t("shop.coins")}: ${v.coins}`);
    }
    const hint = splitKeyHint(v.hint);
    this.text(this.hintKey, hint.key);
    this.show(this.hintKey, hint.key !== "");
    this.text(this.hintText, hint.text);
    this.show(this.hint, v.hint !== "");
    this.show(this.prompt, v.prompt !== null);
    if (v.prompt) {
      const p = splitKeyHint(v.prompt.text);
      this.text(this.promptKey, p.key);
      this.show(this.promptKey, p.key !== "" && !v.prompt.touch);
      this.text(this.promptText, p.text);
      this.attr(this.prompt, "data-tone", v.prompt.tone);
    }
    this.updateActions(v.actions);
    this.show(this.aim, v.aim !== null);
    if (v.aim) this.attr(this.aim, "data-aim", v.aim);
    this.show(this.backstage, v.backstage !== null);
    if (v.backstage) {
      this.text(this.backstage.firstElementChild!, t("hud.seekerBlind"));
      this.text(this.backstageSecs, String(v.backstage.seconds));
      this.text(this.backstage.querySelector(".backstage-hint")!, t("hud.seekerBlindHint"));
      this.text(this.backstage.lastElementChild!.lastElementChild!, t("hud.seekerMaskTip"));
    }
    this.show(this.spectator, v.spectatorCard);
    if (v.spectatorCard) this.text(this.spectator.firstElementChild!, t("hud.spectator"));
    this.show(this.rotate, v.rotate);
    if (v.rotate) this.text(this.rotate.lastElementChild!, t("hint.rotate"));
    this.show(this.center, v.center !== "");
    this.text(this.center, v.center);
    this.show(this.loading, v.loading !== "");
    this.text(this.loading.firstElementChild!, v.loading);
    this.show(this.fps, v.fps !== "");
    this.text(this.fps, v.fps);
    this.show(this.stats, v.stats !== "");
    this.text(this.stats, v.stats);
  }

  private updateActions(actions: HudAction[]): void {
    const key = actions.map((a) => a.id).join(",");
    if (key !== this.actionsKey) {
      this.actionsKey = key;
      this.bar.replaceChildren();
      this.actionEls.clear();
      for (const a of actions) {
        const label = h("span", { class: "act-label" });
        const badge = h("span", { class: "act-badge num", hidden: true });
        const ic = icon(a.icon);
        const root = h("div", { class: `act tone-${a.tone}`, "data-act": a.id }, h("div", { class: "act-tile" }, h("kbd", { class: "act-key", text: a.key }), h("i", { class: "act-cool" }), ic, badge), label);
        this.bar.append(root);
        this.actionEls.set(a.id, { root, label, badge, icon: ic });
      }
      this.onWrite();
    }
    for (const a of actions) {
      const e = this.actionEls.get(a.id)!;
      this.text(e.label, a.label);
      this.attr(e.icon.querySelector("use")!, "href", `#i-${a.icon}`);
      this.show(e.badge, a.badge !== undefined);
      if (a.badge !== undefined) this.text(e.badge, a.badge);
      const ring = String(Math.round(a.ring * 100));
      if (e.root.dataset.ring !== ring) {
        e.root.dataset.ring = ring;
        e.root.style.setProperty("--ring", `${ring}%`);
        this.onWrite();
      }
      const state = a.disabled ? "off" : a.active ? "on" : "ready";
      this.attr(e.root, "data-state", state);
    }
  }
}
