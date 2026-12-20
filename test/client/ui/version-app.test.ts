// @vitest-environment happy-dom
// build-version-refresh through the App (review of PR #20): a late title answer never reloads a
// page that is already in a room; the title is a safe moment; rejected storage never loops reloads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../../src/client/app";
import { setLang } from "../../../src/client/i18n";

const mem = { getItem: () => null, setItem: () => {} };
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  constructor(readonly url: string) {}
  send(d: string) {
    this.sent.push(d);
  }
  close() {}
}

/** /api/features held until `release(build)`; the room lookup answers at once. */
function delayedFeatures() {
  let release: (build: string) => void = () => {};
  const held = new Promise<string>((r) => (release = r));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).includes("features")) {
        const build = await held;
        return { ok: true, json: async () => ({ bots: false, build }) };
      }
      return { ok: true, json: async () => ({ exists: true, phase: "seeking", playerCount: 2, takenColors: [] }) };
    }),
  );
  return { release };
}

beforeEach(() => {
  setLang("en", mem);
  document.body.innerHTML = '<div id="app"></div>';
  sessionStorage.clear();
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

const prompt = () => document.querySelector<HTMLElement>(".version-prompt")!;

describe("build updates through the App (build-version-refresh)", () => {
  it("a delayed title answer with another build does nothing once the player is in a room", async () => {
    const { release } = delayedFeatures();
    const reload = vi.fn();
    const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload } });
    app.route(); // the title asks /api/features; the answer is held
    // The player goes into a room (a stored seat) before the answer arrives.
    sessionStorage.setItem("nooks:token:KRQV", "tok");
    history.replaceState(null, "", "/KRQV");
    app.route();
    await flush();
    expect(app.current).not.toBeNull();
    release("bbbbbbb");
    await flush();
    expect(reload).not.toHaveBeenCalled();
    expect(prompt().hidden).toBe(true);
    app.current?.destroy();
  });

  it("on the title, the answer reloads into the new build", async () => {
    const { release } = delayedFeatures();
    const reload = vi.fn();
    const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload } });
    app.route();
    release("bbbbbbb");
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("an update seen mid-round waits behind the prompt, and showing the title reloads it", async () => {
    delayedFeatures();
    const reload = vi.fn();
    const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload } });
    app.version.server("bbbbbbb", false); // a welcome mid-round
    expect(reload).not.toHaveBeenCalled();
    expect(prompt().hidden).toBe(false);
    expect(prompt().textContent).toContain("A new version of Nooks is out");
    app.route(); // back on the title (left the room)
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("with session storage rejecting writes, it asks instead of reloading, and the App still starts", async () => {
    delayedFeatures();
    const reload = vi.fn();
    const desc = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    const m = new Map<string, string>();
    const full = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
    };
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => full });
    try {
      const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload } });
      app.route();
      app.version.server("bbbbbbb", true);
      expect(reload).not.toHaveBeenCalled();
      expect(prompt().hidden).toBe(false);
    } finally {
      Object.defineProperty(window, "sessionStorage", desc);
    }
  });

  it("with the session storage getter denied, the App starts and asks", async () => {
    delayedFeatures();
    const reload = vi.fn();
    const desc = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => { throw new DOMException("denied", "SecurityError"); } });
    try {
      const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload } });
      app.route();
      app.version.server("bbbbbbb", true);
      expect(reload).not.toHaveBeenCalled();
      expect(prompt().hidden).toBe(false);
    } finally {
      Object.defineProperty(window, "sessionStorage", desc);
    }
  });

  it("a readable seat token with writes rejected still rejoins (no fresh join form)", async () => {
    delayedFeatures();
    const desc = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    const m = new Map<string, string>([["nooks:token:KRQV", "tok"]]);
    const full = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
    };
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => full });
    try {
      history.replaceState(null, "", "/KRQV");
      const app = new App(document.getElementById("app")!, { version: { build: "aaaaaaa", reload: vi.fn() } });
      app.route();
      await flush();
      expect(document.querySelector(".rejoin")).not.toBeNull();
      expect(document.querySelector(".join-form")).toBeNull();
      app.current?.destroy();
    } finally {
      Object.defineProperty(window, "sessionStorage", desc);
    }
  });
});
