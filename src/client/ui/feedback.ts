// Sound cues and haptics (redesign-game-ui D6, D9). Cues are synthesized with Web Audio (no files),
// each under 700 ms; the audio context starts on the first user gesture. Haptics use the Vibration
// API where it exists, on by default, controlled only by their own setting, at most one pattern
// per 250 ms. Neither carries information that is not also shown on screen.

export type Cue = "tap" | "toggle" | "tick" | "go" | "catch" | "caught" | "cheese" | "delivered" | "replay" | "applause" | "win" | "lose";

/** Vibration patterns in ms (D6). */
export const HAPTICS: Partial<Record<Cue, number | number[]>> = {
  tap: 8,
  tick: 10,
  catch: 40,
  caught: [20, 40, 20],
  win: [30, 60, 30],
};

interface Tone {
  type: OscillatorType | "noise";
  /** Frequencies (Hz) at the start and the end. */
  from: number;
  to: number;
  ms: number;
  gain: number;
  delay?: number;
}

/** The cue sheet: short envelopes, all under 700 ms. */
export const CUES: Record<Cue, Tone[]> = {
  tap: [{ type: "square", from: 880, to: 660, ms: 40, gain: 0.08 }],
  toggle: [{ type: "triangle", from: 520, to: 780, ms: 70, gain: 0.1 }],
  tick: [{ type: "square", from: 1200, to: 1200, ms: 50, gain: 0.08 }],
  go: [
    { type: "sawtooth", from: 440, to: 880, ms: 180, gain: 0.12 },
    { type: "square", from: 880, to: 880, ms: 160, gain: 0.1, delay: 180 },
  ],
  catch: [
    { type: "sawtooth", from: 160, to: 120, ms: 260, gain: 0.16 },
    { type: "noise", from: 0, to: 0, ms: 420, gain: 0.08, delay: 120 },
  ],
  caught: [{ type: "square", from: 300, to: 90, ms: 380, gain: 0.14 }],
  cheese: [{ type: "triangle", from: 660, to: 990, ms: 120, gain: 0.1 }],
  delivered: [
    { type: "sine", from: 1320, to: 1320, ms: 160, gain: 0.14 },
    { type: "sine", from: 1760, to: 1760, ms: 260, gain: 0.12, delay: 140 },
  ],
  replay: [{ type: "noise", from: 0, to: 0, ms: 260, gain: 0.06 }],
  applause: [{ type: "noise", from: 0, to: 0, ms: 650, gain: 0.08 }],
  win: [
    { type: "square", from: 523, to: 523, ms: 120, gain: 0.1 },
    { type: "square", from: 659, to: 659, ms: 120, gain: 0.1, delay: 130 },
    { type: "square", from: 784, to: 784, ms: 280, gain: 0.12, delay: 260 },
  ],
  lose: [{ type: "sawtooth", from: 330, to: 150, ms: 620, gain: 0.12 }],
};

export interface FeedbackSettings {
  volume: number;
  muted: boolean;
  haptics: boolean;
}

type Ctx = Pick<AudioContext, "currentTime" | "destination" | "createOscillator" | "createGain" | "createBuffer" | "createBufferSource" | "sampleRate" | "resume" | "state">;

export class Feedback {
  private ctx: Ctx | null = null;
  private lastVibrate = -1e9;

  constructor(
    private readonly settings: () => FeedbackSettings,
    private readonly makeContext: () => Ctx | null = () => (typeof AudioContext !== "undefined" ? new AudioContext() : null),
    private readonly vibrate: ((p: number | number[]) => boolean) | null = typeof navigator !== "undefined" && typeof navigator.vibrate === "function" ? (p) => navigator.vibrate(p) : null,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Call from a user gesture: browsers start audio only then. */
  unlock(): void {
    if (!this.ctx) this.ctx = this.makeContext();
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  get canVibrate(): boolean {
    return this.vibrate !== null;
  }

  cue(name: Cue): void {
    const s = this.settings();
    const pattern = HAPTICS[name];
    if (pattern !== undefined && s.haptics && this.vibrate && this.now() - this.lastVibrate >= 250) {
      this.lastVibrate = this.now();
      this.vibrate(pattern);
    }
    if (s.muted || s.volume <= 0 || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (const tone of CUES[name]) this.tone(tone, t0, s.volume);
  }

  private tone(tn: Tone, t0: number, volume: number): void {
    const ctx = this.ctx!;
    const start = t0 + (tn.delay ?? 0) / 1000;
    const end = start + tn.ms / 1000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, tn.gain * volume), start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(ctx.destination);
    if (tn.type === "noise") {
      const len = Math.ceil((ctx.sampleRate * tn.ms) / 1000);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(g);
      src.start(start);
      src.stop(end);
      return;
    }
    const o = ctx.createOscillator();
    o.type = tn.type;
    o.frequency.setValueAtTime(tn.from, start);
    o.frequency.linearRampToValueAtTime(tn.to, end);
    o.connect(g);
    o.start(start);
    o.stop(end);
  }
}
