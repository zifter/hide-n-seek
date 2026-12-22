// @vitest-environment happy-dom
// Desktop mouse (fix-desktop-mouse): the game view takes the pointer on pointerdown, which still
// arrives when another layer cancelled it (a cancelled pointerdown suppresses mousedown).
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopInput } from "../../src/client/input/input";

/** happy-dom has no pointer lock: a settable stand-in for document.pointerLockElement. */
function lockedTo(el: Element | null): (el: Element | null) => void {
  let current = el;
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => current });
  return (next) => (current = next);
}

function pointer(target: EventTarget, init: { pointerType: string; button?: number }): PointerEvent {
  const e = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: init.button ?? 0, pointerType: init.pointerType });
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
});
