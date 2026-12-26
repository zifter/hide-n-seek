// Touch controls (rebuild-on-babylon D4, spec game-ui touch controls per role): an HTML layer in the
// UI v3 style with Pointer Events and touch-action: none. A floating joystick where the left thumb
// lands, drag to look with the right thumb, and the role's buttons under the right thumb: the net
// the echo and jump for the cat, the disguise, the cheese and jump for a mouse, up, down and the prank for a ghost, and pause for everyone. Every
// interruption (pointercancel, blur, a hidden page) lets go of everything.
import { CAGE, CHEESE, DISGUISE } from "../../shared/constants";
import { echoOn } from "../../shared/echo-switch";
import { pranksOn } from "../../shared/pranks-switch";
import type { Role } from "../../shared/protocol";
import { h } from "../ui/dom";
import { onLangChange, t, type MessageKey } from "../ui/i18n";
import { icon, type IconName } from "../ui/icons";
import { emptyInput, TURN_HOLD_MS, type InputSource, type InputState } from "./input";

type Act = "pause" | "jump" | "net" | "transform" | "turnLeft" | "turnRight" | "cheese" | "lamp" | "item" | "echo" | "up" | "down" | "prank" | "toGhost";
/** Shown only while I am an object. */
const TURNS: ReadonlySet<Act> = new Set(["turnLeft", "turnRight"]);

const BUTTONS: { act: Act; icon: IconName; label: MessageKey; roles: Role[] }[] = [
  { act: "pause", icon: "pause", label: "touch.pause", roles: ["seeker", "hider", "caged", "ghost", "spectator", "none"] },
  { act: "net", icon: "net", label: "touch.net", roles: ["seeker"] },
  { act: "transform", icon: "mask", label: "touch.transform", roles: ["hider"] },
  { act: "turnLeft", icon: "turnLeft", label: "touch.turnLeft", roles: ["hider"] },
  { act: "turnRight", icon: "turnRight", label: "touch.turnRight", roles: ["hider"] },
  { act: "cheese", icon: "cheese", label: "touch.cheese", roles: ["hider"] },
  { act: "lamp", icon: "lamp", label: "touch.lightOn", roles: ["seeker"] },
  { act: "item", icon: "trap", label: "item.mousetrap", roles: ["seeker"] },
  { act: "echo", icon: "echo", label: "touch.echo", roles: ["seeker"] },
  { act: "jump", icon: "jump", label: "touch.jump", roles: ["seeker", "hider"] },
  { act: "up", icon: "up", label: "touch.up", roles: ["ghost"] },
  { act: "down", icon: "down", label: "touch.down", roles: ["ghost"] },
  { act: "toGhost", icon: "ghost", label: "touch.toGhost", roles: ["caged"] },
  { act: "prank", icon: "prank", label: "touch.prank", roles: ["ghost"] },
];

/** Buttons that act while they are held, and how long a click-only (assistive) activation holds them, ms. */
const HOLD_MS: Partial<Record<Act, number>> = { up: 300, down: 300, turnLeft: 300, turnRight: 300, cheese: CHEESE.holdMs + 300, toGhost: CAGE.ghostHoldMs + 300 };

/** What the cheese button does instead of the cheese, where I stand: a light cord, the fuse box or the cage. */
export type AtHand = "off" | "on" | "fuse" | "cage" | null;

/** A finger that slides this far on the item button chooses the next item and uses none, px. */
export const SWIPE_PX = 22;

/** Joystick travel radius, px. */
export const JOY_RADIUS = 52;
/** Look speed at sensitivity 1, radians per px of finger travel. */
export const LOOK_RAD_PER_PX = 0.006;

/** What the item button uses, how many are left, and the icon of the one a swipe has next. */
export interface ItemButton {
  icon: IconName;
  label: MessageKey;
  left: number;
  other: IconName | null;
}

interface Finger {
  /** `wait`: put down before the controls work. */
  kind: "joy" | "look" | "button" | "wait";
  act?: Act;
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** On the item button: it has chosen another item, so lifting it uses nothing. */
  swiped?: boolean;
}

/** The joystick vector (x right, z forward) for a finger offset, clamped to the unit circle. */
export function joyVector(dx: number, dy: number, radius = JOY_RADIUS): { x: number; z: number } {
  const len = Math.hypot(dx, dy);
  const k = len > radius ? radius / len : 1;
  // A small dead zone so a resting thumb does not creep.
  if (len < radius * 0.12) return { x: 0, z: 0 };
  return { x: (dx * k) / radius, z: (-dy * k) / radius };
}

export class TouchInput implements InputSource {
  readonly el: HTMLElement;
  private fingers = new Map<number, Finger>();
  private base: HTMLElement;
  private knob: HTMLElement;
  private buttons = new Map<Act, HTMLButtonElement>();
  private role: Role = "none";
  private yaw = 0;
  private pitch = 0;
  private jump = false;
  private action = false;
  private mask = false;
  private take = false;
  private use = false;
  private item = false;
  private echo = false;
  private cycle = 0;
  /** What the item button uses, and how many are left; null without items. */
  private inHand: ItemButton | null = null;
  /** What presses of the turn buttons asked for, rad, and when the last one began, ms. */
  private turnBy = 0;
  private turnAt = 0;
  private disguised = false;
  private maskSeconds = 0;
  private prankSeconds = 0;
  private echoSeconds = 0;
  private carrying = false;
  /** At a light cord that would work now: the cat gets a button for it, the mouse has the cheese button. */
  private lamp: AtHand = null;
  /** I have waited long enough in the cage to become a ghost. */
  private mayGhost = false;
  private off: (() => void)[] = [];
  /** Up, down and cheese held from the keyboard on a focused button, by key. */
  private held = new Map<string, Act>();
  /** A click-only activation of a held button: held for a short time. */
  private clickHold: { act: Act; until: number } | null = null;
  /** Gameplay controls take input (not during the cat's blackout or with the phone upright). */
  private playable = false;
  private triedFullscreen = false;
  /** Infection: a cat that was a mouse has no echo. */
  noEcho = false;
  sensitivity = 1;
  invertY = false;
  /** The pause button. */
  onPause: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.knob = h("div", { class: "joy-knob" });
    this.base = h("div", { class: "joy-base" }, this.knob);
    this.el = h("div", { class: "touch", hidden: true, "data-role": "none" }, this.base);
    for (const b of BUTTONS) {
      const btn = h("button", { type: "button", class: `tbtn tbtn-${b.act}`, "data-act": b.act, "aria-label": t(b.label) }) as HTMLButtonElement;
      btn.append(icon(b.icon), h("span", { class: "tlabel", text: t(b.label) }));
      // Another item: its icon, and an arrow to each side that says "slide".
      if (b.act === "item") btn.append(icon(b.icon, "i titem-other"), icon("up", "i titem-way left"), icon("up", "i titem-way right"));
      this.buttons.set(b.act, btn);
      this.el.append(btn);
    }
    root.append(this.el);
    const on = <K extends keyof HTMLElementEventMap>(target: EventTarget, type: K, f: (e: HTMLElementEventMap[K]) => void) => {
      target.addEventListener(type, f as EventListener, { passive: false });
      this.off.push(() => target.removeEventListener(type, f as EventListener));
    };
    on(this.el, "pointerdown", (e) => this.down(e));
    on(this.el, "pointermove", (e) => this.move(e));
    on(this.el, "pointerup", (e) => {
      // Fullscreen needs a user activation; a trusted pointerup of a touch is one.
      if (e.pointerType === "touch" && e.isTrusted) this.goFullscreen();
      this.up(e);
    });
    // A cancelled touch (a system gesture, a call) lets go of everything, not just that finger.
    on(this.el, "pointercancel", () => this.reset());
    // Keyboard and assistive activation of the buttons (a click without a pointer, detail 0).
    on(this.el, "click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".tbtn");
      if (!b || e.detail !== 0) return;
      const act = b.dataset.act as Act;
      // A click-only activation (assistive tech) is a bounded hold.
      const hold = HOLD_MS[act];
      if (hold) this.clickHold = { act, until: performance.now() + (act === "cheese" && this.lamp === "cage" ? CAGE.openMs + 500 : hold) };
      this.tap(act);
    });
    on(this.el, "keydown", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".tbtn");
      if (!b || (e.key !== "Enter" && e.key !== " ")) return;
      const act = b.dataset.act as Act;
      if (HOLD_MS[act]) {
        e.preventDefault();
        if (!e.repeat) this.tap(act);
        this.held.set(e.key, act);
      }
    });
    // A hold ends with its own key, wherever the focus went, and when focus leaves the layer.
    on(window, "keyup", (e) => this.held.delete(e.key));
    on(this.el, "focusout", () => this.held.clear());
    this.off.push(onLangChange(() => this.relabel()));
    on(this.el, "contextmenu", (e) => e.preventDefault());
    on(window, "blur", () => this.reset());
    const onHidden = () => document.visibilityState === "hidden" && this.reset();
    document.addEventListener("visibilitychange", onHidden);
    this.off.push(() => document.removeEventListener("visibilitychange", onHidden));
  }

  /**
   * Shows the layer (`visible`: a round is on, not paused) with pause always, and the role's
   * gameplay controls only while `playable`. Becoming unplayable lets go of everything.
   */
  setRole(role: Role, visible: boolean, playable = visible): void {
    const ready = playable && !this.playable;
    if (this.playable && !playable) this.reset();
    if (role !== this.role) this.reset();
    this.role = role;
    this.playable = playable;
    this.el.dataset.role = role;
    this.el.hidden = !visible;
    for (const b of BUTTONS) this.buttons.get(b.act)!.hidden = b.act === "pause" ? false : !playable || !b.roles.includes(role) || (TURNS.has(b.act) && !this.disguised) || (b.act === "lamp" && !this.lamp) || (b.act === "item" && !this.inHand) || (b.act === "toGhost" && !this.mayGhost) || (b.act === "prank" && !pranksOn()) || (b.act === "echo" && (this.noEcho || !echoOn()));
    this.base.hidden = !playable || !(role === "seeker" || role === "hider" || role === "ghost");
    if (!visible) this.reset();
    // Thumbs that were put down before the controls came work from now on (the cat before "Go").
    if (ready) for (const [id, f] of this.fingers) if (f.kind === "wait") this.assign(id, f);
  }

  private relabel(): void {
    for (const b of BUTTONS) {
      const btn = this.buttons.get(b.act)!;
      const label = t(b.act === "transform" && this.disguised ? "touch.back" : b.act === "cheese" && this.carrying ? "touch.drop" : b.act === "cheese" && this.lamp ? (this.lamp === "cage" ? "touch.cage" : this.lamp === "fuse" ? "touch.fuse" : "touch.lightOff") : b.label);
      if (b.act === "item") {
        const name = this.inHand ? t(this.inHand.label) : label;
        const has = this.inHand ? t("item.hud", { item: name, n: this.inHand.left }) : name;
        btn.setAttribute("aria-label", this.inHand?.other ? `${has}. ${t("touch.swipeItem")}` : has);
        btn.querySelector(".tlabel")!.textContent = name;
        btn.dataset.left = this.inHand && this.inHand.left > 1 ? `×${this.inHand.left}` : "";
        continue;
      }
      btn.setAttribute("aria-label", label);
      btn.querySelector(".tlabel")!.textContent = b.act === "transform" && this.maskSeconds > 0 ? `${label} ${this.maskSeconds}` : b.act === "prank" && this.prankSeconds > 0 ? `${label} ${this.prankSeconds}` : b.act === "echo" && this.echoSeconds > 0 ? `${label} ${this.echoSeconds}` : label;
    }
  }

  private tap(act: Act): void {
    if (act === "pause") return this.onPause?.();
    if (!this.playable) return;
    if (act === "jump") this.jump = true;
    if (act === "net" || act === "prank") this.action = true;
    if (act === "transform") this.mask = true;
    if (act === "cheese") this.take = this.use = true;
    if (act === "lamp") this.use = true;
    if (act === "item") this.item = true;
    if (act === "echo") this.echo = true;
    if (TURNS.has(act)) {
      this.turnBy += act === "turnRight" ? DISGUISE.turnNotch : -DISGUISE.turnNotch;
      this.turnAt = performance.now();
    }
  }

  /** On a phone, the first touch of a round asks for fullscreen and landscape (spec player-controls). */
  goFullscreen(): void {
    if (this.triedFullscreen) return;
    const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
    const lock = () => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> } | undefined)?.lock?.("landscape");
    const full = document.fullscreenElement ? Promise.resolve() : typeof el.requestFullscreen === "function" ? el.requestFullscreen() : Promise.reject(new Error("no fullscreen"));
    full
      .then(lock)
      .then(() => (this.triedFullscreen = true))
      .catch(() => {
        // Refused or unsupported: the rotate hint stays, and the next tap of the round tries again.
      });
  }

  /** Cooldown shown on the net button: 0 ready … 1 just swung. */
  setNetCooldown(f: number): void {
    this.cool("net", f);
  }

  /** The same for the item in hand: the net gun loads between two shots. */
  setItemCooldown(f: number): void {
    this.cool("item", f);
  }

  private cool(act: Act, f: number): void {
    const b = this.buttons.get(act)!;
    b.style.setProperty("--progress", String(1 - Math.max(0, Math.min(1, f))));
    b.classList.toggle("disabled", f > 0);
  }

  /**
   * The disguise button: how much of the recharge is done (1 ready) or, while disguised, how much
   * time is left; `ready` when a press does something; `seconds` until the next change of either.
   */
  setMask(disguised: boolean, progress: number, ready: boolean, seconds: number): void {
    const b = this.buttons.get("transform")!;
    b.style.setProperty("--progress", Math.max(0, Math.min(1, progress)).toFixed(2));
    b.classList.toggle("disabled", !ready);
    b.classList.toggle("active", disguised);
    if (disguised === this.disguised && seconds === this.maskSeconds) return;
    this.disguised = disguised;
    this.maskSeconds = seconds;
    b.querySelector("use")!.setAttribute("href", `#i-${disguised ? "mouse" : "mask"}`);
    this.relabel();
  }

  /** The prank button: how much of my rest is left (1 just pranked), whether a press does something, and the seconds. */
  setPrank({ ready, ring, left }: { ready: boolean; ring: number; left: number }): void {
    const b = this.buttons.get("prank")!;
    b.style.setProperty("--progress", (1 - ring).toFixed(2));
    b.classList.toggle("disabled", !ready);
    if (left === this.prankSeconds) return;
    this.prankSeconds = left;
    this.relabel();
  }

  /** The echo button: how much of the cat's rest is left (1 just called), and the seconds. */
  setEcho(ring: number, left: number): void {
    const b = this.buttons.get("echo")!;
    b.style.setProperty("--progress", (1 - ring).toFixed(2));
    b.classList.toggle("disabled", left > 0);
    if (left === this.echoSeconds) return;
    this.echoSeconds = left;
    this.relabel();
  }

  /**
   * The cheese button: how far a take is (0..1), `ready` when it does something, or put down what I carry. `lamp`: a
   * light cord, or the cage, is in reach, and the button (the cat's own one) is for that.
   */
  setCheese(carrying: boolean, progress: number, ready: boolean, lamp: AtHand = null): void {
    const b = this.buttons.get("cheese")!;
    b.style.setProperty("--progress", progress.toFixed(2));
    b.classList.toggle("disabled", !ready && !lamp);
    b.classList.toggle("active", carrying);
    this.buttons.get("lamp")!.hidden = !lamp || !this.playable || this.role !== "seeker";
    if (carrying === this.carrying && lamp === this.lamp) return;
    this.carrying = carrying;
    this.lamp = lamp;
    b.querySelector("use")!.setAttribute("href", `#i-${carrying ? "cheese-fill" : lamp === "cage" ? "rescue" : lamp ? "lamp" : "cheese"}`);
    this.relabel();
  }

  /** The button of a mouse in the cage: there once it may become a ghost, and how much of the hold is done. */
  setToGhost(may: boolean, held: number): void {
    const b = this.buttons.get("toGhost")!;
    b.style.setProperty("--progress", held.toFixed(2));
    if (may === this.mayGhost) return;
    this.mayGhost = may;
    b.hidden = !may || !this.playable || this.role !== "caged";
  }

  /** The item button: what it uses now, or null to hide it. */
  setItem(inHand: ItemButton | null): void {
    if (JSON.stringify(inHand) === JSON.stringify(this.inHand)) return;
    this.inHand = inHand;
    const b = this.buttons.get("item")!;
    b.hidden = !inHand || !this.playable || this.role !== "seeker";
    b.classList.toggle("more", !!inHand?.other);
    if (inHand) b.querySelector("use")!.setAttribute("href", `#i-${inHand.icon}`);
    if (inHand?.other) b.querySelector(".titem-other use")!.setAttribute("href", `#i-${inHand.other}`);
    this.relabel();
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>(".tbtn");
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer tracks: the finger still counts until it lifts.
    }
    if (target && !target.hidden) {
      const act = target.dataset.act as Act;
      this.fingers.set(e.pointerId, { kind: "button", act, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
      target.classList.add("pressed");
      // This one waits for the finger to lift: it may be a swipe.
      if (act !== "item") this.tap(act);
      return;
    }
    const f: Finger = { kind: "wait", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    this.fingers.set(e.pointerId, f);
    if (this.playable) this.assign(e.pointerId, f);
  }

  /** What a finger on the open screen does, by where it was put down: the stick or the view. */
  private assign(id: number, f: Finger): void {
    const left = f.x0 < this.el.clientWidth / 2;
    const moving = this.role === "seeker" || this.role === "hider" || this.role === "ghost";
    if (left && moving && ![...this.fingers.values()].some((o) => o.kind === "joy")) {
      this.fingers.set(id, { ...f, kind: "joy" });
      // The base is drawn under the thumb but kept inside the safe area and below the HUD; the
      // neutral point stays where the thumb landed, so clamping never moves the player.
      const r = this.el.getBoundingClientRect();
      const cs = getComputedStyle(this.el);
      const safeL = parseFloat(cs.paddingLeft) || 0;
      const safeB = parseFloat(cs.paddingBottom) || 0;
      const x = Math.max(safeL + 8, Math.min(r.width / 2 - 120, f.x0 - r.left - 60));
      const y = Math.max(96, Math.min(r.height - safeB - 128, f.y0 - r.top - 60));
      this.base.classList.add("active");
      this.base.style.left = `${x}px`;
      this.base.style.top = `${y}px`;
      this.base.style.bottom = "auto";
      this.drawKnob(f);
      return;
    }
    this.fingers.set(id, { ...f, kind: "look" });
  }

  private drawKnob(f: Finger): void {
    const v = joyVector(f.x - f.x0, f.y - f.y0);
    this.knob.style.transform = `translate(${(v.x * JOY_RADIUS).toFixed(1)}px, ${(-v.z * JOY_RADIUS).toFixed(1)}px)`;
  }

  private move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    if (f.kind === "look") {
      const k = LOOK_RAD_PER_PX * this.sensitivity;
      this.yaw += (e.clientX - f.x) * k;
      this.pitch += (e.clientY - f.y) * k * (this.invertY ? -1 : 1);
    }
    f.x = e.clientX;
    f.y = e.clientY;
    if (f.kind === "joy") this.drawKnob(f);
    if (f.act === "item") this.swipe(f);
  }

  /** A finger that has slid far enough on the item button chooses another one, once. */
  private swipe(f: Finger): void {
    const [dx, dy] = [f.x - f.x0, f.y - f.y0];
    if (f.swiped || Math.hypot(dx, dy) < SWIPE_PX) return;
    f.swiped = true;
    this.cycle += (Math.abs(dx) > Math.abs(dy) ? dx : dy) > 0 ? 1 : -1;
  }

  private up(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.kind === "button" && f.act) this.buttons.get(f.act)?.classList.remove("pressed");
    if (f.act === "item") {
      // A quick one is told apart by where it ends: the last stretch comes with the release only.
      if (e.type === "pointerup") [f.x, f.y] = [e.clientX, e.clientY];
      this.swipe(f);
      if (!f.swiped) this.tap("item");
    }
    if (f.kind === "joy") this.releaseJoy();
  }

  private releaseJoy(): void {
    this.base.classList.remove("active");
    this.base.style.left = "";
    this.base.style.top = "";
    this.base.style.bottom = "";
    this.knob.style.transform = "";
  }

  read(): InputState {
    const s = emptyInput();
    if (!this.playable) {
      this.yaw = this.pitch = this.cycle = 0;
      this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
      this.turnBy = 0;
      return s;
    }
    const held = new Set(this.held.values());
    if (this.clickHold && performance.now() < this.clickHold.until) held.add(this.clickHold.act);
    for (const f of this.fingers.values()) {
      if (f.kind === "joy") {
        const v = joyVector(f.x - f.x0, f.y - f.y0);
        s.moveX = v.x;
        s.moveZ = v.z;
      } else if (f.act) held.add(f.act);
    }
    s.up = held.has("up");
    s.down = held.has("down");
    s.take = this.take || held.has("cheese") || held.has("toGhost");
    s.use = this.use;
    s.item = this.item;
    s.echo = this.echo;
    s.cycle = this.cycle;
    this.cycle = 0;
    s.turnBy = this.turnBy;
    if (performance.now() - this.turnAt >= TURN_HOLD_MS) s.turn = (held.has("turnRight") ? 1 : 0) - (held.has("turnLeft") ? 1 : 0);
    s.lookYaw = this.yaw;
    s.lookPitch = this.pitch;
    s.jump = this.jump;
    s.action = this.action;
    s.mask = this.mask;
    this.yaw = this.pitch = 0;
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.turnBy = 0;
    return s;
  }

  /** A new round: the next touch may ask for fullscreen again. */
  newRound(): void {
    this.triedFullscreen = false;
  }

  dropPresses(): void {
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.turnBy = 0;
  }

  reset(): void {
    this.fingers.clear();
    this.held.clear();
    this.clickHold = null;
    this.yaw = this.pitch = this.cycle = 0;
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.turnBy = 0;
    for (const b of this.buttons.values()) b.classList.remove("pressed");
    this.releaseJoy();
  }

  dispose(): void {
    for (const f of this.off) f();
    this.el.remove();
  }
}
