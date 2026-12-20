// @vitest-environment happy-dom
// App flows on the interface (redesign-game-ui 2.7, D4.21): connection cards, direct rejoin with a
// stored token versus an expired seat.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../../src/client/app";
import { setLang } from "../../../src/client/i18n";
import { rejoinCard, renderConn } from "../../../src/client/ui/panels";

const mem = { getItem: () => null, setItem: () => {} };
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
class FakeSocket {
  static last: FakeSocket | null = null;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  constructor(readonly url: string) {
    FakeSocket.last = this;
  }
  send(d: string) {
    this.sent.push(d);
  }
  close() {}
}

beforeEach(() => {
  setLang("ru", mem);
  document.body.innerHTML = '<div id="app"></div>';
  sessionStorage.clear();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes("lookup") ? { exists: true, phase: "lobby", playerCount: 2, takenColors: [1] } : { bots: false }) })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

describe("connection cards (D4.21)", () => {
  it("reconnecting is a non-blocking status; blocking states have one clear action", () => {
    const root = document.createElement("div");
    const h = { playHere: vi.fn(), reload: vi.fn(), toStart: vi.fn() };
    renderConn(root, "reconnecting", h);
    expect(root.className).toBe("conn toast");
    expect(root.getAttribute("role")).toBe("status");
    renderConn(root, "replaced", h);
    expect(root.textContent).toContain("Игра открыта в другой вкладке");
    (root.querySelector("button.primary") as HTMLButtonElement).click();
    expect(h.playHere).toHaveBeenCalled();
    renderConn(root, "failed", h);
    expect([...root.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Попробовать снова", "На главный экран"]);
    renderConn(root, "open", h);
    expect(root.hidden).toBe(true);
  });
});

describe("rejoin and expired seats (D4.21)", () => {
  it("a stored token goes straight to the room with the returning card, without the join form", async () => {
    sessionStorage.setItem("nooks:token:KRQV", "tok");
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!);
    app.route();
    await flush();
    expect(document.querySelector(".rejoin")!.textContent).toContain("Возвращаемся в комнату…");
    expect(document.querySelector(".join-form")).toBeNull();
    app.current?.destroy();
  });

  it("an expired seat returns to the join form with the notice and the last name and color", async () => {
    localStorage.setItem("nooks:name", "Саша");
    localStorage.setItem("nooks:color", "5");
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!);
    app.seatExpired("KRQV");
    await flush();
    expect(document.querySelector(".join-form")!.textContent).toContain("Твоё место освободилось");
    expect(document.querySelector<HTMLInputElement>(".name-input")!.value).toBe("Саша");
    expect(document.querySelectorAll(".swatch")[5]!.classList.contains("on")).toBe(true);
  });

  it("the browser Back button inside a room asks before leaving and keeps the room", async () => {
    sessionStorage.setItem("nooks:token:KRQV", "tok");
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!);
    app.route();
    await flush();
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    await flush();
    expect(document.querySelector(".pause")!.textContent).toContain("Покинуть комнату?");
    expect(app.current).not.toBeNull();
    expect(location.pathname).toBe("/KRQV");
    app.current?.destroy();
  });

  it("the rejoin card names the room", () => {
    expect(rejoinCard("KRQV").textContent).toContain("Комната KRQV");
  });
});
