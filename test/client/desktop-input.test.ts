// @vitest-environment happy-dom
// Desktop mouse (fix-desktop-mouse): the game view takes the pointer on pointerdown, which still
// arrives when another layer cancelled it (a cancelled pointerdown suppresses mousedown).
import { afterEach, describe, expect, it, vi } from "vitest";
import { DISGUISE } from "../../src/shared/constants";
import { DesktopInput, MOUSE_RAD_PER_PX, TURN_HOLD_MS } from "../../src/client/input/input";

/** happy-dom has no pointer lock: a settable stand-in for document.pointerLockElement. */
function lockedTo(el: Element | null): (el: Element | null) => void {
  let current = el;
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => current });
  return (next) => (current = next);
}

function pointer(target: EventTarget, init: { pointerType: string; button?: number; type?: string; x?: number; y?: number }): PointerEvent {
  const e = new PointerEvent(init.type ?? "pointerdown", { bubbles: true, cancelable: true, button: init.button ?? 0, pointerType: init.pointerType, pointerId: 1, clientX: init.x ?? 0, clientY: init.y ?? 0 });
  target.dispatchEvent(e);
  return e;
}

describe("DesktopInput", () => {
  let input: DesktopInput | null = null;
  afterEach(() => {
    lockedTo(null);
    input?.dispose();
    input = null;
    vi.restoreAllMocks();
  });

  it("a mouse press on the game view asks for pointer lock, even when the press was cancelled", () => {
    lockedTo(null);
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const lock = vi.fn(() => Promise.reject(new Error("refused")));
    canvas.requestPointerLock = lock as never;
    // Another listener cancels the press first, as Babylon's scene input did.
    canvas.addEventListener("pointerdown", (e) => e.preventDefault());
    input = new DesktopInput(canvas);
    pointer(canvas, { pointerType: "mouse" });
    expect(lock).toHaveBeenCalledTimes(1);
    expect(input.read().action).toBe(false);
  });

  it("Q or the right button uses the cat's item, numbers and the wheel choose it", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    input = new DesktopInput(canvas);
    lockedTo(canvas);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyQ" }));
    expect(input.read()).toMatchObject({ item: true, pick: null });
    expect(input.read().item).toBe(false);
    pointer(canvas, { pointerType: "mouse", button: 2 });
    expect(input.read()).toMatchObject({ item: true, action: false });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Digit2" }));
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    expect(input.read()).toMatchObject({ item: false, pick: 2, cycle: 1 });
    expect(input.read()).toMatchObject({ pick: null, cycle: 0 });
    const menu = new Event("contextmenu", { cancelable: true });
    canvas.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it("Z, C and the wheel turn the object, not the view; Ctrl and the wheel still zoom the page", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    input = new DesktopInput(canvas);
    const key = (type: string, code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    vi.useFakeTimers({ toFake: ["performance"] });
    // Six presses shorter than a frame are six steps.
    for (let i = 0; i < 6; i++) key("keydown", "KeyC"), key("keyup", "KeyC");
    const taps = input.read();
    expect(taps.turn).toBe(0);
    expect(taps.turnBy).toBeCloseTo(6 * DISGUISE.turnNotch, 6);
    // Held, it goes on once the step is made.
    key("keydown", "KeyC");
    expect(input.read()).toMatchObject({ turn: 0, turnBy: DISGUISE.turnNotch });
    vi.advanceTimersByTime(TURN_HOLD_MS + 1);
    expect([input.read().turn, input.read()]).toMatchObject([1, { turn: 1, turnBy: 0 }]);
    key("keyup", "KeyC");
    key("keydown", "KeyZ");
    expect(input.read()).toMatchObject({ turn: 0, turnBy: -DISGUISE.turnNotch, lookYaw: 0, moveX: 0, moveZ: 0 });
    vi.advanceTimersByTime(TURN_HOLD_MS + 1);
    expect(input.read().turn).toBe(-1);
    key("keyup", "KeyZ");
    expect(input.read().turn).toBe(0);
    vi.useRealTimers();
    const wheel = (deltaY: number, ctrlKey = false) => {
      const e = new WheelEvent("wheel", { deltaY, cancelable: true, bubbles: true });
      Object.defineProperty(e, "ctrlKey", { value: ctrlKey });
      canvas.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(wheel(100)).toBe(true);
    expect(wheel(100)).toBe(true);
    expect(wheel(100, true)).toBe(false);
    const s = input.read();
    expect(s.turnBy).toBeCloseTo(2 * DISGUISE.turnNotch, 6);
    expect(s.lookYaw).toBe(0);
    expect(input.read().turnBy).toBe(0);
  });

  it("E released and pressed again between two frames is a new press; a click is none", () => {
    const canvas = document.createElement("canvas");
    input = new DesktopInput(canvas);
    const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyE" }));
    key("keydown");
    expect(input.read()).toMatchObject({ take: true, use: true, action: true });
    expect(input.read()).toMatchObject({ take: true, use: false, action: false });
    key("keyup");
    key("keydown");
    expect(input.read()).toMatchObject({ take: true, use: true, action: true });
    key("keyup");
    expect(input.read()).toMatchObject({ take: false, use: false });
  });

  it("with the pointer locked, the left button is the action (the cat's net)", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    lockedTo(canvas);
    input = new DesktopInput(canvas);
    pointer(canvas, { pointerType: "mouse", button: 2 });
    expect(input.read().action).toBe(false);
    pointer(canvas, { pointerType: "mouse", button: 0 });
    expect(input.read().action).toBe(true);
  });

  it("mouse movement turns the view only while locked", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const setLock = lockedTo(null);
    input = new DesktopInput(canvas);
    window.dispatchEvent(new MouseEvent("mousemove", { movementX: 100 } as MouseEventInit));
    expect(input.read().lookYaw).toBe(0);
    setLock(canvas);
    window.dispatchEvent(new MouseEvent("mousemove", { movementX: 100 } as MouseEventInit));
    expect(input.read().lookYaw).toBeGreaterThan(0);
  });

  it("a finger is left to the touch controls", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const lock = vi.fn();
    canvas.requestPointerLock = lock as never;
    input = new DesktopInput(canvas);
    pointer(canvas, { pointerType: "touch" });
    expect(lock).not.toHaveBeenCalled();
  });

  describe("when the browser refuses pointer lock", () => {
    const refusing = () => {
      lockedTo(null);
      const canvas = document.createElement("canvas");
      document.body.append(canvas);
      const lock = vi.fn(() => Promise.reject(new DOMException("no focus", "WrongDocumentError")));
      canvas.requestPointerLock = lock as never;
      input = new DesktopInput(canvas);
      const at = (type: string, x: number, y = 0) => pointer(type === "pointerdown" ? canvas : window, { pointerType: "mouse", type, x, y });
      return { canvas, lock, at, input };
    };

    it("dragging turns the view, and moving without the button does not", async () => {
      const { at, input } = refusing();
      expect(input.mouseLook).toBe("click");
      at("pointerdown", 100);
      await Promise.resolve();
      await Promise.resolve();
      expect(input.mouseLook).toBe("drag");
      at("pointermove", 150, 20);
      const s = input.read();
      expect(s.lookYaw).toBeCloseTo(50 * MOUSE_RAD_PER_PX);
      expect(s.lookPitch).toBeCloseTo(20 * MOUSE_RAD_PER_PX);
      at("pointerup", 150);
      // A drag is not a click: the net stays still.
      expect(input.read().action).toBe(false);
      at("pointermove", 300);
      expect(input.read().lookYaw).toBe(0);
    });

    it("the next click asks for the lock again and is also the action", async () => {
      const { at, lock, input } = refusing();
      at("pointerdown", 100);
      at("pointerup", 100);
      await Promise.resolve();
      await Promise.resolve();
      // The first click only asked for the lock.
      expect(input.read().action).toBe(false);
      at("pointerdown", 100);
      at("pointerup", 101);
      expect(lock).toHaveBeenCalledTimes(2);
      expect(input.read().action).toBe(true);
    });

    it("a retry that gets the lock mid-press is a drag if the mouse moved, a click if it did not", async () => {
      for (const [moved, action] of [[100, false], [0, true]] as const) {
        const { canvas, at, input } = refusing();
        at("pointerdown", 100);
        at("pointerup", 100);
        await Promise.resolve();
        await Promise.resolve();
        input.read();
        const setLock = lockedTo(null);
        at("pointerdown", 100);
        setLock(canvas);
        document.dispatchEvent(new Event("pointerlockchange"));
        if (moved) window.dispatchEvent(new MouseEvent("mousemove", { movementX: moved } as MouseEventInit));
        at("pointerup", 100);
        const s = input.read();
        expect(s.lookYaw).toBeCloseTo(moved * MOUSE_RAD_PER_PX);
        expect(s.action).toBe(action);
        setLock(null);
        input.dispose();
      }
    });

    it("Resume learns of a refusal like a press does, and another pointer's cancel leaves the drag alone", async () => {
      const { at, input } = refusing();
      input.lock();
      await Promise.resolve();
      await Promise.resolve();
      expect(input.mouseLook).toBe("drag");
      at("pointerdown", 0);
      window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 2, pointerType: "touch" }));
      at("pointermove", 60);
      expect(input.read().lookYaw).toBeCloseTo(60 * MOUSE_RAD_PER_PX);
    });

    it("a lock the browser takes back at once counts as refused; a kept one does not", () => {
      const { canvas, input } = refusing();
      const setLock = lockedTo(canvas);
      const change = () => document.dispatchEvent(new Event("pointerlockchange"));
      const now = vi.spyOn(performance, "now").mockReturnValue(1000);
      change();
      expect(input.mouseLook).toBe("locked");
      now.mockReturnValue(1100);
      setLock(null);
      change();
      expect(input.mouseLook).toBe("drag");
      setLock(canvas);
      change();
      now.mockReturnValue(5000);
      setLock(null);
      change();
      expect(input.mouseLook).toBe("click");
    });
  });
});
