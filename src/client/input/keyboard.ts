// Keyboard and mouse with Pointer Lock (player-controls). WASD/arrows move, mouse looks,
// Space jump, Shift crouch. Role actions: seeker net = LMB or E (one swing per press); hider
// transform = Q, cheese = E (hold); ghost up/down = Space/Shift, prank = LMB or E.
// Items: 1-5 or the wheel select, Q or RMB use (seeker).
import type { Settings } from "../settings";
import { releaseAll, type InputState } from "./state";
import type { TouchRole } from "./touch";

const MOUSE_RAD_PER_PX = 0.0025;

export class KeyboardInput {
  private keys = new Set<string>();
  private role: TouchRole = "none";
  private cleanup: (() => void)[] = [];
  onPointerLockLost: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLElement,
    private readonly input: InputState,
    private readonly settings: () => Settings,
    private readonly win: Window = window,
  ) {
    const doc = canvas.ownerDocument;
    const on = (t: EventTarget, type: string, f: (e: Event) => void) => {
      t.addEventListener(type, f);
      this.cleanup.push(() => t.removeEventListener(type, f));
    };
    on(win, "keydown", (e) => this.keyDown(e as KeyboardEvent));
    on(win, "keyup", (e) => this.keyUp(e as KeyboardEvent));
    on(win, "blur", () => this.reset());
    on(doc, "visibilitychange", () => doc.visibilityState === "hidden" && this.reset());
    on(canvas, "mousedown", (e) => this.mouseDown(e as MouseEvent));
    on(win, "mouseup", (e) => this.mouseUp(e as MouseEvent));
    on(win, "mousemove", (e) => this.mouseMove(e as MouseEvent));
    on(canvas, "wheel", (e) => {
      if (this.role !== "seeker") return;
      this.input.itemSelect = (e as WheelEvent).deltaY > 0 ? 1 : -1;
    });
    on(canvas, "contextmenu", (e) => e.preventDefault());
    on(doc, "pointerlockchange", () => {
      if (!this.locked) {
        this.reset();
        this.onPointerLockLost?.();
      }
    });
  }

  get locked(): boolean {
    return this.canvas.ownerDocument.pointerLockElement === this.canvas;
  }

  requestLock(): void {
    try {
      const r = (this.canvas as HTMLCanvasElement).requestPointerLock?.() as unknown;
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => {});
    } catch {
      // Pointer lock unavailable (e.g. iframe without permission)
    }
  }

  setRole(role: TouchRole): void {
    if (role === this.role) return; // same role: keep held keys
    this.role = role;
    this.reset();
  }

  destroy(): void {
    for (const f of this.cleanup) f();
  }

  reset(): void {
    this.keys.clear();
    releaseAll(this.input);
  }

  private axes(): void {
    const k = this.keys;
    const x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const z = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0);
    this.input.moveX = x;
    this.input.moveZ = z;
    const space = k.has("Space");
    const shift = k.has("ShiftLeft") || k.has("ShiftRight");
    if (this.role === "ghost") {
      this.input.up = space;
      this.input.down = shift;
      this.input.jump = false;
      this.input.crouch = false;
    } else {
      this.input.jump = space;
      this.input.crouch = shift;
    }
  }

  private isTyping(e: Event): boolean {
    const el = e.target as HTMLElement | null;
    return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
  }

  private keyDown(e: KeyboardEvent): void {
    if (this.isTyping(e)) return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    const first = !this.keys.has(e.code);
    this.keys.add(e.code);
    this.axes();
    if (!first || e.repeat) return;
    const i = this.input;
    if (e.code === "Escape") i.edges.add("pause");
    if (e.code === "KeyE") {
      if (this.role === "seeker") i.edges.add("net");
      if (this.role === "ghost") i.edges.add("prank");
      if (this.role === "hider") {
        i.cheese = true;
        i.edges.add("cheeseDown");
      }
    }
    if (e.code === "KeyQ") {
      if (this.role === "hider") i.edges.add("transform");
      if (this.role === "seeker") i.edges.add("itemUse");
    }
    const digit = /^Digit([1-5])$/.exec(e.code);
    if (digit && this.role === "seeker") i.itemSelect = 100 + Number(digit[1]); // 101..105: slot
  }

  private keyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    this.axes();
    if (e.code === "KeyE" && this.input.cheese) {
      this.input.cheese = false;
      this.input.edges.add("cheeseUp");
    }
  }

  private mouseDown(e: MouseEvent): void {
    if (!this.locked) return;
    if (e.button === 0) {
      if (this.role === "seeker") this.input.edges.add("net");
      if (this.role === "ghost") this.input.edges.add("prank");
    }
    if (e.button === 2 && this.role === "seeker") this.input.edges.add("itemUse");
  }

  private mouseUp(_e: MouseEvent): void {}

  private mouseMove(e: MouseEvent): void {
    if (!this.locked) return;
    const s = this.settings();
    this.input.lookYaw -= e.movementX * MOUSE_RAD_PER_PX * s.mouseSensitivity;
    this.input.lookPitch -= e.movementY * MOUSE_RAD_PER_PX * s.mouseSensitivity * (s.invertY ? -1 : 1);
  }
}

/** Primary pointer detection: touch if the primary pointer is coarse. */
export function prefersTouch(win: Window = window): boolean {
  try {
    return win.matchMedia?.("(pointer: coarse)").matches ?? false;
  } catch {
    return false;
  }
}
