// @vitest-environment happy-dom
// The desktop mouse over whole rounds (keep-the-mouse): the real session and the real input against a
// browser with Chrome's rules for pointer lock. Moving the mouse has to turn the view in every state
// that is played, without a press wherever the browser allows it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App, type AppDeps } from "../../src/client/app";
import { ANSWER_MS, ASK_AGAIN_MS, DesktopInput } from "../../src/client/input/input";
import { ROUND } from "../../src/shared/constants";
import type { Role, RoomView, ServerMsg } from "../../src/shared/protocol";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

/** Chrome: a lock needs a gesture of the last 5 s, unless the page itself let go of the last one; none for 1.25 s after the player's Esc. */
class Browser {
  held: Element | null = null;
  private gestureAt = -Infinity;
  private byPage = false;
  private escAt = -Infinity;
  asked = 0;
  /** How long an answer takes, ms; 0: at once, Infinity: it never comes. */
  delay = 0;
  private waiting = false;
  /** As Chrome really refuses: the promise after `delay`, and the event about it so much later still, ms. */
  lateError = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => this.held });
    Object.defineProperty(navigator, "userActivation", { configurable: true, value: { get isActive() { return false; } } });
    document.exitPointerLock = () => this.let(true);
    canvas.requestPointerLock = (() => {
      this.asked++;
      const now = performance.now();
      if (this.waiting) {
        // A second request beside the first: refused, and a change is reported though nothing was held.
        document.dispatchEvent(new Event("pointerlockchange"));
        return Promise.reject(new DOMException("pending", "InvalidStateError"));
      }
      if (now - this.escAt < 1250 || (!this.byPage && now - this.gestureAt > 5000)) {
        if (this.lateError) {
          this.waiting = true;
          return new Promise((_, no) => {
            setTimeout(() => {
              this.waiting = false;
              no(new DOMException("no", "NotAllowedError"));
              setTimeout(() => document.dispatchEvent(new Event("pointerlockerror")), this.lateError);
            }, this.delay);
          });
        }
        document.dispatchEvent(new Event("pointerlockerror"));
        return Promise.reject(new DOMException("no", "NotAllowedError"));
      }
      const grant = () => {
        this.waiting = false;
        this.held = canvas;
        document.dispatchEvent(new Event("pointerlockchange"));
      };
      if (!this.delay) return grant(), Promise.resolve();
      if (this.delay === Infinity) return new Promise(() => {});
      this.waiting = true;
      return new Promise<void>((r) => setTimeout(() => (grant(), r()), this.delay));
    }) as never;
  }
  private let(byPage: boolean): void {
    if (!this.held) return;
    this.held = null;
    this.byPage = byPage;
    document.dispatchEvent(new Event("pointerlockchange"));
  }
  /** The browser takes this Esc for itself. */
  esc(): void {
    this.escAt = performance.now();
    this.let(false);
  }
  /** Another tab or window. */
  leave(): void {
    this.let(false);
    window.dispatchEvent(new Event("blur"));
  }
  press(target: Element = this.canvas, pointerType = "mouse"): void {
    this.gestureAt = performance.now();
    for (const type of ["pointerdown", "pointerup"]) target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, pointerType, bubbles: true, cancelable: true }));
    if (target instanceof HTMLButtonElement) target.click();
  }
  key(code: string, target: EventTarget = document.body): void {
    if (code !== "Escape") this.gestureAt = performance.now();
    target.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
  }
}

let h: Harness | null = null;
let input: DesktopInput;
let chrome: Browser;
let e: RoomEngine;
let me: string;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.advanceTimersByTime(60_000);
});
afterEach(() => {
  h?.dispose();
  h = null;
  input?.dispose();
  document.body.replaceChildren();
  vi.useRealTimers();
});

function start(role: "hider" | "seeker", wallet = 0, over: { readonly touch?: boolean } = {}, economy = true): void {
  e = newRoom({ role: role === "seeker" ? "seeker" : "mouse", bots: 1, difficulty: "easy" }, economy);
  me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
  e.player(me)!.wallet = wallet;
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  chrome = new Browser(canvas);
  input = new DesktopInput(canvas);
  h = startSession({ input, mouseLook: () => input.mouseLook, lockMouse: (byItself) => (byItself ? input.takeBack() : input.lock()) });
  // Kept as a getter: it changes while the session runs.
  Object.defineProperties(h.session["ctx"], Object.getOwnPropertyDescriptors(over));
  const { session } = h;
  input.wanted = () => session.wantsMouse;
  e["sendRoom"](T0);
  h.deliver(e, "c1");
  frame();
}
function frame(ms = 16): void {
  h!.scene.getEngine().getDeltaTime = () => ms;
  h!.frame();
}
const wait = (ms: number) => vi.advanceTimersByTime(ms);
/** The same where the browser answers through promises. */
const settle = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Whether moving the mouse, no button down, turns the view. */
function looks(): boolean {
  frame();
  const before = h!.session["local"]!.yaw;
  window.dispatchEvent(new MouseEvent("mousemove", { movementX: 100 } as MouseEventInit));
  frame();
  return h!.session["local"]!.yaw !== before;
}
const paused = () => !h!.session["pauseRoot"].hidden;
const resume = () => chrome.press(document.querySelector(".pause .primary.big")!);
/** The room as it is with me in another role. */
function become(role: Role): void {
  const room: RoomView = structuredClone(e.view());
  room.players.find((p) => p.id === me)!.role = role;
  h!.receive({ t: "room", now: T0 + ROUND.hidingMs, room } as ServerMsg);
  frame();
}
function go(): void {
  e.advance(T0 + ROUND.hidingMs);
  h!.deliver(e, "c1");
}
function nextRound(): void {
  const end = T0 + ROUND.hidingMs + e.state.seekingMs;
  e.advance(end);
  h!.deliver(e, "c1");
  expect(chrome.held).toBeNull();
  wait(10_000);
  e.message(me, { t: "start" }, end + 10_000);
  e.advance(end + 20_000);
  h!.deliver(e, "c1");
  expect([e.state.phase, e.state.round]).toEqual(["hiding", 2]);
  frame();
}

describe("the mouse over whole rounds", () => {
  it("a mouse looks around in the second round without another press", () => {
    start("hider");
    expect(input.mouseLook).toBe("click");
    chrome.press();
    expect(looks()).toBe(true);
    go();
    expect(looks()).toBe(true);
    nextRound();
    expect(looks()).toBe(true);
  });

  it("the cat gets the mouse at Go, or with its first key when the last press is long ago", () => {
    start("seeker", 9);
    chrome.press(document.querySelector(".hiding-block")!);
    wait(20_000);
    chrome.key("KeyW");
    expect(chrome.held).toBeNull();
    wait(10_000);
    go();
    expect(looks()).toBe(false);
    // The hint still asks for a press, which gets the lock.
    expect(input.mouseLook).toBe("click");
    chrome.key("KeyW");
    expect(looks()).toBe(true);
    expect(paused()).toBe(false);
  });

  it("the cage, being freed and the ghost keep the mouse, and Resume brings it back in each", () => {
    start("hider");
    chrome.press();
    go();
    for (const role of ["caged", "hider", "ghost"] as const) {
      become(role);
      expect([role, looks()]).toEqual([role, true]);
      wait(1000);
      chrome.esc();
      expect([role, paused()]).toEqual([role, true]);
      wait(3000);
      resume();
      expect([role, paused(), looks()]).toEqual([role, false, true]);
    }
  });

  it("Resume right after Esc gets the mouse as soon as the browser gives it", () => {
    start("hider");
    chrome.press();
    wait(1000);
    chrome.esc();
    wait(300);
    resume();
    expect(looks()).toBe(false);
    wait(ASK_AGAIN_MS);
    expect(looks()).toBe(true);
    expect(input.mouseLook).toBe("locked");
  });

  it("Esc out of the pause is no gesture: the next key or press brings the mouse", () => {
    for (const act of [() => chrome.key("KeyD"), () => chrome.press()]) {
      start("hider");
      chrome.press();
      wait(1000);
      chrome.esc();
      wait(9000);
      chrome.key("Escape");
      expect(paused()).toBe(false);
      wait(ASK_AGAIN_MS + 1);
      expect([looks(), input.mouseLook]).toEqual([false, "click"]);
      act();
      expect(looks()).toBe(true);
      h!.dispose();
      input.dispose();
      document.body.replaceChildren();
    }
  });

  it("a lock that was won ends the old retry, and the next Resume gets its own", async () => {
    for (const late of [false, true]) {
      start("hider");
      if (late) [chrome.delay, chrome.lateError] = [5, 16];
      chrome.press();
      await settle(1000);
      chrome.esc();
      await settle(9000);
      chrome.key("Escape");
      await settle(150);
      expect(chrome.held).toBeNull();
      chrome.key("KeyW");
      await settle(600);
      expect([late, chrome.held]).toEqual([late, chrome.canvas]);
      chrome.esc();
      await settle(150);
      resume();
      await settle(ASK_AGAIN_MS + 50);
      expect([late, paused(), looks()]).toEqual([late, false, true]);
      h!.dispose();
      input.dispose();
      document.body.replaceChildren();
    }
  });

  it("the late event about a refusal does not undo the lock that was won after it", async () => {
    start("hider");
    [chrome.delay, chrome.lateError] = [5, 30];
    chrome.press();
    await settle(1000);
    chrome.esc();
    await settle(1245);
    resume();
    // Refused at 1250; the key right after it is granted before the event comes.
    await settle(6);
    expect(chrome.held).toBeNull();
    chrome.press();
    // Now the event is there, and nobody asks any more.
    await settle(1000);
    expect([looks(), input["againTimer"]]).toEqual([true, 0]);
    chrome.leave();
    expect(input.mouseLook).toBe("click");
  });

  it("a key pressed while the game waits to ask again is not lost", () => {
    start("hider");
    chrome.press();
    wait(1000);
    chrome.leave();
    wait(9000);
    // Too long after a gesture: the press on Resume does not count for this browser, nor does the retry.
    h!.session["resume"]();
    wait(ASK_AGAIN_MS + 1);
    expect([looks(), input.mouseLook]).toEqual([false, "drag"]);
    chrome.key("KeyW");
    wait(ASK_AGAIN_MS + 1);
    expect(looks()).toBe(true);
  });

  it("a lock taken back at once is asked for once more", () => {
    start("hider");
    chrome.press();
    wait(100);
    chrome.leave();
    expect(paused()).toBe(false);
    wait(ASK_AGAIN_MS + 1);
    expect(looks()).toBe(true);
  });

  it("whatever the order of Esc, Resume, keys and presses, the last gesture brings the mouse", async () => {
    let seed = 7;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    start("hider");
    for (let run = 0; run < 400; run++) {
      [chrome.delay, chrome.lateError] = [[0, 0], [5, 16], [40, 16], [5, 300]][pick(4)]! as [number, number];
      const steps: string[] = [`${chrome.delay}/${chrome.lateError}`];
      const act = async (kind: number) => {
        if (kind === 0) steps.push("esc"), chrome.held ? chrome.esc() : chrome.key("Escape");
        else if (kind === 1) steps.push("key"), chrome.key("KeyW");
        else if (paused()) steps.push("resume"), resume();
        else steps.push("press"), chrome.press();
        const ms = [0, 10, 60, 150, 350, 600, 1300, 9000][pick(8)]!;
        steps.push(String(ms));
        await settle(ms);
      };
      for (let i = 2 + pick(6); i > 0; i--) await act(pick(3));
      if (paused()) await act(2);
      if (!paused()) await act(1 + pick(2));
      await settle(2 * ASK_AGAIN_MS + 200);
      if (!paused()) expect(chrome.held, `${run}: ${steps.join(" ")}`).toBe(chrome.canvas);
    }
  });

  it("another tab opens the pause, and Resume brings the mouse back", () => {
    start("hider");
    chrome.press();
    wait(1000);
    chrome.leave();
    expect(paused()).toBe(true);
    wait(9000);
    resume();
    expect(looks()).toBe(true);
  });

  it("nothing takes the mouse in the pause, in the dark of the cat, or in the results", () => {
    start("seeker", 9);
    for (const code of ["KeyW", "Space"]) chrome.key(code);
    expect(chrome.asked).toBe(0);
    go();
    chrome.press();
    wait(1000);
    h!.session["togglePause"]();
    chrome.key("KeyW");
    expect(chrome.held).toBeNull();
    resume();
    expect(chrome.held).not.toBeNull();
    e.advance(T0 + ROUND.hidingMs + e.state.seekingMs);
    h!.deliver(e, "c1");
    chrome.key("KeyW");
    wait(5000);
    expect(chrome.held).toBeNull();
  });

  it("Resume in the dark leaves the pointer free until Go, also in a room without the shop", () => {
    start("seeker", 0, {}, false);
    expect(document.querySelector<HTMLElement>(".hiding-shop")!.hidden).toBe(true);
    h!.session["togglePause"]();
    resume();
    expect([paused(), chrome.asked]).toEqual([false, 0]);
    h!.session["lockedAt"] = 0;
    go();
    expect(looks()).toBe(true);
  });

  it("two keys together, or Go and a press, are one request, and the pause stays shut", () => {
    start("hider");
    chrome.delay = 50;
    chrome.key("KeyW");
    chrome.key("KeyD");
    chrome.press();
    expect([chrome.asked, paused()]).toEqual([1, false]);
    wait(60);
    expect([chrome.asked, paused(), looks()]).toEqual([1, false, true]);
    h!.dispose();
    input.dispose();
    document.body.replaceChildren();

    start("seeker", 9);
    chrome.delay = 50;
    h!.session["lockedAt"] = 0;
    chrome.press(document.querySelector(".hiding-block")!);
    go();
    chrome.press();
    chrome.key("KeyW");
    expect([chrome.asked, paused()]).toEqual([1, false]);
    wait(60);
    expect([chrome.asked, paused(), looks()]).toEqual([1, false, true]);
  });

  it("a change without a lock held opens no pause", () => {
    start("hider");
    document.dispatchEvent(new Event("pointerlockchange"));
    expect(paused()).toBe(false);
  });

  it("a press while the game's own request waits gets its turn when that one is refused", async () => {
    start("hider");
    let refuse = () => {};
    const asks = vi.fn(() => new Promise<void>((_, no) => (refuse = () => no(new DOMException("no gesture", "NotAllowedError")))));
    chrome.canvas.requestPointerLock = asks as never;
    input.takeBack();
    chrome.press();
    expect(asks).toHaveBeenCalledTimes(1);
    refuse();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(asks).toHaveBeenCalledTimes(2);
    // The event about the first one comes later and is not the answer to the second.
    document.dispatchEvent(new Event("pointerlockerror"));
    chrome.key("KeyW");
    expect(asks).toHaveBeenCalledTimes(2);
    expect(input.mouseLook).toBe("click");
  });

  it("a request that is never answered does not hold up the next press for long", () => {
    start("hider");
    chrome.delay = Infinity;
    chrome.key("KeyW");
    chrome.delay = 0;
    chrome.press();
    expect(chrome.asked).toBe(1);
    wait(ANSWER_MS);
    chrome.press();
    expect(looks()).toBe(true);
  });

  it("a lock that comes after the pause has opened is given back", () => {
    start("hider");
    chrome.delay = 50;
    chrome.key("KeyW");
    h!.session["togglePause"]();
    wait(60);
    expect([chrome.asked, chrome.held, paused()]).toEqual([1, null, true]);
    wait(1000);
    resume();
    wait(60);
    expect(looks()).toBe(true);
  });

  it("where the browser takes the lock back at once, keys do not ask every time", () => {
    start("hider");
    chrome.press();
    wait(100);
    chrome.leave();
    expect(input.mouseLook).toBe("drag");
    for (const code of ["KeyW", "KeyD", "KeyS"]) chrome.key(code);
    expect(chrome.asked).toBe(1);
    wait(ASK_AGAIN_MS + 1);
    chrome.key("KeyW");
    expect(chrome.asked).toBe(2);
  });

  it("clicks beside the shop are kept from the game view as soon as the mouse is back from touch", () => {
    let touch = true;
    start("seeker", 9, { get touch() { return touch; } });
    const block = document.querySelector<HTMLElement>(".hiding-block")!;
    expect(block.hidden).toBe(true);
    touch = false;
    h!.session.touchChanged();
    expect(block.hidden).toBe(false);
  });

  it("a shop button that keeps the focus does not swallow the keys that move", () => {
    start("seeker", 9);
    const buy = document.querySelector<HTMLButtonElement>(".hiding-shop button.price")!;
    chrome.key("Space", buy);
    chrome.key("KeyW", buy);
    expect(input.read()).toMatchObject({ jump: false, moveZ: 1 });
  });
});

describe("a finger on a computer with a mouse", () => {
  const app = (touchForced: boolean) => {
    const lockMouse = vi.fn();
    const root = document.createElement("div");
    document.body.append(root);
    const a = new App({ root, lockMouse, touch: touchForced, touchForced } as unknown as AppDeps);
    const touchChanged = vi.fn();
    a.session = { wantsMouse: true, touchChanged } as never;
    const press = (pointerType: string, target: Element = root) => target.dispatchEvent(new PointerEvent("pointerdown", { pointerType, bubbles: true }));
    return { a, lockMouse, touchChanged, press, root };
  };

  it("the touch controls go with the next press of the mouse, which takes the pointer", () => {
    const { a, lockMouse, touchChanged, press, root } = app(false);
    press("touch");
    expect(a.touchMode).toBe(true);
    expect(lockMouse).not.toHaveBeenCalled();
    press("mouse");
    expect([a.touchMode, lockMouse.mock.calls.length]).toEqual([false, 1]);
    // The session hears of both changes.
    expect(touchChanged).toHaveBeenCalledTimes(2);
    // A press on a button (pause) is for the button.
    press("touch");
    const button = document.createElement("button");
    root.append(button);
    press("mouse", button);
    expect([a.touchMode, lockMouse.mock.calls.length]).toEqual([false, 1]);
  });

  it("?touch=1 keeps them for the mouse", () => {
    const { a, press } = app(true);
    press("mouse");
    expect(a.touchMode).toBe(true);
  });
});
