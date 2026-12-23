// Plays the background of the rooms (OpenSpec living-house D2). All of it is one stretch of soft noise made on the device,
// read by a few filters whose loudness wanders slowly. No beat and no knock, so nothing here can be taken for a step,
// and far quieter than any sound of the game.
import type { Bed, Levels } from "../game/background";

type Ctx = Pick<AudioContext, "currentTime" | "createGain" | "createBuffer" | "createBufferSource" | "createBiquadFilter" | "createOscillator" | "sampleRate" | "state">;

/** Where the background goes: the sound system once the player has touched the page. */
export interface Speaker {
  ctx: Ctx;
  out: AudioNode;
  /** The player's volume; 0 when muted. */
  volume: number;
}

interface Layer {
  filter: BiquadFilterType;
  hz: number;
  q: number;
  gain: number;
  /** The part of its loudness that comes and goes, and how long that takes, s. */
  sway: number;
  every: number;
}

/**
 * Periods do not divide each other, so a bed never repeats in a way one hears. Measured at the output, in each band a bed
 * is on average 10 dB below a mouse's step 2 m away (1 to 4 kHz) and a cat's 5 m away (below 250 Hz).
 */
export const BEDS: Record<Bed, readonly Layer[]> = {
  // A low even roar, and the draught above it.
  stove: [
    { filter: "lowpass", hz: 130, q: 0.6, gain: 0.0085, sway: 0.25, every: 7.3 },
    { filter: "bandpass", hz: 420, q: 0.7, gain: 0.011, sway: 0.5, every: 4.1 },
  ],
  leaves: [
    { filter: "bandpass", hz: 900, q: 0.5, gain: 0.0045, sway: 0.7, every: 9.7 },
    { filter: "bandpass", hz: 1500, q: 0.8, gain: 0.0016, sway: 0.9, every: 6.1 },
    { filter: "lowpass", hz: 260, q: 0.5, gain: 0.0065, sway: 0.4, every: 13.1 },
  ],
  // Far away and behind glass.
  street: [
    { filter: "lowpass", hz: 210, q: 0.5, gain: 0.006, sway: 0.5, every: 17.3 },
    { filter: "bandpass", hz: 520, q: 0.6, gain: 0.0065, sway: 0.7, every: 11.9 },
  ],
  cellar: [
    { filter: "lowpass", hz: 95, q: 1.2, gain: 0.0065, sway: 0.2, every: 19.1 },
    { filter: "bandpass", hz: 300, q: 2.5, gain: 0.012, sway: 0.4, every: 12.7 },
  ],
  // Round the roof: narrow bands that whistle a little.
  wind: [
    { filter: "bandpass", hz: 340, q: 3, gain: 0.019, sway: 0.75, every: 8.9 },
    { filter: "bandpass", hz: 610, q: 5, gain: 0.012, sway: 0.95, every: 14.3 },
    { filter: "lowpass", hz: 170, q: 0.5, gain: 0.006, sway: 0.5, every: 10.7 },
  ],
  night: [
    { filter: "lowpass", hz: 180, q: 0.5, gain: 0.007, sway: 0.4, every: 16.1 },
    { filter: "bandpass", hz: 720, q: 0.6, gain: 0.0045, sway: 0.8, every: 9.1 },
  ],
};

/** Seconds of noise; long enough that nobody hears it come round. */
const NOISE_S = 7;
/** Time to move most of the way to a new loudness, s. */
const FADE_S = 0.7;
/** A bed that has been silent for this long is taken down, s. */
const IDLE_S = 5;
/** Water in the cellar: one soft high drop, never two in a rhythm, s. */
export const DRIP = { least: 5, most: 14, gain: 0.009 } as const;

interface Playing {
  level: GainNode;
  /** The loudness it moves to. */
  to: number;
  /** After so many seconds. */
  stop(after?: number): void;
  silentSince: number | null;
}

/** Noise that is quieter the higher it is, and whose end runs into its beginning. */
export function softNoise(length: number, overlap: number, random: () => number = Math.random): Float32Array {
  const raw = new Float32Array(length + overlap);
  // Paul Kellet's filter for pink noise, the short one.
  let [a, b, c] = [0, 0, 0];
  for (let i = -4000; i < raw.length; i++) {
    const w = random() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    if (i >= 0) raw[i] = (a + b + c + w * 0.1848) * 0.2;
  }
  const out = raw.slice(0, length);
  for (let i = 0; i < overlap; i++) {
    const k = (i / overlap) * (Math.PI / 2);
    out[i] = raw[i]! * Math.sin(k) + raw[length + i]! * Math.cos(k);
  }
  return out;
}

export class RoomTone {
  private readonly beds = new Map<Bed, Playing>();
  private on: { ctx: Ctx; main: GainNode; noise: AudioBuffer } | null = null;
  private nextDrip = 0;
  private volume = -1;

  constructor(
    private readonly speaker: () => Speaker | null,
    private readonly random: () => number = Math.random,
  ) {}

  /** Moves towards these loudnesses; none of them outside a round. */
  update(levels: Levels): void {
    const speaker = this.speaker();
    const wanted = speaker && speaker.volume > 0.001 && speaker.ctx.state === "running" ? levels : {};
    if (!this.on && !Object.keys(wanted).length) return;
    if (!this.on) this.start(speaker!);
    const { ctx, main } = this.on!;
    const now = ctx.currentTime;
    if (speaker && speaker.volume !== this.volume) main.gain.setTargetAtTime((this.volume = speaker.volume), now, 0.02);
    for (const bed of Object.keys(BEDS) as Bed[]) {
      const level = wanted[bed] ?? 0;
      let playing = this.beds.get(bed);
      if (!playing) {
        if (level <= 0) continue;
        this.beds.set(bed, (playing = this.play(bed)));
      }
      if (Math.abs(level - playing.to) > 0.004 || (level === 0 && playing.to > 0)) {
        playing.to = level;
        playing.level.gain.setTargetAtTime(level, now, FADE_S);
      }
      if (level > 0) playing.silentSince = null;
      else if (now - (playing.silentSince ??= now) > IDLE_S) {
        playing.stop();
        this.beds.delete(bed);
      }
    }
    this.drip(wanted.cellar ?? 0, now);
  }

  /** Wholly, and too fast to hear but without a click: leaving the room, or the page is out of sight. */
  stop(): void {
    if (this.on) {
      const { main, ctx } = this.on;
      main.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => main.disconnect(), 300);
    }
    for (const p of this.beds.values()) p.stop(0.15);
    this.beds.clear();
    this.on = null;
  }

  private start({ ctx, out, volume }: Speaker): void {
    const main = ctx.createGain();
    main.gain.value = volume;
    main.connect(out);
    const length = Math.round(NOISE_S * ctx.sampleRate);
    const noise = ctx.createBuffer(1, length, ctx.sampleRate);
    noise.getChannelData(0).set(softNoise(length, Math.round(ctx.sampleRate / 2), this.random));
    this.on = { ctx, main, noise };
    this.nextDrip = 0;
    this.volume = volume;
  }

  private play(bed: Bed): Playing {
    const { ctx, main, noise } = this.on!;
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(main);
    const from = ctx.createBufferSource();
    from.buffer = noise;
    from.loop = true;
    const waves = BEDS[bed].map((l) => {
      const f = ctx.createBiquadFilter();
      f.type = l.filter;
      f.frequency.value = l.hz;
      f.Q.value = l.q;
      const g = ctx.createGain();
      g.gain.value = l.gain * (1 - l.sway / 2);
      const wave = ctx.createOscillator();
      wave.frequency.value = 1 / l.every;
      const depth = ctx.createGain();
      depth.gain.value = (l.gain * l.sway) / 2;
      wave.connect(depth);
      depth.connect(g.gain);
      from.connect(f);
      f.connect(g);
      g.connect(level);
      wave.start();
      return wave;
    });
    from.start(0, this.random() * NOISE_S);
    return {
      level,
      to: 0,
      silentSince: null,
      stop(after = 0) {
        for (const s of [from, ...waves]) s.stop(ctx.currentTime + after);
        from.onended = () => level.disconnect();
      },
    };
  }

  private drip(level: number, now: number): void {
    if (level < 0.5) return void (this.nextDrip = 0);
    const wait = DRIP.least + this.random() * (DRIP.most - DRIP.least);
    if (!this.nextDrip) this.nextDrip = now + wait;
    if (now < this.nextDrip) return;
    this.nextDrip = now + wait;
    const { ctx, main } = this.on!;
    const hz = 900 + this.random() * 400;
    // The drop, and what the vault gives back of it.
    for (const [after, part] of [[0, 1], [0.16, 0.35], [0.31, 0.14]] as const) {
      const t = now + 0.02 + after;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(hz, t);
      o.frequency.exponentialRampToValueAtTime(hz * 1.5, t + 0.06);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(DRIP.gain * level * part, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g);
      g.connect(main);
      o.start(t);
      o.stop(t + 0.15);
      o.onended = () => g.disconnect();
    }
  }
}
