// Sound cues and haptics (redesign-game-ui 3.6, 3.4b).
import { describe, expect, it, vi } from "vitest";
import { CUES, Feedback, HAPTICS, type FeedbackSettings } from "../../../src/client/ui/feedback";

function fakeCtx() {
  const started: number[] = [];
  const node = () => ({ connect: vi.fn(), start: (t: number) => started.push(t), stop: vi.fn(), type: "", frequency: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, buffer: null });
  const ctx = {
    currentTime: 0,
    destination: {},
    sampleRate: 8000,
    state: "running",
    resume: vi.fn(async () => {}),
    createOscillator: vi.fn(node),
    createBufferSource: vi.fn(node),
    createBuffer: vi.fn((_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) })),
    createGain: vi.fn(() => ({ connect: vi.fn(), gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } })),
  };
  return { ctx, started };
}

const make = (s: Partial<FeedbackSettings> = {}, now = { t: 0 }) => {
  const { ctx, started } = fakeCtx();
  const vibrate = vi.fn(() => true);
  const settings: FeedbackSettings = { volume: 0.7, muted: false, haptics: true, ...s };
  const f = new Feedback(() => settings, () => ctx as never, vibrate, () => now.t);
  return { f, ctx, started, vibrate, now, settings };
};

describe("sound cues (D9)", () => {
  it("every cue is under 700 ms", () => {
    for (const [name, tones] of Object.entries(CUES)) for (const tn of tones) expect((tn.delay ?? 0) + tn.ms, name).toBeLessThanOrEqual(700);
  });

  it("plays nothing before the first gesture, then plays; mute plays nothing", () => {
    const { f, started, settings } = make();
    f.cue("catch");
    expect(started).toEqual([]);
    f.unlock();
    f.cue("catch");
    expect(started.length).toBe(2);
    settings.muted = true;
    f.cue("delivered");
    expect(started.length).toBe(2);
  });
});

describe("haptics (D6)", () => {
  it("vibrates the event pattern, at most once per 250 ms", () => {
    const { f, vibrate, now } = make();
    f.cue("catch");
    f.cue("tap");
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(HAPTICS.catch);
    now.t = 260;
    f.cue("caught");
    expect(vibrate).toHaveBeenLastCalledWith([20, 40, 20]);
  });

  it("the switch turns it off; reduced motion does not", () => {
    const off = make({ haptics: false });
    off.f.cue("catch");
    expect(off.vibrate).not.toHaveBeenCalled();
    const on = make({ haptics: true });
    on.f.cue("catch"); // reduced motion is not an input here: haptics follow only their switch
    expect(on.vibrate).toHaveBeenCalled();
  });

  it("reports when the device cannot vibrate (the settings switch is hidden then)", () => {
    expect(new Feedback(() => ({ volume: 1, muted: false, haptics: true }), () => null, null).canVibrate).toBe(false);
  });
});
