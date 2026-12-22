// Player input in one shape for every device (spec player-controls): a move vector relative to the
// view, look deltas, and the action buttons. Desktop: WASD or arrows, the mouse with pointer lock,
// Space, E or the left button. Touch controls write into the same state (rebuild-on-babylon 7.1).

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
  /** Held (ghost flight). */
  up: boolean;
  down: boolean;
}

export const emptyInput = (): InputState => ({ moveX: 0, moveZ: 0, lookYaw: 0, lookPitch: 0, jump: false, action: false, up: false, down: false });

export interface InputSource {
  /** Returns the state for this frame and clears the one-shot parts. */
  read(): InputState;
  /** Forgets held keys and pending presses (phase or role changes, pause). */
  reset(): void;
  dispose(): void;
}

/** Asks for pointer lock on the game view; a refusal (too soon after Esc, no user gesture) is quiet. */
export function requestLock(canvas: HTMLCanvasElement): void {
  try {
    const r = canvas.requestPointerLock?.() as Promise<void> | undefined;
    r?.catch?.(() => {});
  } catch {
    // Older browsers throw instead of rejecting.
  }
}

/** Radians per pixel of mouse movement at sensitivity 1. */
export const MOUSE_RAD_PER_PX = 0.0024;

export class DesktopInput implements InputSource {
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private jump = false;
  private action = false;
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    public sensitivity = 1,
    public invertY = false,
  ) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, f: (e: WindowEventMap[K]) => void) => {
      t.addEventListener(type, f as EventListener);
      this.off.push(() => t.removeEventListener(type, f as EventListener));
    };
    on(window, "keydown", (e) => {
      if (e.repeat) return;
      // Typing in a field, or Space/Enter on a focused button, is not game input.
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, button")) return;
      this.keys.add(e.code);
      if (e.code === "Space") this.jump = true;
      if (e.code === "KeyE") this.action = true;
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => this.keys.clear());
    // Pointer events, not mouse events: a cancelled pointerdown (Babylon's scene input does that,
    // and so may any other layer) suppresses the compatibility mousedown, and then the game view
    // never takes the pointer.
    on(canvas, "pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      if (document.pointerLockElement !== canvas) {
        requestLock(canvas);
        return;
      }
      if (e.button === 0) this.action = true;
    });
    on(window, "mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.yaw += e.movementX * MOUSE_RAD_PER_PX * this.sensitivity;
      this.pitch += e.movementY * MOUSE_RAD_PER_PX * this.sensitivity * (this.invertY ? -1 : 1);
    });
  }

  read(): InputState {
    const k = (c: string) => this.keys.has(c);
    const x = (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0);
    const z = (k("KeyW") || k("ArrowUp") ? 1 : 0) - (k("KeyS") || k("ArrowDown") ? 1 : 0);
    const len = Math.hypot(x, z) || 1;
    const s: InputState = { moveX: x / len, moveZ: z / len, lookYaw: this.yaw, lookPitch: this.pitch, jump: this.jump, action: this.action, up: k("Space"), down: k("ShiftLeft") || k("ShiftRight") };
    this.yaw = this.pitch = 0;
    this.jump = this.action = false;
    return s;
  }

  reset(): void {
    this.keys.clear();
    this.yaw = this.pitch = 0;
    this.jump = this.action = false;
  }

  dispose(): void {
    for (const f of this.off) f();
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
      out.up ||= s.up;
      out.down ||= s.down;
    }
    const len = Math.hypot(out.moveX, out.moveZ);
    if (len > 1) (out.moveX /= len), (out.moveZ /= len);
    return out;
  }
  reset(): void {
    for (const s of this.sources) s.reset();
  }
  dispose(): void {
    for (const s of this.sources) s.dispose();
  }
}
