// Touch controls as a DOM overlay with Pointer Events and touch-action: none (player-controls).
// Left side: virtual joystick. Right side: drag to look. Buttons per role. Every interruption
// (pointercancel, blur, hidden page, pagehide) releases the joystick, look and held buttons.
import { t, type MessageKey } from "../i18n";
import type { Settings } from "../settings";
import { releaseAll, type InputState } from "./state";

/** Icon per button (interface v3); the label sits under the icon, the pause button shows only the icon. */
const ICONS: Record<Act, string> = { pause: "pause", jump: "jump", net: "net", item: "trap", transform: "mask", cheese: "take", up: "up", down: "down", prank: "prank" };
const SVG_NS = "http://www.w3.org/2000/svg";

export type TouchRole = "seeker" | "hider" | "ghost" | "spectator" | "none";

type Act = "pause" | "jump" | "net" | "transform" | "cheese" | "up" | "down" | "prank" | "item";

const BUTTONS: { act: Act; label: MessageKey; roles: TouchRole[] }[] = [
  { act: "pause", label: "touch.pause", roles: ["seeker", "hider", "ghost", "spectator", "none"] },
  { act: "jump", label: "touch.jump", roles: ["seeker", "hider"] },
  { act: "net", label: "touch.net", roles: ["seeker"] },
  { act: "item", label: "touch.net", roles: [] }, // shown by the economy UI when the seeker has items
  { act: "transform", label: "touch.transform", roles: ["hider"] },
  { act: "cheese", label: "touch.cheese", roles: ["hider"] },
  { act: "up", label: "touch.up", roles: ["ghost"] },
  { act: "down", label: "touch.down", roles: ["ghost"] },
  { act: "prank", label: "touch.prank", roles: ["ghost"] },
];

const JOY_RADIUS = 56;
const LOOK_RAD_PER_PX = 0.006;
const SWIPE_PX = 28;

interface Pointer {
  kind: "joy" | "look" | "button";
  act?: Act;
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Item button: once the finger has travelled a swipe distance, the gesture stays a swipe. */
  swipeDir?: number;
}

export class TouchInput {
  readonly el: HTMLElement;
  private pointers = new Map<number, Pointer>();
  private role: TouchRole = "none";
  private knob: HTMLElement;
  private base: HTMLElement;
  private buttons = new Map<Act, HTMLButtonElement>();
  private cleanup: (() => void)[] = [];
  /** Called for item button swipes (+1 next / -1 previous). */
  onItemSwipe: ((dir: number) => void) | null = null;

  constructor(
    root: HTMLElement,
    private readonly input: InputState,
    private readonly settings: () => Settings,
    private readonly win: Window = window,
  ) {
    const doc = root.ownerDocument;
    this.el = doc.createElement("div");
    this.el.className = "touch";
    this.el.style.touchAction = "none";
    this.base = doc.createElement("div");
    this.base.className = "joy-base";
    this.knob = doc.createElement("div");
    this.knob.className = "joy-knob";
    this.base.appendChild(this.knob);
    this.el.appendChild(this.base);
    for (const b of BUTTONS) {
      const btn = doc.createElement("button");
      btn.className = `tbtn tbtn-${b.act}`;
      btn.dataset.act = b.act;
      btn.type = "button";
      const svg = doc.createElementNS(SVG_NS, "svg");
      svg.setAttribute("class", "i");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const use = doc.createElementNS(SVG_NS, "use");
      use.setAttribute("href", `#i-${ICONS[b.act]}`);
      svg.appendChild(use);
      const label = doc.createElement("span");
      label.className = "tlabel";
      btn.append(svg, label);
      this.buttons.set(b.act, btn);
      this.el.appendChild(btn);
    }
    root.appendChild(this.el);
    this.relabel();
    this.setRole("none");

    const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, f: (e: HTMLElementEventMap[K]) => void) => {
      target.addEventListener(type, f as EventListener, { passive: false } as AddEventListenerOptions);
      this.cleanup.push(() => target.removeEventListener(type, f as EventListener));
    };
    on(this.el, "pointerdown", (e) => this.down(e as PointerEvent));
    on(this.el, "pointermove", (e) => this.move(e as PointerEvent));
    on(this.el, "pointerup", (e) => this.up(e as PointerEvent, false));
    on(this.el, "pointercancel", (e) => this.up(e as PointerEvent, true));
    on(this.el, "contextmenu", (e) => e.preventDefault());
    const winOn = (type: string, f: () => void, target: EventTarget = this.win) => {
      target.addEventListener(type, f);
      this.cleanup.push(() => target.removeEventListener(type, f));
    };
    winOn("blur", () => this.resetAll());
    winOn("pagehide", () => this.resetAll());
    winOn("visibilitychange", () => {
      if (doc.visibilityState === "hidden") this.resetAll();
    }, doc);
  }

  destroy(): void {
    for (const f of this.cleanup) f();
    this.el.remove();
  }

  setRole(role: TouchRole): void {
    if (role === this.role) return;
    this.role = role;
    this.el.dataset.role = role;
    for (const b of BUTTONS) this.buttons.get(b.act)!.hidden = !b.roles.includes(role);
    this.resetAll();
  }

  /** The seeker item button is shown only while the seeker has items (room economy). */
  setItemVisible(v: boolean): void {
    const b = this.buttons.get("item")!;
    b.hidden = !(v && this.role === "seeker");
  }

  setVisible(v: boolean): void {
    if (this.el.hidden === !v) return; // unchanged: keep held controls
    this.el.hidden = !v;
    if (!v) this.resetAll();
  }

  /** Updates button labels and states that depend on game state. */
  setButtonLabel(act: Act, text: string): void {
    const b = this.buttons.get(act);
    const label = b?.lastElementChild;
    if (b && label && label.textContent !== text) {
      label.textContent = text;
      b.setAttribute("aria-label", text);
      if (act === "cheese") b.querySelector("use")?.setAttribute("href", text === t("touch.drop") ? "#i-drop" : "#i-take");
      if (act === "item") b.querySelector("use")?.setAttribute("href", text.startsWith(t("item.popper")) ? "#i-popper" : "#i-trap");
      if (act === "transform") b.querySelector("use")?.setAttribute("href", text === t("touch.back") ? "#i-mouse" : "#i-mask");
    }
  }

  setButtonState(act: Act, attrs: { disabled?: boolean; progress?: number; active?: boolean }): void {
    const b = this.buttons.get(act);
    if (!b) return;
    if (attrs.disabled !== undefined) b.classList.toggle("disabled", attrs.disabled);
    if (attrs.active !== undefined) b.classList.toggle("active", attrs.active);
    if (attrs.progress !== undefined) b.style.setProperty("--progress", String(Math.max(0, Math.min(1, attrs.progress))));
  }

  relabel(): void {
    for (const b of BUTTONS) {
      const btn = this.buttons.get(b.act)!;
      btn.lastElementChild!.textContent = t(b.label);
      btn.setAttribute("aria-label", t(b.label));
    }
  }

  /** Releases everything (interruptions). */
  resetAll(): void {
    this.pointers.clear();
    releaseAll(this.input);
    this.knob.style.transform = "";
    this.base.classList.remove("active");
    for (const b of this.buttons.values()) b.classList.remove("pressed");
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    const target = (e.target as HTMLElement | null)?.closest?.("button[data-act]") as HTMLButtonElement | null;
    try {
      this.el.setPointerCapture?.(e.pointerId);
    } catch {
      // synthetic events in tests have no active pointer
    }
    if (target && !target.hidden) {
      const act = target.dataset.act as Act;
      this.pointers.set(e.pointerId, { kind: "button", act, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
      target.classList.add("pressed");
      this.press(act);
      return;
    }
    const left = e.clientX < this.win.innerWidth * 0.45;
    this.pointers.set(e.pointerId, { kind: left ? "joy" : "look", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
    if (left) {
      this.base.classList.add("active");
      this.base.style.left = `${e.clientX - JOY_RADIUS}px`;
      this.base.style.top = `${e.clientY - JOY_RADIUS}px`;
    }
  }

  private move(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (p.kind === "button" && p.act === "item" && p.swipeDir === undefined) {
      const sx = p.x - p.x0;
      const sy = p.y - p.y0;
      if (Math.hypot(sx, sy) >= SWIPE_PX) {
        const dir = Math.abs(sx) >= Math.abs(sy) ? Math.sign(sx) : Math.sign(sy);
        p.swipeDir = dir >= 0 ? 1 : -1;
      }
    }
    if (p.kind === "joy") {
      let jx = (p.x - p.x0) / JOY_RADIUS;
      let jy = (p.y - p.y0) / JOY_RADIUS;
      const len = Math.hypot(jx, jy);
      if (len > 1) {
        jx /= len;
        jy /= len;
      }
      this.input.moveX = jx;
      this.input.moveZ = jy;
      this.knob.style.transform = `translate(${jx * JOY_RADIUS}px, ${jy * JOY_RADIUS}px)`;
    } else if (p.kind === "look") {
      const s = this.settings();
      this.input.lookYaw -= dx * LOOK_RAD_PER_PX * s.touchSensitivity;
      this.input.lookPitch -= dy * LOOK_RAD_PER_PX * s.touchSensitivity * (s.invertY ? -1 : 1);
    }
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    // The release point counts too: a quick swipe may deliver no pointermove at all.
    if (!cancelled && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      p.x = e.clientX;
      p.y = e.clientY;
    }
    if (p.kind === "joy") {
      this.input.moveX = 0;
      this.input.moveZ = 0;
      this.knob.style.transform = "";
      this.base.classList.remove("active");
    } else if (p.kind === "button" && p.act) {
      this.buttons.get(p.act)?.classList.remove("pressed");
      this.release(p.act, cancelled, p);
    }
  }

  private press(act: Act): void {
    const i = this.input;
    switch (act) {
      case "pause":
        i.edges.add("pause");
        break;
      case "jump":
        i.jump = true;
        break;
      case "net":
        i.edges.add("net"); // one swing per press
        break;
      case "transform":
        i.edges.add("transform");
        break;
      case "cheese":
        i.cheese = true;
        i.edges.add("cheeseDown");
        break;
      case "up":
        i.up = true;
        break;
      case "down":
        i.down = true;
        break;
      case "prank":
        i.edges.add("prank");
        break;
      case "item":
        break; // decided on release: tap uses, swipe switches
    }
  }

  private release(act: Act, cancelled: boolean, p: Pointer): void {
    const i = this.input;
    switch (act) {
      case "jump":
        i.jump = false;
        break;
      case "cheese":
        i.cheese = false;
        i.edges.add("cheeseUp");
        break;
      case "up":
        i.up = false;
        break;
      case "down":
        i.down = false;
        break;
      case "item": {
        if (cancelled) break;
        let dir = p.swipeDir;
        if (dir === undefined) {
          const dx = p.x - p.x0;
          const dy = p.y - p.y0;
          if (Math.hypot(dx, dy) >= SWIPE_PX) dir = (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)) >= 0 ? 1 : -1;
        }
        if (dir !== undefined) {
          // A swipe (even one that came back to where it started) never uses an item.
          i.itemSelect = dir;
          this.onItemSwipe?.(dir);
        } else {
          i.edges.add("itemUse");
        }
        break;
      }
      default:
        break;
    }
  }
}
