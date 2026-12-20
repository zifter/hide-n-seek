// @vitest-environment happy-dom
// build-version-refresh: the boot splash never spins forever (prod report, 2026-12-20: the first
// load after a deploy hung on "Загружаем · Loading" until a reload). The inline watchdog in
// index.html retries a failed app bundle once, then offers a reload; it offers one after 15 s
// without a started app, and when the app reports a startup error.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync(join(process.cwd(), "index.html"), "utf8");
const watchdog = /<script>\s*([\s\S]*?)<\/script>/.exec(html)![1]!;
const bootHtml = /<div id="boot"[\s\S]*?<\/div><span>[^<]*<\/span><\/div>/.exec(html)![0];

let reload: ReturnType<typeof vi.fn>;
/** Listeners the inline script adds to the window, removed after each test (one page per test). */
let added: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const realAdd = window.addEventListener.bind(window);
beforeEach(() => {
  added = [];
  window.addEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
    added.push([t, l, o]);
    realAdd(t, l, o);
  }) as typeof window.addEventListener;
  vi.useFakeTimers();
  sessionStorage.clear();
  document.head.querySelectorAll("script").forEach((x) => x.remove());
  document.body.innerHTML = bootHtml + '<div id="app"></div>';
  reload = vi.fn();
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
  // Run the inline script as the page would.
  new Function(watchdog)();
});
afterEach(() => {
  for (const [t, l, o] of added) window.removeEventListener(t, l, o);
  window.addEventListener = realAdd;
  vi.clearAllTimers();
  vi.useRealTimers();
});

const boot = () => document.getElementById("boot");
/** The app's entry: the first module script with a src (as in the built index.html). */
const failScript = () => {
  let s = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  if (!s) {
    s = document.createElement("script");
    s.type = "module";
    s.setAttribute("src", "/assets/index-test.js");
    document.head.appendChild(s);
  }
  s.dispatchEvent(new Event("error"));
};

describe("boot watchdog (build-version-refresh)", () => {
  it("a failed app bundle reloads once by itself", () => {
    failScript();
    vi.advanceTimersByTime(1500);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("nooks:bootRetry")).toBe("1");
  });

  it("if it fails again after that retry, it offers a reload button instead of looping", () => {
    sessionStorage.setItem("nooks:bootRetry", "1");
    failScript();
    vi.advanceTimersByTime(1500);
    expect(reload).not.toHaveBeenCalled();
    const btn = boot()!.querySelector("button")!;
    expect(boot()!.textContent).toContain("Failed to load");
    btn.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("no started app after 15 s: a reload button (a slow network keeps loading underneath)", () => {
    vi.advanceTimersByTime(14_000);
    expect(boot()!.querySelector("button")).toBeNull();
    vi.advanceTimersByTime(1_500);
    expect(boot()!.textContent).toContain("Taking long");
    expect(boot()!.querySelector("button")).not.toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it("once the app has started, nothing ever reloads (a late script failure, the 15 s timer)", () => {
    boot()!.remove();
    (window as unknown as { __nooksStarted: () => void }).__nooksStarted();
    failScript();
    vi.advanceTimersByTime(20_000);
    expect(reload).not.toHaveBeenCalled();
    expect(boot()).toBeNull();
  });

  it("an unrelated script failing never reloads (only the entry module counts)", () => {
    failScript(); // makes sure an entry exists, then reset the retry marker
    sessionStorage.clear();
    reload.mockClear();
    vi.clearAllTimers();
    const other = document.createElement("script");
    other.setAttribute("src", "/missing.js");
    document.body.appendChild(other);
    other.dispatchEvent(new Event("error"));
    vi.advanceTimersByTime(2_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("a failed stylesheet never reloads (the app still starts without it)", () => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    document.head.appendChild(l);
    l.dispatchEvent(new Event("error"));
    vi.advanceTimersByTime(2_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("a marker that does not read back (storage silently dropping writes) offers the button, never reloads", () => {
    const desc = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    const noop = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => noop });
    try {
      failScript();
      vi.advanceTimersByTime(2_000);
      expect(reload).not.toHaveBeenCalled();
      expect(boot()!.querySelector("button")).not.toBeNull();
    } finally {
      Object.defineProperty(window, "sessionStorage", desc);
    }
  });

  it("a startup error in the app offers a reload at once, recreating the splash if it is gone", () => {
    (window as unknown as { __nooksBootFail: () => void }).__nooksBootFail();
    expect(boot()!.textContent).toContain("Something went wrong");
    expect(boot()!.querySelectorAll("button")).toHaveLength(1);
    boot()!.remove();
    new Function(watchdog)(); // a fresh page whose splash was already removed
    (window as unknown as { __nooksBootFail: () => void }).__nooksBootFail();
    expect(boot()!.textContent).toContain("Something went wrong");
    expect(boot()!.querySelectorAll("button")).toHaveLength(1);
    vi.advanceTimersByTime(20_000);
    expect(reload).not.toHaveBeenCalled();
  });
});
