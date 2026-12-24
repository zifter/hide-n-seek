// Player input in one shape for every device (spec player-controls): a move vector relative to the
// view, look deltas, and the action buttons. Desktop: WASD or arrows, the mouse with pointer lock,
// Space, E or the left button, Q for the disguise, R for the cat's echo, the wheel or Z and C to turn it, E held for the
// cheese. Touch controls write into the same state (rebuild-on-babylon 7.1).

import { DISGUISE } from "../../shared/constants";

export interface InputState {
  /** Strafe (right +) and forward (+) in -1..1. */
  moveX: number;
  moveZ: number;
  /** Look deltas in radians since the last frame. */
  lookYaw: number;
  lookPitch: number;
  /** Pressed since the last frame. */
  jump: boolean;
  action: boolean;
  /** Turn into the object nearby, or back (a mouse). */
  mask: boolean;
  /** Turning the object I look like: held (right +), -1..1, and by the wheel since the last frame, radians. */
  turn: number;
  turnBy: number;
  /** Held: take cheese, or put it down (a mouse). */
  take: boolean;
  /** The same control went down since the last frame: a light cord takes one press. */
  use: boolean;
  /** Use the item in hand (the cat): pressed since the last frame. */
  item: boolean;
  /** Call the echo (the cat): pressed since the last frame. */
  echo: boolean;
  /** Choose an item: by its number, or the next one (+) or the one before (-), in notches of the wheel. */
  pick: number | null;
  cycle: number;
  /** Held (ghost flight). */
  up: boolean;
  down: boolean;
}

export const emptyInput = (): InputState => ({ moveX: 0, moveZ: 0, lookYaw: 0, lookPitch: 0, jump: false, action: false, mask: false, turn: 0, turnBy: 0, take: false, use: false, item: false, echo: false, pick: null, cycle: 0, up: false, down: false });

export interface InputSource {
  /** Returns the state for this frame and clears the one-shot parts. */
  read(): InputState;
  /** Forgets held keys and pending presses (phase or role changes, pause). */
  reset(): void;
  /** Forgets clicks and presses that have not acted yet, one still held down too; held movement and looking go on. */
  dropPresses(): void;
  dispose(): void;
}

/**
 * Asks for pointer lock on the game view. A refusal (the window has no focus, too soon after Esc, no
 * user gesture, no support) throws nothing; `refused` is told. True if the browser answers with a
 * promise: its `pointerlockerror` then says the same a second time, a little later.
 */
function requestLock(canvas: HTMLCanvasElement, refused: () => void): boolean {
  if (typeof canvas.requestPointerLock !== "function") return refused(), false;
  try {
    const r = canvas.requestPointerLock() as Promise<void> | undefined;
    r?.catch?.(refused);
    return !!r;
  } catch {
    // Older browsers throw instead of rejecting.
    refused();
    return false;
  }
}

/** A request for the lock: whether its refusal counts as the browser's no, and whether another one may follow by itself. */
interface Ask {
  counts: boolean;
  again: boolean;
}

/**
 * How the mouse turns the view now: the pointer is locked, a click on the game view will ask for the
 * lock, or the browser refused it and the view turns by dragging.
 */
export type MouseLook = "locked" | "click" | "drag";

/** A lock taken back this soon after it was granted counts as refused (embedded, unfocused views), ms. */
export const LOCK_KEPT_MS = 300;
/**
 * After a refusal the game asks for the lock once more this much later, ms: Chrome gives none for
 * 1.25 s after the player's own Esc, and Resume is often pressed sooner than that.
 */
export const ASK_AGAIN_MS = 1400;
/** A request the browser has not answered for this long, ms, no longer holds up the next one. */
export const ANSWER_MS = 2000;
/** The keys the game is played with: pressing one is a gesture that may bring the lock. */
const GAME_KEY = /^(?:Key[WASDQERZC]|Arrow\w+|Space|Shift\w+|(?:Digit|Numpad)[1-5])$/;
/** A press that moved less than this, px, is a click, not a drag. */
const CLICK_SLOP_PX = 5;

/** Radians per pixel of mouse movement at sensitivity 1. */
export const MOUSE_RAD_PER_PX = 0.0024;

/** A press of a turn control turns the object by a notch at once, however short it is; held for longer than that takes, it goes on turning. */
export const TURN_HOLD_MS = (1000 * DISGUISE.turnNotch) / DISGUISE.turnSpeed;

/** Wheel movement in notches of a common mouse; a trackpad gives small parts of one, a fast spin at most three. */
export function wheelNotches(e: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode">): number {
  const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  return Math.max(-3, Math.min(3, d / (e.deltaMode === 1 ? 3 : e.deltaMode === 2 ? 1 : 100)));
}

export class DesktopInput implements InputSource {
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private jump = false;
  private action = false;
  private mask = false;
  private turnBy = 0;
  /** When each turn key went down, ms. */
  private turnAt = { KeyZ: 0, KeyC: 0 };
  private take = false;
  private use = false;
  private item = false;
  private echo = false;
  private pick: number | null = null;
  private cycle = 0;
  private refused = false;
  private lockedAt = -Infinity;
  /** The game wants the mouse now: a round is on and nothing lies over it. */
  wanted: () => boolean = () => false;
  private asked: Ask = { counts: true, again: true };
  /** The request the browser has not answered yet: another one beside it would upset both. */
  private pending: { at: number } | null = null;
  /** The last request answers with a promise: the event that says the same may come much later, even after a lock won since. */
  private promised = false;
  /** A press or a key that came meanwhile: its turn is after a refusal. */
  private next: Ask | null = null;
  private refusedAt = -Infinity;
  private againTimer = 0;
  /** The mouse button held on the game view without a lock: moving it turns the view. */
  private drag: { id: number; x: number; y: number; travel: number; retry: boolean } | null = null;
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    public sensitivity = 1,
    public invertY = false,
  ) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, f: (e: WindowEventMap[K]) => void, options?: AddEventListenerOptions) => {
      t.addEventListener(type, f as EventListener, options);
      this.off.push(() => t.removeEventListener(type, f as EventListener));
    };
    on(window, "keydown", (e) => {
      if (e.repeat) return;
      // Typing in a field, or Space/Enter on a focused button, is not game input. A button that was
      // pressed keeps the focus, so the other keys go on working.
      const at = e.target as HTMLElement | null;
      if (at?.closest?.("input, textarea") || ((e.code === "Space" || e.code === "Enter") && at?.closest?.("button"))) return;
      if (GAME_KEY.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey && !this.drag) this.askWithKey();
      this.keys.add(e.code);
      if (e.code === "Space") this.jump = true;
      if (e.code === "KeyE") this.action = this.take = this.use = true;
      if (e.code === "KeyZ" || e.code === "KeyC") {
        this.turnBy += e.code === "KeyC" ? DISGUISE.turnNotch : -DISGUISE.turnNotch;
        this.turnAt[e.code] = performance.now();
      }
      // A mouse has the disguise on this key, the cat its items.
      if (e.code === "KeyQ") this.mask = this.item = true;
      if (e.code === "KeyR" && !e.ctrlKey && !e.metaKey) this.echo = true;
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (digit) this.pick = Number(digit[1]);
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => {
      this.keys.clear();
      this.drag = null;
    });
    // Pointer events, not mouse events: a cancelled pointerdown (Babylon's scene input does that,
    // and so may any other layer) suppresses the compatibility mousedown, and then the game view
    // never takes the pointer.
    on(canvas, "pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      if (document.pointerLockElement !== canvas) {
        // Every press asks again; until a lock is held, dragging turns the view.
        if (e.button === 0) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0, retry: this.refused };
        // Where the browser refuses the lock, the right button still works.
        if (e.button === 2 && this.refused) this.item = true;
        this.lock();
        return;
      }
      if (e.button === 0) this.action = true;
      if (e.button === 2) this.item = true;
    });
    on(canvas, "contextmenu", (e) => e.preventDefault());
    on(
      canvas,
      "wheel",
      (e) => {
        // Pinch and Ctrl zoom the page as anywhere else.
        if (e.ctrlKey) return;
        e.preventDefault();
        this.turnBy += wheelNotches(e) * DISGUISE.turnNotch;
        this.cycle += wheelNotches(e);
      },
      { passive: false },
    );
    on(window, "mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      // The lock may arrive while the button is down: that press is still a drag, not a click.
      if (this.drag) this.drag.travel += Math.hypot(e.movementX, e.movementY);
      this.look(e.movementX, e.movementY);
    });
    on(window, "pointermove", (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      if (document.pointerLockElement === canvas) return;
      d.travel += Math.hypot(dx, dy);
      this.look(dx, dy);
    });
    on(window, "pointerup", (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      // Where the browser is known to refuse the lock, a click that did not drag is the action, so
      // the cat can still swing with the mouse.
      if (d.retry && d.travel < CLICK_SLOP_PX) this.action = true;
    });
    on(window, "pointercancel", (e) => {
      if (e.pointerId === this.drag?.id) this.drag = null;
    });
    on(document, "pointerlockerror" as keyof WindowEventMap, () => {
      if (!this.promised) this.onRefused(this.asked);
    });
    on(document, "pointerlockchange" as keyof WindowEventMap, () => {
      if (document.pointerLockElement === canvas) {
        this.lockedAt = performance.now();
        this.refused = false;
        this.pending = this.next = null;
        // The retry was for this lock: left over, it would come at a wrong moment after the next one is lost.
        this.stopRetry();
      } else if (performance.now() - this.lockedAt < LOCK_KEPT_MS) {
        this.refused = true;
        this.refusedAt = performance.now();
        if (this.asked.again) this.retry();
      }
    });
  }

  /** Asks for the pointer (a press on the game view, or Resume) and remembers a refusal. */
  lock(): void {
    this.ask({ counts: true, again: true });
  }

  /**
   * The game takes the pointer back by itself (a round begins) or with a key. A refusal says nothing
   * about the browser: a press may still get the lock, so the hint goes on asking for one.
   */
  takeBack(): void {
    if (this.wanted() && document.pointerLockElement !== this.canvas) this.ask({ counts: false, again: true });
  }

  /** A key of the game asks too. Where the browser says no it does not ask with every key, but no key is lost. */
  private askWithKey(): void {
    const left = this.refusedAt + ASK_AGAIN_MS - performance.now();
    if (!this.refused || left < 0) this.takeBack();
    else if (!this.againTimer) this.retry(left);
  }

  private ask(how: Ask): void {
    if (this.pending && performance.now() - this.pending.at < ANSWER_MS) {
      // The game may have asked without a gesture; this one has it. A press says more than a key.
      if (how.again && !this.next?.counts) this.next = how;
      return;
    }
    this.asked = how;
    this.next = null;
    const mine = (this.pending = { at: performance.now() });
    this.promised = false;
    this.promised = requestLock(this.canvas, () => this.pending === mine && this.onRefused(how));
  }

  private onRefused(how: Ask): void {
    const next = this.next;
    this.pending = this.next = null;
    if (how.counts) this.refused = true;
    this.refusedAt = performance.now();
    if (next && (next.counts || this.wanted())) return this.ask(next);
    if (how.again) this.retry();
  }

  /** Asks once more by itself, this long after the latest refusal: an earlier one says nothing about the pause after a new Esc. */
  private retry(ms = ASK_AGAIN_MS): void {
    this.stopRetry();
    if (!this.wanted() || document.pointerLockElement === this.canvas) return;
    this.againTimer = window.setTimeout(() => {
      this.againTimer = 0;
      if (this.wanted() && document.pointerLockElement !== this.canvas) this.ask({ counts: false, again: false });
    }, ms);
  }

  private stopRetry(): void {
    window.clearTimeout(this.againTimer);
    this.againTimer = 0;
  }

  private look(dx: number, dy: number): void {
    this.yaw += dx * MOUSE_RAD_PER_PX * this.sensitivity;
    this.pitch += dy * MOUSE_RAD_PER_PX * this.sensitivity * (this.invertY ? -1 : 1);
  }

  /** How the mouse turns the view now (the HUD hint says it). */
  get mouseLook(): MouseLook {
    return document.pointerLockElement === this.canvas ? "locked" : this.refused ? "drag" : "click";
  }

  read(): InputState {
    const k = (c: string) => this.keys.has(c);
    const turning = (c: "KeyZ" | "KeyC") => (k(c) && performance.now() - this.turnAt[c] >= TURN_HOLD_MS ? 1 : 0);
    const x = (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0);
    const z = (k("KeyW") || k("ArrowUp") ? 1 : 0) - (k("KeyS") || k("ArrowDown") ? 1 : 0);
    const len = Math.hypot(x, z) || 1;
    const s: InputState = { moveX: x / len, moveZ: z / len, lookYaw: this.yaw, lookPitch: this.pitch, jump: this.jump, action: this.action, mask: this.mask, turn: turning("KeyC") - turning("KeyZ"), turnBy: this.turnBy, take: this.take || k("KeyE"), use: this.use, item: this.item, echo: this.echo, pick: this.pick, cycle: this.cycle, up: k("Space"), down: k("ShiftLeft") || k("ShiftRight") };
    this.yaw = this.pitch = this.turnBy = 0;
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.pick = null;
    this.cycle = 0;
    return s;
  }

  dropPresses(): void {
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.pick = null;
    this.cycle = 0;
    this.turnBy = 0;
    // A button that is down now goes on turning the view, but its release is no click.
    if (this.drag) this.drag.travel = Infinity;
  }

  reset(): void {
    this.keys.clear();
    this.drag = null;
    this.yaw = this.pitch = this.turnBy = 0;
    this.jump = this.action = this.mask = this.take = this.use = this.item = this.echo = false;
    this.pick = null;
    this.cycle = 0;
  }

  dispose(): void {
    for (const f of this.off) f();
    this.stopRetry();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
}

/** Several sources merged: moves add up (clamped), buttons combine. */
export class MergedInput implements InputSource {
  constructor(private readonly sources: InputSource[]) {}
  read(): InputState {
    const out = emptyInput();
    for (const src of this.sources) {
      const s = src.read();
      out.moveX += s.moveX;
      out.moveZ += s.moveZ;
      out.lookYaw += s.lookYaw;
      out.lookPitch += s.lookPitch;
      out.jump ||= s.jump;
      out.action ||= s.action;
      out.mask ||= s.mask;
      out.turn = Math.max(-1, Math.min(1, out.turn + s.turn));
      out.turnBy += s.turnBy;
      out.take ||= s.take;
      out.use ||= s.use;
      out.item ||= s.item;
      out.echo ||= s.echo;
      out.pick ??= s.pick;
      out.cycle += s.cycle;
      out.up ||= s.up;
      out.down ||= s.down;
    }
    const len = Math.hypot(out.moveX, out.moveZ);
    if (len > 1) (out.moveX /= len), (out.moveZ /= len);
    return out;
  }
  dropPresses(): void {
    for (const s of this.sources) s.dropPresses();
  }
  reset(): void {
    for (const s of this.sources) s.reset();
  }
  dispose(): void {
    for (const s of this.sources) s.dispose();
  }
}
