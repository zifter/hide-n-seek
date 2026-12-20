// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CheeseHold } from "../../src/client/input/cheese";
import { consume, newInput, type InputState } from "../../src/client/input/state";
import { TouchInput } from "../../src/client/input/touch";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "../../src/client/settings";

let input: InputState;
let touch: TouchInput;
let settings: Settings;

function ptr(type: string, id: number, x: number, y: number, target: Element = touch.el) {
  const e = new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
}
const btn = (act: string) => touch.el.querySelector(`[data-act="${act}"]`)!;

beforeEach(() => {
  document.body.innerHTML = "";
  Object.defineProperty(window, "innerWidth", { value: 1000, configurable: true });
  input = newInput();
  settings = { ...DEFAULT_SETTINGS };
  touch = new TouchInput(document.body, input, () => settings, window);
  touch.setRole("hider");
});
afterEach(() => touch.destroy());

describe("touch input layer", () => {
  it("a cancelled joystick drag stops movement and recenters", () => {
    ptr("pointerdown", 1, 100, 400);
    ptr("pointermove", 1, 160, 400);
    expect(input.moveX).toBeCloseTo(1);
    ptr("pointercancel", 1, 160, 400);
    expect(input.moveX).toBe(0);
    expect(input.moveZ).toBe(0);
  });

  it("joystick and look are tracked separately at the same time", () => {
    ptr("pointerdown", 1, 100, 400);
    ptr("pointerdown", 2, 800, 300);
    ptr("pointermove", 1, 100, 344);
    ptr("pointermove", 2, 850, 300);
    expect(input.moveZ).toBeCloseTo(-1);
    expect(input.moveX).toBeCloseTo(0);
    const c = consume(input);
    expect(c.lookYaw).toBeLessThan(0);
    ptr("pointerup", 2, 850, 300);
    expect(input.moveZ).toBeCloseTo(-1); // joystick still held
  });

  it("a hidden page clears held buttons", () => {
    ptr("pointerdown", 3, 0, 0, btn("jump"));
    expect(input.jump).toBe(true);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(input.jump).toBe(false);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("window blur and pagehide release everything (ghost holding Down)", () => {
    touch.setRole("ghost");
    ptr("pointerdown", 4, 0, 0, btn("down"));
    expect(input.down).toBe(true);
    window.dispatchEvent(new Event("pagehide"));
    expect(input.down).toBe(false);
    ptr("pointerdown", 5, 0, 0, btn("up"));
    window.dispatchEvent(new Event("blur"));
    expect(input.up).toBe(false);
  });

  it("holding the net button gives one swing", () => {
    touch.setRole("seeker");
    ptr("pointerdown", 6, 0, 0, btn("net"));
    for (let i = 0; i < 5; i++) ptr("pointermove", 6, 1, 1, btn("net"));
    const e = consume(input).edges;
    expect([...e]).toEqual(["net"]);
    expect(consume(input).edges.size).toBe(0);
    ptr("pointerup", 6, 1, 1, btn("net"));
    expect(consume(input).edges.size).toBe(0);
  });

  it("there is no crouch button for any role, and the setting is gone (remove-crouch)", () => {
    for (const role of ["seeker", "hider", "ghost", "spectator", "none"] as const) {
      touch.setRole(role);
      expect(touch.el.querySelector('[data-act="crouch"]')).toBeNull();
    }
    touch.setRole("hider");
    const shown = [...touch.el.querySelectorAll<HTMLElement>(".tbtn")].filter((b) => !b.hidden).map((b) => b.dataset.act).sort();
    expect(shown).toEqual(["cheese", "jump", "pause", "transform"]);
    touch.setRole("seeker");
    expect([...touch.el.querySelectorAll<HTMLElement>(".tbtn")].filter((b) => !b.hidden).map((b) => b.dataset.act).sort()).toEqual(["jump", "net", "pause"]);
    expect("crouch" in input).toBe(false);
    expect("toggleCrouch" in DEFAULT_SETTINGS).toBe(false);
    const legacy = { getItem: () => JSON.stringify({ invertY: true, toggleCrouch: true }) };
    const loaded = loadSettings(legacy);
    expect(loaded.invertY).toBe(true);
    expect("toggleCrouch" in loaded).toBe(false);
  });

  it("a swipe on the item button never uses an item; a tap does", () => {
    touch.setRole("seeker");
    touch.setItemVisible(true);
    ptr("pointerdown", 9, 500, 500, btn("item"));
    ptr("pointermove", 9, 560, 505, btn("item"));
    ptr("pointerup", 9, 560, 505, btn("item"));
    const c = consume(input);
    expect(c.edges.has("itemUse")).toBe(false);
    expect(c.itemSelect).toBe(1);
    ptr("pointerdown", 10, 500, 500, btn("item"));
    ptr("pointerup", 10, 503, 501, btn("item"));
    expect(consume(input).edges.has("itemUse")).toBe(true);
    ptr("pointerdown", 11, 500, 500, btn("item"));
    ptr("pointermove", 11, 440, 500, btn("item"));
    ptr("pointercancel", 11, 440, 500, btn("item"));
    expect(consume(input).edges.has("itemUse")).toBe(false);
  });

  it("buttons are shown per role", () => {
    touch.setRole("ghost");
    expect((btn("prank") as HTMLElement).hidden).toBe(false);
    expect((btn("net") as HTMLElement).hidden).toBe(true);
  });
});

describe("cheese button", () => {
  it("releasing before 1 s cancels the take and never drops", () => {
    const c = new CheeseHold();
    expect(c.press(0, false, "cheese1")).toEqual({ t: "takeStart", piece: "cheese1" });
    expect(c.update(500, true, false)).toBeNull();
    expect(c.release()).toEqual({ t: "takeCancel" });
    expect(c.update(1500, false, false)).toBeNull();
  });

  it("holding 1 s commits; a tap while carrying drops", () => {
    const c = new CheeseHold();
    c.press(0, false, "cheese1");
    expect(c.update(1100, true, false)).toEqual({ t: "takeCommit" });
    expect(c.press(2000, true, null)).toEqual({ t: "dropCheese" });
  });

  it("a cancelled touch cancels a take in progress", () => {
    const c = new CheeseHold();
    c.press(0, false, "cheese1");
    // A cancelled touch releases the held cheese input: update sees held = false.
    ptr("pointerdown", 12, 0, 0, btn("cheese"));
    expect(input.cheese).toBe(true);
    ptr("pointercancel", 12, 0, 0, btn("cheese"));
    expect(input.cheese).toBe(false);
    expect(c.update(400, input.cheese, false)).toEqual({ t: "takeCancel" });
  });
});

describe("settings", () => {
  it("are kept between visits", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveSettings({ ...DEFAULT_SETTINGS, mouseSensitivity: 1.7, invertY: true }, store);
    expect(loadSettings(store)).toMatchObject({ mouseSensitivity: 1.7, invertY: true, touchSensitivity: 1 });
    m.set("nooks:settings", "{bad json");
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("review regressions", () => {
  it("a swipe that returns to its start before release is still a swipe, never a use", () => {
    touch.setRole("seeker");
    touch.setItemVisible(true);
    ptr("pointerdown", 20, 500, 500, btn("item"));
    ptr("pointermove", 20, 545, 500, btn("item"));
    ptr("pointermove", 20, 502, 500, btn("item"));
    ptr("pointerup", 20, 502, 500, btn("item"));
    const c = consume(input);
    expect(c.edges.has("itemUse")).toBe(false);
    expect(c.itemSelect).toBe(1);
  });

  it("repeated role and visibility updates keep held touches (room updates must not cancel input)", () => {
    touch.setRole("hider");
    touch.setVisible(true);
    ptr("pointerdown", 21, 100, 400);
    ptr("pointermove", 21, 160, 400);
    ptr("pointerdown", 22, 0, 0, btn("jump"));
    for (let i = 0; i < 5; i++) {
      touch.setRole("hider");
      touch.setVisible(true);
    }
    expect(input.moveX).toBeCloseTo(1);
    expect(input.jump).toBe(true);
    touch.setRole("ghost"); // a real role change resets
    expect(input.moveX).toBe(0);
  });

  it("keyboard: setting the same role again keeps held keys", async () => {
    const { KeyboardInput } = await import("../../src/client/input/keyboard");
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const kb = new KeyboardInput(canvas, input, () => settings, window);
    kb.setRole("hider");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
    expect(input.moveZ).toBe(-1);
    kb.setRole("hider");
    expect(input.moveZ).toBe(-1);
    kb.setRole("ghost");
    expect(input.moveZ).toBe(0);
    kb.destroy();
  });
});

describe("re-review regressions", () => {
  it("a swipe with no pointermove events (only down and up) switches items and never uses one", () => {
    touch.setRole("seeker");
    touch.setItemVisible(true);
    ptr("pointerdown", 30, 500, 500, btn("item"));
    ptr("pointerup", 30, 440, 500, btn("item"));
    const c = consume(input);
    expect(c.edges.has("itemUse")).toBe(false);
    expect(c.itemSelect).toBe(-1);
  });
});
