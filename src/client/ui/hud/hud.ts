// HUD components (redesign-game-ui D5): built once, then patched from each HudView. Every DOM write
// goes through `set*`, which compares first and reports the write, so a quiet round costs a few
// writes per second. Rings change one CSS custom property on one element.
import { t } from "../../i18n";
import { h } from "../dom";
import { icon } from "../icons";
import type { HudAction, HudView } from "./view";

export class Hud {
  readonly el: HTMLElement;
  private live: HTMLElement;
  private role: HTMLElement;
  private feed: HTMLElement;
  private timer: HTMLElement;
  private mice: HTMLElement;
  private cheese: HTMLElement;
  private coins: HTMLElement;
  private hint: HTMLElement;
  private bar: HTMLElement;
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

  constructor(private readonly onWrite: () => void = () => {}) {
    const bugEl = (cls: string) => h("span", { class: `bug ${cls}` }, h("span", {}));
    this.live = bugEl("live hud-live");
    this.role = bugEl("hud-role");
    this.feed = h("div", { class: "hud-feed", "aria-live": "polite" });
    this.timer = h("div", { class: "hud-timer led", role: "timer" });
    this.mice = h("span", { class: "bug hud-count" }, icon("mouse"), h("span", {}));
    this.cheese = h("span", { class: "bug lemon hud-count" }, icon("cheese"), h("span", {}));
    this.coins = h("span", { class: "bug hud-count" }, icon("star"), h("span", {}));
    this.hint = h("div", { class: "hud-hint" });
    this.bar = h("div", { class: "hud-actions" });
    this.backstageSecs = h("div", { class: "led backstage-secs" });
    this.backstage = h("div", { class: "hud-backstage", hidden: true }, h("span", { class: "bug lemon" }, h("span", { text: "" })), this.backstageSecs, h("span", { class: "bug" }, h("span", { text: "" })));
    this.spectator = h("div", { class: "hud-spectator panel", hidden: true }, h("span", { text: "" }));
    this.rotate = h("div", { class: "hud-rotate", hidden: true });
    this.rotate.append(icon("rotate"), h("span", {}));
    this.center = h("div", { class: "hud-center", hidden: true });
    this.fps = h("div", { class: "hud-fps", hidden: true });
    this.loading = h("div", { class: "bug lemon hud-loading", role: "status", hidden: true }, h("span", {}));
    this.stats = h("div", { class: "hud-stats", hidden: true });
    this.el = h(
      "div",
      { class: "hud", hidden: true },
      h("div", { class: "hud-tl" }, this.live, this.role, this.feed),
      this.timer,
      this.loading,
      h("div", { class: "hud-tr" }, this.mice, this.cheese, this.coins),
      this.hint,
      this.bar,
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
    this.text(this.live.firstElementChild!, v.live ? `● ${t("hud.live")}` : t("hud.soon"));
    this.text(this.role.firstElementChild!, v.roleLabel);
    this.attr(this.role, "data-role", v.role);
    this.text(this.feed, v.feed.join("\n"));
    this.show(this.feed, v.feed.length > 0);
    this.text(this.timer, v.timer.text);
    this.attr(this.timer, "data-tone", v.timer.tone);
    for (const [el, val] of [[this.mice, v.mice], [this.cheese, v.cheese], [this.coins, v.coins]] as const) {
      this.show(el, val !== null);
      if (val !== null) this.text(el.lastElementChild!, val);
    }
    this.text(this.hint, v.hint);
    this.show(this.hint, v.hint !== "");
    this.updateActions(v.actions);
    this.show(this.backstage, v.backstage !== null);
    if (v.backstage) {
      this.text(this.backstage.firstElementChild!.firstElementChild!, t("hud.seekerBlind"));
      this.text(this.backstageSecs, String(v.backstage.seconds));
      this.text(this.backstage.lastElementChild!.firstElementChild!, t("hud.seekerBlindHint"));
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
        const badge = h("span", { class: "act-badge", hidden: true });
        const ic = icon(a.icon);
        const root = h("div", { class: `act tone-${a.tone}`, "data-act": a.id }, h("span", { class: "act-key", text: a.key }), ic, label, badge);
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
