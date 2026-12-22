// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { whenComplete } from "../../src/client/game/game";
import { createPoster } from "../../src/client/scene/poster";

const setup = () => {
  document.body.innerHTML = '<img id="poster">';
  const state = { settled: false, ready: false };
  const poster = createPoster();
  void whenComplete({ isReady: () => state.ready }, state).then(() => poster.fade());
  return { state, poster, el: () => document.getElementById("poster") };
};

describe("the still of the room", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("fades only when every asset is in and compiled", async () => {
    const { state, poster, el } = setup();
    state.settled = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(poster.shown).toBe(true);
    state.ready = true;
    await vi.advanceTimersByTimeAsync(200);
    expect(el()!.className).toBe("gone");
    // The live camera still waits: both pictures are seen.
    expect(poster.shown).toBe(true);
    el()!.dispatchEvent(new Event("transitionend"));
    expect(poster.shown).toBe(false);
    expect(el()).toBeNull();
  });

  it("goes at once when a round begins, and after 30 seconds at the latest", async () => {
    const early = setup();
    early.poster.remove();
    expect(early.el()).toBeNull();
    const late = setup();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(late.poster.shown).toBe(false);
  });
});
