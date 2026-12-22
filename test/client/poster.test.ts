// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoster } from "../../src/client/scene/poster";

const setup = () => {
  document.body.innerHTML = '<img id="poster">';
  const state = { settled: false, ready: false };
  const view = { get settled() { return state.settled; } };
  const stage = { scene: { isReady: () => state.ready } } as unknown as Parameters<typeof createPoster>[0];
  return { state, poster: createPoster(stage, view), el: () => document.getElementById("poster") };
};

describe("the still of the room", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("fades only when every asset is in and compiled", () => {
    const { state, poster, el } = setup();
    state.settled = true;
    vi.advanceTimersByTime(1000);
    expect(poster.shown).toBe(true);
    state.ready = true;
    vi.advanceTimersByTime(200);
    expect(poster.shown).toBe(false);
    expect(el()!.className).toBe("gone");
    el()!.dispatchEvent(new Event("transitionend"));
    expect(el()).toBeNull();
  });

  it("goes at once when a round begins, and after 30 seconds at the latest", () => {
    const early = setup();
    early.poster.remove();
    expect(early.el()).toBeNull();
    const late = setup();
    vi.advanceTimersByTime(31_000);
    expect(late.poster.shown).toBe(false);
  });
});
