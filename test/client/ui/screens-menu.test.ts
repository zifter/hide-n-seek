// @vitest-environment happy-dom
// Title, «Играть с друзьями» and settings (redesign-game-ui 2.2, 2.3, 2.7).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { DEFAULT_SETTINGS, type Settings } from "../../../src/client/settings";
import { initDebug } from "../../../src/client/ui/debug";
import { reducedMotion, setReduceMotion } from "../../../src/client/ui/motion";
import { codeFromText, friendsScreen } from "../../../src/client/ui/screens/friends";
import { settingsSheet } from "../../../src/client/ui/screens/settings";
import { titleScreen } from "../../../src/client/ui/screens/title";

const mem = { getItem: () => null, setItem: () => {} };
const mount = (s: { el: HTMLElement; enter?: () => void }) => {
  document.body.append(s.el);
  s.enter?.();
  return s.el;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
beforeEach(() => {
  document.body.innerHTML = "";
  setLang("ru", mem);
});
afterEach(() => setReduceMotion("system"));

describe("title (D4.2)", () => {
  it.each(["ru", "en"] as const)("shows both shows in %s when bots exist", (lang) => {
    setLang(lang, mem);
    const el = mount(titleScreen({ friends: vi.fn(), solo: vi.fn(), settings: vi.fn() }));
    const buttons = [...el.querySelectorAll(".title-actions button")].map((b) => b.textContent);
    expect(buttons).toEqual(lang === "ru" ? ["Играть с друзьями", "Тренировка с ботами"] : ["Play with friends", "Practice with bots"]);
    expect(el.querySelector(".wordmark")!.textContent).toBe(lang === "ru" ? "Норки" : "Nooks");
  });

  it("hides solo without bots and opens settings from the foot", () => {
    const settings = vi.fn();
    const el = mount(titleScreen({ friends: vi.fn(), settings }));
    expect(el.querySelectorAll(".title-actions button").length).toBe(1);
    ([...el.querySelectorAll(".title-foot button")].find((b) => b.textContent === "Настройки") as HTMLButtonElement).click();
    expect(settings).toHaveBeenCalled();
  });
});

describe("friends (D4.4)", () => {
  it("extracts codes from codes and links", () => {
    expect(codeFromText(" krqv ")).toBe("KRQV");
    expect(codeFromText("https://nooks.zifter.dev/KRQV")).toBe("KRQV");
    expect(codeFromText("nooks.zifter.dev/krqv/")).toBe("KRQV");
    expect(codeFromText("https://nooks.zifter.dev/KROV")).toBeNull(); // O is not in the alphabet
    expect(codeFromText("hello")).toBeNull();
  });

  it("pasting a link fills all four tiles and enables Join", () => {
    const el = mount(friendsScreen({ create: vi.fn(), join: vi.fn(), back: vi.fn() }));
    const tile = el.querySelector<HTMLInputElement>(".code-cell")!;
    const e = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(e, "clipboardData", { value: { getData: () => "https://nooks.zifter.dev/KRQV" } });
    tile.dispatchEvent(e);
    expect([...el.querySelectorAll<HTMLInputElement>(".code-cell")].map((t) => t.value).join("")).toBe("KRQV");
    expect(el.querySelector<HTMLButtonElement>("form button[type=submit]")!.disabled).toBe(false);
  });

  it("rejects a letter outside the alphabet with a hint", () => {
    const el = mount(friendsScreen({ create: vi.fn(), join: vi.fn(), back: vi.fn() }));
    const tile = el.querySelector<HTMLInputElement>(".code-cell")!;
    tile.value = "O";
    tile.dispatchEvent(new Event("input"));
    expect(el.querySelector(".error")!.textContent).toBe("В коде 4 латинские буквы, без O и I");
    expect(el.querySelector(".code-cell")!.classList.contains("bad")).toBe(true);
  });

  it("shows not found, rate limited and network errors from the handlers", async () => {
    for (const msg of ["Такой студии нет. Проверь код", "Слишком много студий подряд. Попробуй через минуту", "Студия не отвечает. Проверь интернет"]) {
      document.body.innerHTML = "";
      const el = mount(friendsScreen({ create: async () => msg, join: vi.fn(), back: vi.fn() }));
      (el.querySelector("button.primary") as HTMLButtonElement).click();
      await flush();
      expect(el.querySelector(".error")!.textContent).toBe(msg);
    }
  });
});

describe("settings (D4.19)", () => {
  const open = (o: { vibrate?: boolean; touch?: boolean } = {}) => {
    const change = vi.fn<(s: Settings) => void>();
    const close = vi.fn();
    const el = mount(settingsSheet({ ...DEFAULT_SETTINGS }, { change, close }, { touch: false, vibrate: false, ...o }));
    return { el, change, close };
  };

  it("defaults to Auto graphics and applies a change at once", () => {
    const { el, change } = open();
    expect(el.querySelector(".seg button.on")!.textContent).toBe("Авто");
    (el.querySelectorAll(".seg")[0]!.querySelectorAll("button")[3] as HTMLButtonElement).click();
    expect(change.mock.lastCall![0].quality).toBe("high");
  });

  it("hides haptics where the device cannot vibrate, shows it on by default where it can", () => {
    expect(open().el.textContent).not.toContain("Вибрация");
    document.body.innerHTML = "";
    const { el } = open({ vibrate: true });
    expect(el.querySelector("button[aria-label='Вибрация']")!.getAttribute("aria-checked")).toBe("true");
  });

  it("reduce motion applies to the motion system", () => {
    const { el } = open();
    const rm = el.querySelectorAll(".seg")[el.querySelectorAll(".seg").length - 1]!;
    (rm.querySelectorAll("button")[1] as HTMLButtonElement).click();
    expect(reducedMotion()).toBe(true);
  });

  it("has no crouch option and no developer section without the debug flag; Esc closes", () => {
    initDebug("", false, { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const { el, close } = open();
    expect(el.textContent).not.toMatch(/присед|crouch/i);
    expect(el.textContent).not.toContain("Для разработчика");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(close).toHaveBeenCalled();
  });
});
