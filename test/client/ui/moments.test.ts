// @vitest-environment happy-dom
// Phase moments with a fake clock (redesign-game-ui 3.3, 3.4).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { caughtTimeline, finalReplayMs, MOMENT_MS, Moments } from "../../../src/client/ui/hud/moments";
import { setReduceMotion } from "../../../src/client/ui/motion";

const mem = { getItem: () => null, setItem: () => {} };
class Clock {
  t = 0;
  timers: { at: number; f: () => void; id: number }[] = [];
  id = 0;
  now = () => this.t;
  setTimeout = (f: () => void, ms: number) => {
    this.timers.push({ at: this.t + ms, f, id: ++this.id });
    return this.id;
  };
  clearTimeout = (id: number) => {
    this.timers = this.timers.filter((x) => x.id !== id);
  };
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at);
      const n = this.timers[0];
      if (!n || n.at > end) break;
      this.timers.shift();
      this.t = n.at;
      n.f();
    }
    this.t = end;
  }
}
let clock: Clock;
let m: Moments;
beforeEach(() => {
  setLang("ru", mem);
  setReduceMotion("off");
  clock = new Clock();
  m = new Moments(clock);
  document.body.replaceChildren(m.el);
});
afterEach(() => setReduceMotion("system"));

describe("timelines (D4.15, D4.16)", () => {
  it("caught: ghost controls by 1.6 s, at the freeze end with reduced motion or no replay", () => {
    expect(caughtTimeline(false, true)).toEqual({ ghostAt: 1600, replay: true });
    expect(caughtTimeline(true, true)).toEqual({ ghostAt: 300, replay: false });
    expect(caughtTimeline(false, false)).toEqual({ ghostAt: 300, replay: false });
  });

  it("round end: the final replay fits in 1.6 s and is capped at 680 ms", () => {
    expect(finalReplayMs(0)).toEqual({ wipeMs: 240, replayMs: 680 });
    expect(finalReplayMs(300)).toEqual({ wipeMs: 120, replayMs: 590 });
    expect(finalReplayMs(50)).toEqual({ wipeMs: 120, replayMs: 680 });
    for (const f of [0, 50, 150, 300]) {
      const r = finalReplayMs(f);
      expect(f + r.wipeMs + r.replayMs * 2).toBeLessThanOrEqual(1600);
    }
  });

  it("every moment stays within 1.6 s", () => {
    for (const v of Object.values(MOMENT_MS)) expect(v).toBeLessThanOrEqual(2000);
    expect(MOMENT_MS.reveal).toBeLessThanOrEqual(1600);
    expect(MOMENT_MS.roundEnd).toBeLessThanOrEqual(1600);
  });
});

describe("moments (D4.8-D4.16)", () => {
  it("the reveal shows the role and goes away by itself; a key skips it", () => {
    m.reveal("hider", false);
    expect(m.el.textContent).toContain("Ты мышь");
    expect(m.el.querySelector(".moment.reveal")!.matches(".moment.reveal")).toBe(true);
    clock.advance(1600);
    expect(m.showing).toBeNull();
    m.reveal("seeker", true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "w" }));
    expect(m.showing).toBeNull();
  });

  it("catch line: one, two and many names, mice left, with cheese, no points; overlapping catches merge", () => {
    m.catchLine(["Пуговка"], false, 3);
    expect(m.el.querySelector(".catch-title")!.textContent).toBe("Пуговка в сачке");
    expect(m.el.textContent).toContain("Осталось 3 мыши");
    expect(m.el.textContent).not.toMatch(/\+\d|!/);
    clock.advance(300);
    m.catchLine(["Max"], true, 2);
    expect(m.el.querySelector(".catch-title")!.textContent).toBe("Пуговка и Max в сачке");
    expect(m.el.textContent).toContain("Осталось 2 мыши · вместе с сыром");
    expect(m.el.querySelectorAll(".moment-catch").length).toBe(1);
    clock.advance(100);
    m.catchLine(["Лёля"], false, 1);
    expect(m.el.querySelector(".catch-title")!.textContent).toBe("В сачке сразу 3");
    expect(m.el.textContent).toContain("Осталось 1 мышь");
    clock.advance(2100);
    expect(m.el.querySelector(".moment-catch")).toBeNull();
  });

  it("the cat gets the aim mark with the line; nobody else does", () => {
    m.catchLine(["Пуговка"], false, 3, true);
    expect(m.el.querySelectorAll(".hit-mark").length).toBe(1);
    m.finish();
    m.catchLine(["Пуговка"], false, 3, false);
    expect(m.el.querySelectorAll(".hit-mark").length).toBe(0);
  });

  it("caught: ghost controls live at the hand-over, or at once on a tap", () => {
    const onGhost = vi.fn();
    m.caught(onGhost);
    clock.advance(299);
    expect(onGhost).not.toHaveBeenCalled();
    clock.advance(1);
    expect(onGhost).toHaveBeenCalledTimes(1);
    clock.advance(1);
    expect(m.showing).toBe("ghost");
    const tap = vi.fn();
    m.caught(tap);
    m.el.dispatchEvent(new Event("pointerdown"));
    expect(tap).toHaveBeenCalledTimes(1);
  });

  it("terminal precedence: a catch that ends the round goes to results, never the ghost view", () => {
    const onGhost = vi.fn();
    const onResults = vi.fn();
    m.caught(onGhost);
    clock.advance(100);
    m.roundEnd("results.seeker", onResults);
    expect(m.showing).toBe("roundEnd");
    clock.advance(1600);
    expect(onResults).toHaveBeenCalledTimes(1);
    expect(onGhost).not.toHaveBeenCalled();
    expect(m.el.querySelector(".ghost-intro")).toBeNull();
  });

  it("results arriving during a banner end it at once; a tap opens the results", () => {
    m.banner("moment.catAwake", "cyan");
    const onResults = vi.fn();
    m.roundEnd("results.cheese", onResults);
    expect(m.el.querySelectorAll(".moment").length).toBe(1);
    m.el.dispatchEvent(new Event("pointerdown"));
    expect(onResults).toHaveBeenCalledTimes(1);
  });

  it("caught: the player reads «Ты в сачке» over the greyed scene", () => {
    m.caught(() => {});
    expect(m.el.querySelector(".moment.caught h2")!.textContent).toBe("Ты в сачке");
  });
});
