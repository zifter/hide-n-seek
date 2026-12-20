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
beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  document.body.innerHTML = bootHtml + '<div id="app"></div>';
  reload = vi.fn();
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
  // Run the inline script as the page would.
  new Function(watchdog)();
});
afterEach(() => {
  vi.useRealTimers();
});

const boot = () => document.getElementById("boot");
const failScript = () => {
  const s = document.createElement("script");
  document.head.appendChild(s);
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

  it("the app removes the splash on start: nothing is offered later", () => {
    boot()!.remove();
    vi.advanceTimersByTime(20_000);
    failScript();
    vi.advanceTimersByTime(2_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("a startup error in the app offers a reload at once", () => {
    (window as unknown as { __nooksBootFail: () => void }).__nooksBootFail();
    expect(boot()!.textContent).toContain("Something went wrong");
    expect(boot()!.querySelectorAll("button")).toHaveLength(1);
  });
});
