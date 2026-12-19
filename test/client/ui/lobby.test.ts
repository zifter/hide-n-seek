// @vitest-environment happy-dom
// Lobby (redesign-game-ui 2.6, D4.6).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { renderLobby } from "../../../src/client/ui/screens/lobby";
import { room } from "../../ui-harness/fixtures";

const mem = { getItem: () => null, setItem: () => {} };
beforeEach(() => setLang("ru", mem));
const handlers = () => ({ start: vi.fn(), copyLink: vi.fn(async () => true) });
const render = (r = room("lobby"), copied = false, art?: number) => {
  const root = document.createElement("div");
  renderLobby(root, r, handlers(), copied, art);
  return root;
};

describe("lobby (D4.6)", () => {
  it("shows the code as four LED tiles and the markers of each player", () => {
    const root = render();
    expect([...root.querySelectorAll(".code-tiles .led")].map((e) => e.textContent).join("")).toBe("KRQV");
    const rows = [...root.querySelectorAll(".players li")];
    expect(rows).toHaveLength(6);
    expect(rows[0]!.textContent).toContain("ты");
    expect(rows[0]!.textContent).toContain("хозяин");
    expect(rows[1]!.textContent).toContain("Пуговка");
    expect(rows[1]!.textContent).toContain("бот");
    expect(rows[5]!.classList.contains("offline")).toBe(true);
    expect(rows[5]!.textContent).toContain("не в эфире");
  });

  it("host sees Start; guests see the waiting bug", () => {
    expect(render().querySelector("button.primary")!.textContent).toBe("Начать выпуск");
    const guest = render(room("lobby", { host: false }));
    expect(guest.querySelector("button.primary")).toBeNull();
    expect(guest.textContent).toContain("Ждём, когда хозяин начнёт выпуск");
  });

  it("host alone: Start disabled with the reason; three players: the 4+ hint", () => {
    const alone = room("lobby");
    alone.players = alone.players.slice(0, 1);
    const a = render(alone);
    expect(a.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(true);
    expect(a.querySelector("#lobby-reason")!.textContent).toBe("Нужно хотя бы 2 участника");
    const three = room("lobby");
    three.players = three.players.slice(0, 3);
    const b = render(three);
    expect(b.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(false);
    expect(b.textContent).toContain("Лучше 4 и больше");
  });

  it("host migration: the controls follow the host at the next room state", () => {
    const r = room("lobby");
    expect(render(r).querySelector("button.primary")).not.toBeNull();
    r.players[0]!.host = false;
    r.players[2]!.host = true;
    const after = render(r);
    expect(after.querySelector("button.primary")).toBeNull();
    expect([...after.querySelectorAll(".players li")][2]!.textContent).toContain("хозяин");
  });

  it("copy confirms, and the art bar shows while loading", () => {
    expect(render(room("lobby"), true).textContent).toContain("Скопировано!");
    expect(render(room("lobby"), false, 0.42).querySelector(".led-bar")!.getAttribute("aria-valuenow")).toBe("42");
    expect(render(room("lobby"), false, 1).querySelector(".led-bar")).toBeNull();
  });
});
