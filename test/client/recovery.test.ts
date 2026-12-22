// @vitest-environment happy-dom
// The inline recovery script of index.html, run as it is with a page of its own.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync("index.html", "utf8");
const code = /<script id="recovery">([\s\S]*?)<\/script>/.exec(html)![1]!;

/** One load of the page; `reloads` counts what the script asked for. */
function load(o: { storage: Map<string, string> | null; lang?: string; files?: () => number }) {
  document.body.innerHTML = '<div id="boot"></div>';
  const win = new EventTarget();
  const page = { reloads: 0, win };
  const sessionStorage = o.storage && {
    getItem: (k: string) => o.storage!.get(k) ?? null,
    setItem: (k: string, v: string) => void o.storage!.set(k, v),
    removeItem: (k: string) => void o.storage!.delete(k),
  };
  new Function("window", "location", "sessionStorage", "localStorage", "navigator", "performance", code)(
    win,
    { reload: () => page.reloads++ },
    sessionStorage,
    { getItem: () => o.lang ?? null },
    { languages: ["en-GB"] },
    { getEntriesByType: () => ({ length: o.files?.() ?? 0 }) },
  );
  return page;
}
const fail = (win: EventTarget) => win.dispatchEvent(new Event("vite:preloadError"));
const message = () => document.getElementById("recovery-message");

describe("recovery of a page that did not load", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reloads after longer and longer waits, then shows a message with a button", () => {
    const storage = new Map<string, string>();
    for (const wait of [1, 2, 4, 8, 15]) {
      const p = load({ storage });
      fail(p.win);
      fail(p.win); // several files fail together: one reload
      vi.advanceTimersByTime(wait * 1000 - 10);
      expect(p.reloads).toBe(0);
      vi.advanceTimersByTime(20);
      expect(p.reloads).toBe(1);
      expect(message()).toBeNull();
    }
    const last = load({ storage, lang: "ru" });
    fail(last.win);
    vi.advanceTimersByTime(60_000);
    expect(last.reloads).toBe(0);
    const button = message()!.querySelector("button")!;
    expect(button.textContent).toBe("Обновить");
    button.click();
    expect(last.reloads).toBe(1);
    expect(storage.size).toBe(0);
  });

  it("counts again from the start five minutes later", () => {
    const storage = new Map([["nooks:reloads", JSON.stringify(Array(5).fill(Date.now()))]]);
    vi.advanceTimersByTime(301_000);
    const p = load({ storage });
    fail(p.win);
    vi.advanceTimersByTime(1000);
    expect(p.reloads).toBe(1);
  });

  it("never reloads when it cannot count", () => {
    const p = load({ storage: null });
    fail(p.win);
    vi.advanceTimersByTime(60_000);
    expect(p.reloads).toBe(0);
    expect(message()!.textContent).toContain("Reload");
  });

  it("reloads a start that hangs, but not a slow one or a finished one", () => {
    const state = vi.spyOn(document, "readyState", "get").mockReturnValue("interactive");
    const oneBigFile = load({ storage: new Map() });
    vi.advanceTimersByTime(80_000);
    expect(oneBigFile.reloads).toBe(0);
    document.getElementById("boot")!.remove(); // it started after all
    vi.advanceTimersByTime(2000);
    state.mockReturnValue("complete");
    let n = 0;
    const slow = load({ storage: new Map(), files: () => n });
    for (let i = 0; i < 6; i++) {
      n++;
      vi.advanceTimersByTime(15_000);
    }
    expect(slow.reloads).toBe(0);
    vi.advanceTimersByTime(25_000);
    expect(slow.reloads).toBe(1);
    const done = load({ storage: new Map() });
    document.getElementById("boot")!.remove();
    vi.advanceTimersByTime(60_000);
    expect(done.reloads).toBe(0);
  });
});
