// @vitest-environment happy-dom
// The finale on screen (OpenSpec finale): the timer, the words, the music and a faster cat.
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyInput } from "../../src/client/input/input";
import { LocalPlayer } from "../../src/client/game/local-player";
import { FinaleMusic, notesAt, PACE, stepS } from "../../src/client/ui/finale-music";
import { Moments } from "../../src/client/ui/hud/moments";
import { hudView } from "../../src/client/ui/hud/view";
import { setLang, t } from "../../src/client/ui/i18n";
import type { Speaker } from "../../src/client/ui/room-tone";
import { FINALE, MOVE } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import type { RoomView } from "../../src/shared/protocol";
import { startSession } from "./session-harness";

const room: RoomView = {
  code: "ABCD", phase: "seeking", round: 1, deadline: 60_000, seekingMs: 150_000, finaleAt: 30_000, players: [],
  settings: { bots: 1, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
  results: null, map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false,
};
const base = { room, role: "hider" as const, secondsLeft: 25, now: 35_000, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "locked" as const, coins: 3 };

afterEach(() => {
  vi.useRealTimers();
  setLang("en");
});

describe("the HUD", () => {
  it("colours the timer and says what is different, to everybody", () => {
    for (const lang of ["ru", "en"] as const) {
      setLang(lang);
      const v = hudView(base);
      expect([v.timer.tone, v.guide]).toEqual(["finale", true]);
      expect(v.phase).toBe(`${t("hud.finale")} · ${t("finale.fastCat")} · ${t("finale.coins")}`);
      expect(hudView({ ...base, role: "seeker" }).phase).toContain(t("finale.fastYou"));
      for (const role of ["ghost", "spectator"] as const) expect(hudView({ ...base, role }).phase).toContain(t("finale.fastCat"));
      // No coins in this room: no word of them.
      expect(hudView({ ...base, coins: null }).phase).not.toContain(t("finale.coins"));
    }
  });

  it("not before, and the last ten seconds and the last piece of cheese stay as they were", () => {
    expect(hudView({ ...base, now: 29_999 }).timer.tone).toBe("plain");
    const { finaleAt: _, ...without } = room;
    expect(hudView({ ...base, room: without }).timer.tone).toBe("plain");
    expect(hudView({ ...base, secondsLeft: 10, now: 50_000 }).timer.tone).toBe("warn");
    expect(hudView({ ...base, role: "seeker", cheese: 2 }).phase).toBe(t("hud.cheeseWarn"));
  });

  it("is announced once, for two seconds", () => {
    vi.useFakeTimers();
    const m = new Moments();
    m.finale(30);
    expect(m.el.textContent).toBe(t("moment.finale", { s: 30 }));
    vi.advanceTimersByTime(2001);
    expect(m.el.textContent).toBe("");
    m.dispose();
  });
});

describe("a catch at the same moment", () => {
  const places = (m: Moments) => [...m.el.children].map((n) => [(n as HTMLElement).dataset["moment"], n.classList.contains("below")]);

  it("stays on the screen with the notice, and the second stands below the first", () => {
    const a = new Moments();
    a.hit();
    a.caught(["B"], 2);
    a.finale(30);
    expect(places(a)).toEqual([["hit", false], ["catch", false], ["finale", true]]);
    const b = new Moments();
    b.finale(30);
    b.caught(["B"], 2);
    expect(places(b)).toEqual([["finale", false], ["catch", true]]);
    a.dispose();
    b.dispose();
  });
});

describe("the cat", () => {
  it("is faster in it", () => {
    const p = new LocalPlayer("cat", [4, 0, 8], Math.PI / 2);
    const run = () => {
      p.body.pos = [4, 0, 8];
      for (let i = 0; i < 30; i++) p.update(1 / 60, { ...emptyInput(), moveZ: 1 }, FLAT);
      return p.speed;
    };
    expect(run()).toBeCloseTo(MOVE.catSpeed, 3);
    p.finale = true;
    expect(run()).toBeCloseTo(MOVE.catSpeed * FINALE.catSpeed, 3);
  });
});

describe("the music", () => {
  const fake = () => {
    const ctx = { currentTime: 0, state: "running" };
    const starts: number[] = [];
    const mains: { target: number }[] = [];
    const param = (own: { target: number }) => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime: (v: number) => void (own.target = v) });
    Object.assign(ctx, {
      createGain: () => {
        const own = { target: 1 };
        mains.push(own);
        return { gain: param(own), connect() {}, disconnect() {} };
      },
      createOscillator: () => ({ frequency: { value: 0 }, connect() {}, start: (at: number) => void starts.push(at), stop() {} }),
    });
    const speaker = { ctx, out: {}, volume: 0.7 };
    return { ctx, starts, mains, speaker, music: new FinaleMusic(() => speaker as unknown as Speaker) };
  };

  it("gets faster to the end and stays under the steps", () => {
    expect(stepS(0)).toBeCloseTo(60 / PACE.from);
    expect(stepS(1)).toBeCloseTo(60 / PACE.to);
    for (let i = 0; i < 32; i++) for (const k of [0, 0.5, 0.9]) expect(notesAt(i, k).reduce((sum, n) => sum + n.gain, 0)).toBeLessThan(0.17);
    expect(notesAt(0, 0.9).length).toBeGreaterThan(notesAt(0, 0.1).length);
  });

  it("plays only while there is a finale, without gaps, and does not catch up after a pause", () => {
    const { ctx, starts, mains, speaker, music } = fake();
    music.update(null);
    expect(starts).toEqual([]);
    for (let now = 0; now < 5; now += 0.1) (ctx.currentTime = now), music.update(now / 30);
    const beats = [...new Set(starts)];
    for (let i = 1; i < beats.length; i++) expect(beats[i]! - beats[i - 1]!).toBeCloseTo(stepS(0.08), 1);
    expect(beats.at(-1)!).toBeGreaterThan(4.9);
    ctx.currentTime = 20;
    const before = starts.length;
    music.update(0.6);
    expect(starts.length - before).toBeLessThan(8);
    music.update(null);
    expect(mains[0]!.target).toBe(0);
    speaker.volume = 0;
    const n = starts.length;
    music.update(0.7);
    expect(starts).toHaveLength(n);
  });

  it("ends with its time, or with the page that is out for good, though nobody says that the round is over", () => {
    const h = startSession();
    const s = h.session;
    const heard = vi.spyOn(s["music"], "update").mockImplementation(() => undefined);
    let now = 0;
    vi.spyOn(s["clock"], "now").mockImplementation(() => now);
    s["room"] = room;
    const at = (t: number, state = "open") => {
      now = t;
      (s["socket"] as unknown as { state: string }).state = state;
      s["toneAt"] = -Infinity;
      s["playTone"]();
      return heard.mock.lastCall![0];
    };
    expect([at(29_999), at(30_000), at(45_000), at(45_000, "reconnecting"), at(60_000), at(90_000, "reconnecting")]).toEqual([null, 0, 0.5, 0.5, null, null]);
    for (const state of ["replaced", "failed", "gone", "reload"]) expect(at(45_000, state)).toBeNull();
    h.dispose();
  });
});
