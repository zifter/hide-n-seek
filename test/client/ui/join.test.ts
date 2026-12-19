// @vitest-environment happy-dom
// Contestant card / join form (redesign-game-ui 2.5, D4.5).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { joinForm, type JoinFormOptions } from "../../../src/client/ui/screens/join";

const mem = { getItem: () => null, setItem: () => {} };
beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
  setLang("ru", mem);
});
const open = (o: Partial<JoinFormOptions> = {}) => {
  const root = document.createElement("div");
  document.body.append(root);
  const f = joinForm(root, { code: "KRQV", lookup: { exists: true, phase: "lobby", playerCount: 3, takenColors: [3, 4, 6] }, submit: async () => null, back: vi.fn(), refresh: async () => null, ...o });
  return { root, f };
};

describe("join form (D4.5)", () => {
  it("locks exactly the colors the lookup reports as taken", () => {
    const { root } = open();
    const sw = [...root.querySelectorAll<HTMLButtonElement>(".swatch")];
    expect(sw).toHaveLength(12);
    expect(sw.filter((b) => b.disabled).map((b) => sw.indexOf(b))).toEqual([3, 4, 6]);
    expect(sw.find((b) => b.classList.contains("on"))!.disabled).toBe(false);
  });

  it("a color taken meanwhile is marked and a free one selected", () => {
    const { root, f } = open();
    f.setError("Этот цвет только что заняли. Выбери другой", [0, 3, 4, 6]);
    const sw = [...root.querySelectorAll<HTMLButtonElement>(".swatch")];
    expect(sw[0]!.disabled).toBe(true);
    expect(sw.findIndex((b) => b.classList.contains("on"))).toBe(1);
    expect(root.querySelector(".error")!.textContent).toContain("заняли");
  });

  it("validates the name and remembers name and color on submit", async () => {
    const submit = vi.fn(async () => null);
    const { root } = open({ submit });
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(root.querySelector(".error")!.textContent).toBe("Введи имя");
    const input = root.querySelector<HTMLInputElement>(".name-input")!;
    input.value = "Саша";
    input.dispatchEvent(new Event("input"));
    (root.querySelectorAll<HTMLButtonElement>(".swatch")[2]!).click();
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(submit).toHaveBeenCalledWith("Саша", 2);
    expect(localStorage.getItem("nooks:color")).toBe("2");
  });

  it("says when a round is running, and when the seat expired", () => {
    expect(open({ lookup: { exists: true, phase: "seeking", playerCount: 3, takenColors: [] } }).root.textContent).toContain("Идёт выпуск");
    expect(open({ expired: true }).root.textContent).toContain("Твоё место освободилось");
  });

  it("shows art progress, each retry and the box fallback without blocking the join", () => {
    let progress!: (f: number) => void;
    let status!: (s: { type: "retry"; attempt: number } | { type: "failed" }) => void;
    const { root } = open({ art: (p, s) => ((progress = p), (status = s), () => {}) });
    progress(0.5);
    expect(root.querySelector(".led-bar")!.getAttribute("aria-valuenow")).toBe("50");
    status({ type: "retry", attempt: 1 });
    expect(root.querySelector(".art-note")!.textContent).toBe("Пробуем ещё раз (1/2)");
    status({ type: "retry", attempt: 2 });
    status({ type: "failed" });
    expect(root.querySelector(".art-note")!.textContent).toBe("Декорации не загрузились — играем в коробках");
    expect(root.querySelector<HTMLButtonElement>("button[type=submit]")!.disabled).toBe(false);
  });
});
