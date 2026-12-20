// @vitest-environment happy-dom
// Pause (redesign-game-ui 3.5, D4.20).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { confirmLeave, renderPause, type PauseHandlers } from "../../../src/client/ui/screens/pause";

const mem = { getItem: () => null, setItem: () => {} };
beforeEach(() => setLang("ru", mem));
const open = (o: Partial<PauseHandlers> = {}) => {
  const root = document.createElement("div");
  const h: PauseHandlers = { resume: vi.fn(), settings: vi.fn(), leave: vi.fn(), secondsLeft: () => 98, role: () => "hider", touch: false, ...o };
  const stop = renderPause(root, h);
  return { root, h, stop };
};

describe("pause (D4.20)", () => {
  it("says the show goes on, shows the live time and resumes", () => {
    const { root, h, stop } = open();
    expect(root.textContent).toContain("Раунд идёт дальше");
    expect(root.querySelector(".pause-timer")!.textContent).toBe("1:38");
    (root.querySelector("button.primary") as HTMLButtonElement).click();
    expect(h.resume).toHaveBeenCalled();
    stop();
  });

  it("shows the controls of the current role, never crouch", () => {
    let role: "hider" | "ghost" = "hider";
    const { root, stop } = open({ role: () => role });
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Правила")!.click();
    expect(root.textContent).toContain("Маска");
    expect(root.textContent).not.toMatch(/присед|crouch/i);
    role = "ghost";
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Назад")!.click();
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Правила")!.click();
    expect(root.textContent).toContain("Шалость");
    stop();
  });

  it("asks before leaving; staying returns to pause", () => {
    const { root, h, stop } = open();
    confirmLeave(root);
    expect(root.textContent).toContain("Покинуть комнату?");
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Остаться")!.click();
    expect(h.leave).not.toHaveBeenCalled();
    confirmLeave(root);
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Покинуть")!.click();
    expect(h.leave).toHaveBeenCalled();
    stop();
  });
});
