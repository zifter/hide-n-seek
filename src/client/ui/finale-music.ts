// The music of the finale (OpenSpec finale): a plucked figure over a bass, made on the device, that gets faster up to the end.
// Notes only and no noise, so that nothing in it can be taken for a step, and quieter than the steps of the cat.
import type { Speaker } from "./room-tone";

/** Eighth notes a minute, at the beginning and at the end. */
export const PACE = { from: 236, to: 344 } as const;
/** Notes are handed to the sound system this far ahead, s: longer than the slowest frame that should not be heard. */
const AHEAD_S = 0.3;
/** Time to die away when it ends before its time, s. */
const FADE_S = 0.06;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Two bars of eighths in A minor; 0 is a rest. */
const BASS = [45, 0, 0, 45, 0, 0, 40, 0, 41, 0, 0, 41, 0, 0, 43, 44] as const;
const PLUCK = [69, 72, 76, 72, 69, 72, 76, 81, 69, 72, 77, 72, 71, 74, 77, 80] as const;

export interface Note {
  hz: number;
  gain: number;
  /** How long it rings, s. */
  s: number;
  wave: "sine" | "triangle";
}

/** The notes of one step, `k` of the way (0..1) through the finale; the last third has a second voice above. */
export function notesAt(step: number, k: number): Note[] {
  const i = step % BASS.length;
  const out: Note[] = [{ hz: hz(PLUCK[i]!), gain: i % 4 === 0 ? 0.05 : 0.034, s: 0.2, wave: "triangle" }];
  if (BASS[i]) out.push({ hz: hz(BASS[i]!), gain: 0.085, s: 0.26, wave: "triangle" });
  if (k > 2 / 3 && i % 2 === 0) out.push({ hz: hz(PLUCK[i]! + 12), gain: 0.018, s: 0.14, wave: "sine" });
  return out;
}

/** Seconds from one step to the next. */
export const stepS = (k: number): number => 60 / (PACE.from + (PACE.to - PACE.from) * Math.max(0, Math.min(1, k)));

export class FinaleMusic {
  private on: { ctx: Speaker["ctx"]; main: GainNode; next: number; step: number; volume: number } | null = null;

  constructor(private readonly speaker: () => Speaker | null) {}

  /** Called often: `k` is how far the finale is, 0..1, or null while there is none. */
  update(k: number | null): void {
    const speaker = k === null ? null : this.speaker();
    if (k === null || !speaker || speaker.volume <= 0.001 || speaker.ctx.state !== "running") return this.stop();
    const { ctx, out, volume } = speaker;
    if (!this.on) {
      const main = ctx.createGain();
      main.gain.value = volume;
      main.connect(out);
      this.on = { ctx, main, next: ctx.currentTime + 0.05, step: 0, volume };
    }
    const on = this.on;
    if (volume !== on.volume) on.main.gain.setTargetAtTime((on.volume = volume), ctx.currentTime, 0.02);
    // After a pause it goes on from here and does not catch up.
    if (on.next < ctx.currentTime) on.next = ctx.currentTime + 0.02;
    while (on.next < ctx.currentTime + AHEAD_S) {
      for (const n of notesAt(on.step, k)) this.note(n, on.next);
      on.step++;
      on.next += stepS(k);
    }
  }

  stop(): void {
    if (!this.on) return;
    const { main, ctx } = this.on;
    this.on = null;
    main.gain.setTargetAtTime(0, ctx.currentTime, FADE_S);
    setTimeout(() => main.disconnect(), 600);
  }

  private note(n: Note, at: number): void {
    const { ctx, main } = this.on!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = n.wave;
    o.frequency.value = n.hz;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(n.gain, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + n.s);
    o.connect(g);
    g.connect(main);
    o.start(at);
    o.stop(at + n.s + 0.02);
    o.onended = () => g.disconnect();
  }
}
