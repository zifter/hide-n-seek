// Graphics levels (improve-rendering D6): Low, Medium and High, and Auto, which starts at the level
// that suits the device and steps down while frames are slow. Levels change resolution, shadow edges
// and texture filtering only; light and shade are the same on all of them (spec Fair brightness).
export type Quality = "low" | "medium" | "high";
export type QualitySetting = "auto" | Quality;

export const QUALITY_SETTINGS: readonly QualitySetting[] = ["auto", "low", "medium", "high"];

export interface QualityStep {
  quality: Quality;
  /** Multiplies the level's resolution; below 1 only as the last resort of Auto. */
  scale: number;
}

/** What Auto goes through, best first. */
export const AUTO_STEPS: readonly QualityStep[] = [
  { quality: "high", scale: 1 },
  { quality: "medium", scale: 1 },
  { quality: "low", scale: 1 },
  { quality: "low", scale: 0.8 },
  { quality: "low", scale: 0.65 },
];

/** Slower than this (about 50 fps) for two windows in a row steps Auto down. */
export const SLOW_FRAME_MS = 20;
const WINDOW_MS = 1500;
/** After a step, shaders compile and shadow maps are made: those frames do not count. */
const SETTLE_MS = 1500;
/** Longer gaps are a hidden tab or a load, not the graphics. */
const GAP_MS = 400;

/**
 * Decides Auto's steps from frame times. It never steps up in a session, so the picture does not
 * flip back and forth. If even the last step is no faster than the start, the graphics were not the
 * cause (a 30 Hz power-saving mode, a busy device), so it goes back to the start and stays there.
 */
export class AutoQuality {
  private index: number;
  private readonly start: number;
  private startMs = 0;
  private frames: number[] = [];
  private elapsed = 0;
  private settle = SETTLE_MS;
  private slowWindows = 0;
  private done = false;

  constructor(touch: boolean) {
    this.start = this.index = touch ? 1 : 0;
  }

  get step(): QualityStep {
    return AUTO_STEPS[this.index]!;
  }

  /** Counts one frame; returns the new step when it changes. */
  frame(ms: number): QualityStep | null {
    if (this.done || ms > GAP_MS) return null;
    if (this.settle > 0) {
      this.settle -= ms;
      return null;
    }
    this.frames.push(ms);
    this.elapsed += ms;
    if (this.elapsed < WINDOW_MS) return null;
    const median = this.frames.sort((a, b) => a - b)[this.frames.length >> 1]!;
    this.frames = [];
    this.elapsed = 0;
    this.slowWindows = median > SLOW_FRAME_MS ? this.slowWindows + 1 : 0;
    if (this.slowWindows < 2) return null;
    this.slowWindows = 0;
    if (this.index === this.start) this.startMs = median;
    if (this.index < AUTO_STEPS.length - 1) return this.go(this.index + 1);
    this.done = true;
    return median > this.startMs * 0.95 ? this.go(this.start) : null;
  }

  private go(index: number): QualityStep {
    this.index = index;
    this.settle = SETTLE_MS;
    return this.step;
  }
}
