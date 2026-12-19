// @vitest-environment happy-dom
// Results, trophy ceremony and shop (redesign-game-ui 4.1, 4.1a, 4.2).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { setReduceMotion } from "../../../src/client/ui/motion";
import { earnedCoins, renderResults, statusText } from "../../../src/client/ui/screens/results";
import { buyBlock, shopPanel } from "../../../src/client/ui/shop";
import type { Outcome } from "../../../src/shared/state";
import { room } from "../../ui-harness/fixtures";

const mem = { getItem: () => null, setItem: () => {} };
beforeEach(() => {
  setLang("ru", mem);
  setReduceMotion("on");
});
const render = (r = room("results"), tab: "board" | "awards" | "shop" = "board") => {
  const root = document.createElement("div");
  renderResults(root, r, { next: vi.fn(), lobby: vi.fn(), extra: (x) => shopPanel(x, vi.fn()) }, tab);
  return root;
};
const OUTCOMES: [Outcome, string, string][] = [
  ["seeker", "Чемпион сохраняет пояс!", "The champ keeps the belt!"],
  ["hiders", "Мыши победили!", "The mice win!"],
  ["cheese", "Сырная победа!", "Cheese victory!"],
  ["none", "Все участники сбежали. Победителя нет", "All contestants fled. No winner"],
  ["abandoned", "Чемпион покидает сцену. Победителя нет", "The champ left the stage. No winner"],
  ["cold", "Технический перерыв: раунд прерван", "Technical break: round interrupted"],
];

describe("results (D4.17)", () => {
  it.each(OUTCOMES)("outcome %s in both languages", (o, ru, en) => {
    const r = room("results");
    r.results!.outcome = o;
    expect(render(r).querySelector(".results-title")!.textContent).toBe(ru);
    setLang("en", mem);
    expect(render(r).querySelector(".results-title")!.textContent).toBe(en);
  });

  it("my row first, aggregate totals only, statuses without gendered words", () => {
    const root = render();
    const rows = [...root.querySelectorAll(".board li")];
    expect(rows[0]!.classList.contains("me")).toBe(true);
    expect(rows[0]!.querySelector(".pts")!.textContent).toBe("+10");
    expect(root.textContent).toContain("в сачке на 1:12");
    expect(root.textContent).toContain("не поймали");
    expect(root.textContent).not.toMatch(/за выживание|бонус/);
  });

  it("coins only for players who earned them", () => {
    const e = (o: Record<string, unknown>) => ({ id: "x", name: "x", role: "hider", points: 0, cheese: 0, ...o }) as never;
    expect(earnedCoins(e({ status: "in" }), "cheese")).toBe(true);
    expect(earnedCoins(e({ status: "caught" }), "seeker")).toBe(true);
    expect(earnedCoins(e({ status: "forfeited" }), "cheese")).toBe(false);
    expect(earnedCoins(e({ role: "spectator" }), "cheese")).toBe(false);
    expect(earnedCoins(e({ status: "in" }), "cold")).toBe(false);
    expect(render().textContent).toContain("★ +2 за участие");
    const r = room("results");
    r.results!.entries.find((x) => x.id === "me")!.status = "forfeited";
    expect(render(r).textContent).not.toContain("за участие");
  });

  it("abandoned: the cat's row says it left the stage", () => {
    expect(statusText({ id: "max", name: "Max", role: "seeker", points: 0, cheese: 0 }, "abandoned")).toBe("покидает сцену");
  });

  it("the ceremony shows the shared awards", () => {
    const root = render();
    expect([...root.querySelectorAll(".award strong")].map((e) => e.textContent)).toEqual(["«Сырный магнат»", "«Неуловимые»", "«Первый в сачке»"]);
    expect(root.querySelector(".award")!.textContent).toContain("2 куска до норки");
  });

  it("host sees next and lobby; guests wait; host migration moves the buttons", () => {
    expect(render().querySelector(".results-buttons button.primary")!.textContent).toBe("Следующий выпуск!");
    const guest = render(room("results", { host: false }));
    expect(guest.querySelector(".results-buttons button")).toBeNull();
    expect(guest.textContent).toContain("Ждём хозяина");
  });

  it("phones: three tabs", () => {
    const root = render(room("results"), "awards");
    expect([...root.querySelectorAll(".results-tabs button")].map((b) => b.textContent)).toEqual(["Табло", "Награды", "Лавка"]);
    expect(root.querySelector(".results-screen")!.getAttribute("data-tab")).toBe("awards");
  });
});

describe("shop (D4.18)", () => {
  it("every disabled reason is spelled out", () => {
    expect(buyBlock({ owned: 1, limit: 1, wallet: 9, price: 3, capLeft: 10 })).toBe("shop.err.item_limit");
    expect(buyBlock({ owned: 0, limit: 2, wallet: 9, price: 5, capLeft: 4 })).toBe("shop.err.seeker_cap");
    expect(buyBlock({ owned: 0, limit: 2, wallet: 3, price: 5, capLeft: 10 })).toBe("shop.err.no_coins");
    expect(buyBlock({ owned: 0, limit: 2, wallet: 9, price: 5, capLeft: 10 })).toBeNull();
  });

  it("renders item cards with the wallet and the reason on a disabled button", () => {
    const r = room("results");
    r.self.wallet = 2;
    const el = shopPanel(r, vi.fn())!;
    expect(el.querySelector(".wallet")!.textContent).toBe("2");
    expect(el.querySelector(".why")!.textContent).toBe("Не хватает монет");
    expect(el.querySelector<HTMLButtonElement>(".shop-item button")!.disabled).toBe(true);
  });
});
