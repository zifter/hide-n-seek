// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { TURN_HOLD_MS } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import { setLang } from "../../src/client/ui/i18n";
import { DISGUISE } from "../../src/shared/constants";

function layer() {
  const root = document.createElement("div");
  document.body.append(root);
  const t = new TouchInput(root);
  Object.defineProperty(t.el, "clientWidth", { value: 800 });
  t.setRole("hider", true, true);
  const ev = (type: string, id: number, x: number, y: number, target: Element = t.el) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: "mouse" }));
  return { t, ev };
}

describe("touch layer", () => {
  it("a cancelled touch lets go of every finger and pending look", () => {
    const { t, ev } = layer();
    ev("pointerdown", 1, 100, 300);
    ev("pointermove", 1, 100, 240);
    ev("pointerdown", 2, 600, 200);
    ev("pointermove", 2, 640, 200);
    ev("pointercancel", 2, 640, 200);
    const s = t.read();
    expect(s.moveZ).toBe(0);
    expect(s.lookYaw).toBe(0);
  });

  it("reads nothing while the view is not playable, but pause still works", () => {
    const { t, ev } = layer();
    let paused = 0;
    t.onPause = () => paused++;
    t.setRole("seeker", true, false);
    ev("pointerdown", 1, 100, 300);
    ev("pointermove", 1, 100, 240);
    expect(t.read().moveZ).toBe(0);
    const pause = t.el.querySelector<HTMLButtonElement>(".tbtn-pause")!;
    expect(pause.hidden).toBe(false);
    expect(t.el.querySelector<HTMLButtonElement>(".tbtn-net")!.hidden).toBe(true);
    pause.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(paused).toBe(1);
  });

  it("a thumb put down before the controls come steers from then on", () => {
    const { t, ev } = layer();
    t.setRole("seeker", true, false);
    ev("pointerdown", 1, 100, 300);
    ev("pointermove", 1, 100, 240);
    ev("pointerdown", 2, 600, 200);
    ev("pointermove", 2, 640, 200);
    expect(t.read()).toMatchObject({ moveZ: 0, lookYaw: 0 });
    t.setRole("seeker", true, true);
    expect(t.read()).toMatchObject({ moveZ: 1, lookYaw: 0 });
    expect(t.el.querySelector<HTMLElement>(".joy-knob")!.style.transform).toContain("-52");
    ev("pointermove", 2, 650, 200);
    expect(t.read().lookYaw).toBeGreaterThan(0);
    ev("pointerup", 1, 100, 240);
    expect(t.read().moveZ).toBe(0);
  });

  it("at a light cord the cat gets a button for it, and the mouse's cheese button pulls it", () => {
    setLang("en", null);
    const { t, ev } = layer();
    const [cheese, lamp] = ["cheese", "lamp"].map((s) => t.el.querySelector<HTMLButtonElement>(`.tbtn-${s}`)!) as [HTMLButtonElement, HTMLButtonElement];
    t.setCheese(false, 0, false, "off");
    t.setRole("hider", true, true);
    expect([lamp.hidden, cheese.classList.contains("disabled"), cheese.getAttribute("aria-label")]).toEqual([true, false, "Lights out"]);
    ev("pointerdown", 3, 700, 200, cheese);
    expect(t.read().use).toBe(true);
    expect(t.read()).toMatchObject({ use: false, take: true });
    ev("pointerup", 3, 700, 200, cheese);
    t.setRole("seeker", true, true);
    expect(lamp.hidden).toBe(false);
    ev("pointerdown", 4, 700, 200, lamp);
    // It never swings the net.
    expect(t.read()).toMatchObject({ use: true, action: false, take: false });
    // Gone in the same frame, and it lets nothing happen after that.
    t.setCheese(false, 0, false, null);
    expect(lamp.hidden).toBe(true);
    t.setRole("seeker", true, true);
    expect(lamp.hidden).toBe(true);
    expect(cheese.getAttribute("aria-label")).toBe("Cheese");
  });

  it("the cat's item button uses on a tap, chooses on a swipe, and is there only with an item", () => {
    setLang("en", null);
    const { t, ev } = layer();
    const item = t.el.querySelector<HTMLButtonElement>(".tbtn-item")!;
    t.setRole("seeker", true, true);
    expect(item.hidden).toBe(true);
    t.setItem({ icon: "trap", label: "item.mousetrap", left: 2, other: "netgun" });
    expect([item.hidden, item.textContent, item.dataset.left]).toEqual([false, "Mousetrap", "×2"]);
    // Nothing is used while the finger is down: it may become a swipe.
    ev("pointerdown", 1, 700, 200, item);
    expect(t.read().item).toBe(false);
    ev("pointermove", 1, 705, 203, item);
    ev("pointerup", 1, 705, 203, item);
    expect(t.read()).toMatchObject({ item: true, cycle: 0 });
    expect(t.read().item).toBe(false);
    ev("pointerdown", 2, 700, 200, item);
    ev("pointermove", 2, 670, 200, item);
    ev("pointermove", 2, 600, 200, item);
    ev("pointerup", 2, 600, 200, item);
    expect(t.read()).toMatchObject({ item: false, cycle: -1, lookYaw: 0 });
    expect(t.read().cycle).toBe(0);
    // A quick one: only its end is far enough.
    ev("pointerdown", 4, 700, 200, item);
    ev("pointermove", 4, 715, 200, item);
    ev("pointerup", 4, 740, 200, item);
    expect(t.read()).toMatchObject({ item: false, cycle: 1 });
    // A cancelled touch uses nothing.
    ev("pointerdown", 3, 700, 200, item);
    ev("pointercancel", 3, 700, 200, item);
    expect(t.read().item).toBe(false);
    t.setItem(null);
    expect(item.hidden).toBe(true);
    t.setRole("hider", true, true);
    t.setItem({ icon: "popper", label: "item.popper", left: 1, other: null });
    expect(item.hidden).toBe(true);
  });

  it("two turn buttons show only while I am an object, and turn while they are held", () => {
    const { t, ev } = layer();
    const [left, right] = ["Left", "Right"].map((s) => t.el.querySelector<HTMLButtonElement>(`.tbtn-turn${s}`)!) as [HTMLButtonElement, HTMLButtonElement];
    expect([left.hidden, right.hidden]).toEqual([true, true]);
    t.setMask(true, 1, true, 45);
    t.setRole("hider", true, true);
    expect([left.hidden, right.hidden]).toEqual([false, false]);
    vi.useFakeTimers({ toFake: ["performance"] });
    // A tap shorter than a frame is a step.
    ev("pointerdown", 1, 700, 300, right);
    ev("pointerup", 1, 700, 300, right);
    expect(t.read()).toMatchObject({ turn: 0, turnBy: DISGUISE.turnNotch });
    ev("pointerdown", 1, 700, 300, right);
    expect(t.read()).toMatchObject({ turn: 0, turnBy: DISGUISE.turnNotch });
    vi.advanceTimersByTime(TURN_HOLD_MS + 1);
    expect([t.read(), t.read()]).toMatchObject([{ turn: 1, turnBy: 0 }, { turn: 1, turnBy: 0 }]);
    // The other thumb still walks, and the view does not move.
    ev("pointerdown", 2, 100, 300);
    ev("pointermove", 2, 100, 240);
    const s = t.read();
    expect([s.turn, s.moveZ > 0, s.lookYaw]).toEqual([1, true, 0]);
    ev("pointerup", 1, 700, 300, right);
    expect(t.read().turn).toBe(0);
    ev("pointerdown", 3, 650, 300, left);
    expect(t.read().turnBy).toBe(-DISGUISE.turnNotch);
    vi.advanceTimersByTime(TURN_HOLD_MS + 1);
    expect(t.read().turn).toBe(-1);
    vi.useRealTimers();
    t.setMask(false, 1, true, 0);
    t.setRole("hider", true, true);
    expect(left.hidden).toBe(true);
  });

  it("keyboard activation jumps, and labels follow the language", () => {
    const { t } = layer();
    t.el.querySelector<HTMLButtonElement>(".tbtn-jump")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(t.read().jump).toBe(true);
    setLang("ru", null);
    expect(t.el.querySelector(".tbtn-jump")!.getAttribute("aria-label")).toBe("Прыжок");
    setLang("en", null);
    expect(t.el.querySelector(".tbtn-jump .tlabel")!.textContent).toBe("Jump");
  });
});

describe("touch layer, re-review of PR #39", () => {
  it("a held Up ends with its own key even after focus moved, and on focus loss", () => {
    const { t } = layer();
    t.setRole("ghost", true, true);
    const up = t.el.querySelector<HTMLButtonElement>(".tbtn-up")!;
    const down = t.el.querySelector<HTMLButtonElement>(".tbtn-down")!;
    up.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(t.read().up).toBe(true);
    down.focus();
    window.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
    expect(t.read().up).toBe(false);
    up.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    t.el.dispatchEvent(new FocusEvent("focusout"));
    expect(t.read().up).toBe(false);
  });

  it("a click-only Up gives a short climb", () => {
    const { t } = layer();
    t.setRole("ghost", true, true);
    t.el.querySelector<HTMLButtonElement>(".tbtn-up")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(t.read().up).toBe(true);
  });
});

describe("the disguise button", () => {
  it("is there for a mouse only, asks once per press, and turns into the way back with its seconds", () => {
    const { t, ev } = layer();
    const b = t.el.querySelector<HTMLButtonElement>(".tbtn-transform")!;
    expect(b.hidden).toBe(false);
    ev("pointerdown", 1, 700, 300, b);
    expect(t.read().mask).toBe(true);
    expect(t.read().mask).toBe(false);
    ev("pointerup", 1, 700, 300, b);
    t.setMask(true, 0.5, true, 22);
    expect(b.getAttribute("aria-label")).toBe("Unmask");
    expect(b.querySelector(".tlabel")!.textContent).toBe("Unmask 22");
    expect(b.classList.contains("active")).toBe(true);
    t.setMask(false, 0.2, false, 48);
    expect(b.querySelector(".tlabel")!.textContent).toBe("Mask 48");
    expect(b.classList.contains("disabled")).toBe(true);
    t.setMask(false, 1, true, 0);
    expect(b.querySelector(".tlabel")!.textContent).toBe("Mask");
    t.setRole("seeker", true, true);
    expect(b.hidden).toBe(true);
  });
});
