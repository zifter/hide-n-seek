// Sounds and haptics (redesign-game-ui D6, D9). Every sound is synthesized with Web Audio (no
// files), each under 700 ms; the audio context starts on the first user gesture. Interface cues play
// as they are; world sounds (steps, squeaks, the net) are placed by the caller with a loudness and a
// side. Haptics use the Vibration API where it exists, on by default, controlled only by their own
// setting, at most one pattern per 250 ms.

export type Cue =
  | "tap" | "toggle" | "tick" | "go" | "catch" | "caught" | "cheese" | "delivered" | "replay" | "applause" | "win" | "lose"
  // World sounds.
  | "stepMouse" | "stepCat" | "jump" | "land" | "thud" | "swing" | "squeak" | "poof" | "mask" | "cord" | "fuse" | "snap" | "set" | "toss" | "netShot" | "netHit" | "pop" | "creak" | "cageOpen" | "cageShut" | "echo" | "echoPass" | "echoFound" | "finale";

/** Vibration patterns in ms (D6). */
export const HAPTICS: Partial<Record<Cue, number | number[]>> = {
  tap: 8,
  tick: 10,
  finale: [30, 40, 30],
  echo: 25,
  echoPass: [15, 30, 15],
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
  /** Time to full loudness, ms (10 by default; soft sounds swell). */
  attack?: number;
  /** A filter sweeping between two frequencies (Hz): shapes noise into cloth, air or a footstep. */
  filter?: { type: BiquadFilterType; from: number; to: number; q?: number };
}

/** Where and how loud a sound is played. */
export interface CueAt {
  /** Loudness factor, 1 by default. */
  gain?: number;
  /** -1 left … 1 right. */
  pan?: number;
  /** Pitch factor (small variations keep repeated sounds alive). */
  pitch?: number;
}

/** The cue sheet: short envelopes, all under 700 ms. */
export const CUES: Record<Cue, Tone[]> = {
  tap: [{ type: "square", from: 880, to: 660, ms: 40, gain: 0.08 }],
  toggle: [{ type: "triangle", from: 520, to: 780, ms: 70, gain: 0.1 }],
  tick: [{ type: "triangle", from: 1180, to: 1120, ms: 70, gain: 0.16, attack: 2 }],
  go: [
    { type: "triangle", from: 392, to: 392, ms: 150, gain: 0.16 },
    { type: "triangle", from: 587, to: 587, ms: 320, gain: 0.18, delay: 140 },
    { type: "sine", from: 1174, to: 1174, ms: 320, gain: 0.05, delay: 140 },
  ],
  // The net drops over a mouse: a soft thump, then the cords settling.
  catch: [
    { type: "sine", from: 190, to: 62, ms: 190, gain: 0.4, attack: 3 },
    { type: "noise", from: 0, to: 0, ms: 150, gain: 0.22, attack: 3, filter: { type: "bandpass", from: 1400, to: 500, q: 0.8 } },
    { type: "noise", from: 0, to: 0, ms: 320, gain: 0.07, delay: 110, filter: { type: "highpass", from: 2400, to: 4200 } },
  ],
  caught: [
    { type: "triangle", from: 520, to: 392, ms: 170, gain: 0.18 },
    { type: "triangle", from: 392, to: 262, ms: 360, gain: 0.18, delay: 150 },
  ],
  cheese: [{ type: "triangle", from: 660, to: 990, ms: 120, gain: 0.1 }],
  delivered: [
    { type: "sine", from: 1320, to: 1320, ms: 160, gain: 0.14 },
    { type: "sine", from: 1760, to: 1760, ms: 260, gain: 0.12, delay: 140 },
  ],
  replay: [{ type: "noise", from: 0, to: 0, ms: 260, gain: 0.06 }],
  applause: [{ type: "noise", from: 0, to: 0, ms: 650, gain: 0.08 }],
  win: [
    { type: "triangle", from: 523, to: 523, ms: 150, gain: 0.16 },
    { type: "triangle", from: 659, to: 659, ms: 150, gain: 0.16, delay: 120 },
    { type: "triangle", from: 784, to: 784, ms: 380, gain: 0.18, delay: 240 },
    { type: "sine", from: 1568, to: 1568, ms: 380, gain: 0.05, delay: 240 },
  ],
  lose: [
    { type: "triangle", from: 392, to: 392, ms: 170, gain: 0.15 },
    { type: "triangle", from: 330, to: 330, ms: 170, gain: 0.15, delay: 150 },
    { type: "triangle", from: 262, to: 247, ms: 380, gain: 0.16, delay: 300 },
  ],
  // Tiny claws on a wooden floor.
  stepMouse: [{ type: "noise", from: 0, to: 0, ms: 34, gain: 0.5, attack: 2, filter: { type: "bandpass", from: 2900, to: 1700, q: 1.6 } }],
  // A soft paw: mostly weight, a little fur on wood.
  stepCat: [
    { type: "sine", from: 118, to: 58, ms: 85, gain: 0.34, attack: 4 },
    { type: "noise", from: 0, to: 0, ms: 60, gain: 0.3, attack: 4, filter: { type: "lowpass", from: 900, to: 300 } },
  ],
  jump: [{ type: "noise", from: 0, to: 0, ms: 110, gain: 0.3, attack: 20, filter: { type: "bandpass", from: 500, to: 1500, q: 1 } }],
  land: [
    { type: "sine", from: 150, to: 70, ms: 80, gain: 0.2, attack: 3 },
    { type: "noise", from: 0, to: 0, ms: 60, gain: 0.25, attack: 2, filter: { type: "lowpass", from: 1600, to: 500 } },
  ],
  // A disguised mouse lands: something small and hard set down on the floor, with a little rattle.
  thud: [
    { type: "triangle", from: 310, to: 120, ms: 75, gain: 0.34, attack: 2 },
    { type: "noise", from: 0, to: 0, ms: 45, gain: 0.34, attack: 2, filter: { type: "bandpass", from: 1500, to: 700, q: 1.2 } },
    { type: "triangle", from: 420, to: 260, ms: 45, gain: 0.13, delay: 85, attack: 2 },
  ],
  // The net through the air: the sweep follows the wind-up (NET.windUpMs).
  swing: [
    { type: "noise", from: 0, to: 0, ms: 140, gain: 0.05, attack: 90, filter: { type: "bandpass", from: 300, to: 700, q: 1 } },
    { type: "noise", from: 0, to: 0, ms: 250, gain: 0.34, delay: 150, attack: 90, filter: { type: "bandpass", from: 650, to: 2300, q: 1.1 } },
  ],
  squeak: [
    { type: "sine", from: 1900, to: 2900, ms: 70, gain: 0.16, attack: 6 },
    { type: "sine", from: 2700, to: 1700, ms: 150, gain: 0.18, delay: 75, attack: 8 },
  ],
  poof: [{ type: "noise", from: 0, to: 0, ms: 280, gain: 0.3, attack: 25, filter: { type: "lowpass", from: 1800, to: 300 } }],
  // A light cord: the switch clicks over in its housing and the handle swings against the wall.
  cord: [
    { type: "triangle", from: 1500, to: 700, ms: 28, gain: 0.5, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 34, gain: 0.55, attack: 1, filter: { type: "bandpass", from: 3200, to: 1800, q: 1.4 } },
    { type: "triangle", from: 980, to: 520, ms: 45, gain: 0.42, delay: 95, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 40, gain: 0.3, delay: 95, attack: 1, filter: { type: "bandpass", from: 2200, to: 1200, q: 1.4 } },
  ],
  // The lever of the fuse box: a heavy clunk, and the hum of the house runs down.
  fuse: [
    { type: "triangle", from: 420, to: 90, ms: 70, gain: 0.5, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 60, gain: 0.55, attack: 1, filter: { type: "bandpass", from: 1800, to: 700, q: 1 } },
    { type: "sine", from: 196, to: 49, ms: 560, gain: 0.3, delay: 70, attack: 30 },
  ],
  // A mousetrap goes off: the wire claps on wood. Put down, it only creaks into place.
  snap: [
    { type: "triangle", from: 900, to: 180, ms: 50, gain: 0.5, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 55, gain: 0.5, attack: 1, filter: { type: "bandpass", from: 2600, to: 900, q: 1.1 } },
    { type: "triangle", from: 640, to: 420, ms: 60, gain: 0.14, delay: 110, attack: 2 },
  ],
  set: [
    { type: "triangle", from: 300, to: 190, ms: 60, gain: 0.26, attack: 3 },
    { type: "triangle", from: 760, to: 940, ms: 70, gain: 0.1, delay: 90, attack: 12 },
  ],
  toss: [{ type: "noise", from: 0, to: 0, ms: 190, gain: 0.26, attack: 40, filter: { type: "bandpass", from: 500, to: 1700, q: 1 } }],
  // The net gun: a toy's cork, and cords that whirr away. Where it catches, they slap down and the weights rattle.
  netShot: [
    { type: "sine", from: 300, to: 90, ms: 80, gain: 0.45, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 320, gain: 0.26, delay: 30, attack: 20, filter: { type: "bandpass", from: 700, to: 2300, q: 1.2 } },
  ],
  netHit: [
    { type: "noise", from: 0, to: 0, ms: 90, gain: 0.45, attack: 1, filter: { type: "bandpass", from: 1500, to: 500, q: 0.9 } },
    { type: "triangle", from: 1250, to: 900, ms: 30, gain: 0.2, delay: 60, attack: 1 },
    { type: "triangle", from: 1450, to: 1000, ms: 30, gain: 0.16, delay: 115, attack: 1 },
  ],
  // The door of the cage while a friend turns the fish on it: old iron that groans up and gives a little.
  creak: [
    { type: "sawtooth", from: 168, to: 262, ms: 420, gain: 0.22, attack: 70, filter: { type: "bandpass", from: 700, to: 1350, q: 5 } },
    { type: "sawtooth", from: 251, to: 392, ms: 380, gain: 0.12, delay: 40, attack: 90, filter: { type: "bandpass", from: 1500, to: 2300, q: 6 } },
    { type: "triangle", from: 1250, to: 820, ms: 30, gain: 0.16, delay: 440, attack: 1 },
  ],
  // It springs open: the bolt, and the door that rings against the bars.
  cageOpen: [
    { type: "triangle", from: 760, to: 210, ms: 60, gain: 0.45, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 70, gain: 0.4, attack: 1, filter: { type: "bandpass", from: 2400, to: 900, q: 1.1 } },
    { type: "triangle", from: 1046, to: 1040, ms: 420, gain: 0.14, delay: 130, attack: 2 },
    { type: "sine", from: 1568, to: 1560, ms: 460, gain: 0.09, delay: 150, attack: 2 },
  ],
  cageShut: [
    { type: "triangle", from: 520, to: 130, ms: 80, gain: 0.45, attack: 1 },
    { type: "noise", from: 0, to: 0, ms: 60, gain: 0.35, attack: 1, filter: { type: "bandpass", from: 1800, to: 700, q: 1.1 } },
    { type: "triangle", from: 830, to: 820, ms: 260, gain: 0.1, delay: 60, attack: 2 },
  ],
  // A popper: a cork, and paper that rustles down.
  pop: [
    { type: "sine", from: 420, to: 110, ms: 90, gain: 0.45, attack: 2 },
    { type: "noise", from: 0, to: 0, ms: 80, gain: 0.45, attack: 1, filter: { type: "bandpass", from: 1900, to: 700, q: 0.9 } },
    { type: "noise", from: 0, to: 0, ms: 480, gain: 0.09, delay: 110, attack: 60, filter: { type: "highpass", from: 3000, to: 5200 } },
  ],
  // A mouse turns into an object or back: a cork and a breath of dust, for those close by.
  mask: [
    { type: "sine", from: 260, to: 720, ms: 90, gain: 0.22, attack: 4 },
    { type: "noise", from: 0, to: 0, ms: 200, gain: 0.2, attack: 12, delay: 40, filter: { type: "lowpass", from: 2200, to: 500 } },
  ],
  // The cat's echo: a round call with a purr under it that swells away from the cat, and answers itself twice, softer.
  echo: [
    { type: "sine", from: 440, to: 587, ms: 300, gain: 0.34, attack: 30 },
    { type: "triangle", from: 880, to: 1174, ms: 260, gain: 0.07, attack: 40 },
    { type: "sine", from: 110, to: 73, ms: 520, gain: 0.3, attack: 25 },
    { type: "noise", from: 0, to: 0, ms: 640, gain: 0.16, attack: 260, filter: { type: "bandpass", from: 350, to: 2100, q: 0.9 } },
    { type: "sine", from: 587, to: 587, ms: 240, gain: 0.13, delay: 230, attack: 20 },
    { type: "sine", from: 587, to: 587, ms: 230, gain: 0.05, delay: 430, attack: 20 },
  ],
  // The wave goes over a mouse: a breath from one side to the other.
  echoPass: [
    { type: "noise", from: 0, to: 0, ms: 360, gain: 0.3, attack: 120, filter: { type: "bandpass", from: 1900, to: 420, q: 1.1 } },
    { type: "sine", from: 660, to: 330, ms: 300, gain: 0.09, attack: 60 },
  ],
  // The finale begins: a call of three notes, the last one long.
  finale: [
    { type: "triangle", from: 440, to: 440, ms: 140, gain: 0.17 },
    { type: "triangle", from: 523, to: 523, ms: 140, gain: 0.17, delay: 130 },
    { type: "triangle", from: 659, to: 659, ms: 440, gain: 0.2, delay: 260 },
    { type: "sine", from: 1318, to: 1318, ms: 440, gain: 0.05, delay: 260 },
  ],
  // Something answered.
  echoFound: [
    { type: "sine", from: 1174, to: 1174, ms: 120, gain: 0.16, attack: 6 },
    { type: "sine", from: 1760, to: 1760, ms: 220, gain: 0.09, delay: 55, attack: 8 },
  ],
};

export interface FeedbackSettings {
  volume: number;
  muted: boolean;
  haptics: boolean;
}

type Ctx = Pick<AudioContext, "currentTime" | "destination" | "createOscillator" | "createGain" | "createBuffer" | "createBufferSource" | "createBiquadFilter" | "createDynamicsCompressor" | "createStereoPanner" | "sampleRate" | "resume" | "state">;

/** Sounds playing at once at most: more world sounds than this are dropped, interface cues never. */
const MAX_VOICES = 24;
/** Fade to silence after a sound's own length, s. */
const TAIL_S = 0.02;
/** Level of the whole mix ahead of the limiter. */
const MASTER = 2;

export class Feedback {
  private ctx: Ctx | null = null;
  private lastVibrate = -1e9;
  /** Everything goes through one limiter, so a crowd of sounds never clips. */
  private out: AudioNode | null = null;
  private world: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = 0;

  constructor(
    private readonly settings: () => FeedbackSettings,
    private readonly makeContext: () => Ctx | null = () => (typeof AudioContext !== "undefined" ? new AudioContext() : null),
    private readonly vibrate: ((p: number | number[]) => boolean) | null = typeof navigator !== "undefined" && typeof navigator.vibrate === "function" ? (p) => navigator.vibrate(p) : null,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Call from a user gesture: browsers start audio only then. */
  unlock(): void {
    if (!this.ctx) this.ctx = this.makeContext();
    // Also "interrupted", which Safari has after a call or another app.
    if (this.ctx && this.ctx.state !== "running" && this.ctx.state !== "closed") void this.ctx.resume().catch(() => {});
  }

  get canVibrate(): boolean {
    return this.vibrate !== null;
  }

  cue(name: Cue, at: CueAt = {}): void {
    const s = this.settings();
    const pattern = HAPTICS[name];
    if (pattern !== undefined && s.haptics && this.vibrate && this.now() - this.lastVibrate >= 250) {
      this.lastVibrate = this.now();
      this.vibrate(pattern);
    }
    const loud = s.volume * (at.gain ?? 1);
    if (s.muted || loud <= 0.001 || !this.ctx || this.ctx.state !== "running") return;
    if (at.gain !== undefined && this.voices >= MAX_VOICES) return;
    const t0 = this.ctx.currentTime;
    // Sounds of the world go through their own node, so that leaving a room can cut them.
    let to = at.gain === undefined ? this.output() : this.worldOutput();
    if (at.pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, at.pan));
      p.connect(to);
      to = p;
    }
    for (const tone of CUES[name]) this.tone(tone, t0, loud, at.pitch ?? 1, to);
  }

  private output(): AudioNode {
    if (!this.out) {
      const c = this.ctx!.createDynamicsCompressor();
      c.connect(this.ctx!.destination);
      const g = this.ctx!.createGain();
      g.gain.value = MASTER;
      g.connect(c);
      this.out = g;
    }
    return this.out;
  }

  private worldOutput(): AudioNode {
    if (!this.world) {
      this.world = this.ctx!.createGain();
      this.world.connect(this.output());
    }
    return this.world;
  }

  /** For sound that goes on, like the background of the rooms; null until the player has touched the page. */
  speaker(): { ctx: Ctx; out: AudioNode; volume: number } | null {
    const { muted, volume } = this.settings();
    return this.ctx && { ctx: this.ctx, out: this.output(), volume: muted ? 0 : volume };
  }

  /** Cuts the sounds of the world that are playing or about to: nothing sounds after leaving. */
  hush(): void {
    this.world?.disconnect();
    this.world = null;
  }

  /** One second of noise, made once and read from a random place each time. */
  private noiseBuffer(): AudioBuffer {
    if (!this.noise) {
      const ctx = this.ctx!;
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  private tone(tn: Tone, t0: number, volume: number, pitch: number, to: AudioNode): void {
    const ctx = this.ctx!;
    const start = t0 + (tn.delay ?? 0) / 1000;
    const end = start + tn.ms / 1000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    const peak = Math.max(0.0002, tn.gain * volume);
    g.gain.exponentialRampToValueAtTime(peak, start + Math.min(tn.attack ?? 10, tn.ms * 0.6) / 1000);
    // Down to a whisper by the end, then to nothing: no click, and the sound keeps its length.
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.05), end);
    g.gain.linearRampToValueAtTime(0, end + TAIL_S);
    g.connect(to);
    let into: AudioNode = g;
    if (tn.filter) {
      const f = ctx.createBiquadFilter();
      f.type = tn.filter.type;
      f.Q.value = tn.filter.q ?? 0.7;
      f.frequency.setValueAtTime(tn.filter.from * pitch, start);
      f.frequency.exponentialRampToValueAtTime(tn.filter.to * pitch, end);
      f.connect(g);
      into = f;
    }
    let src: AudioScheduledSourceNode;
    if (tn.type === "noise") {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer();
      n.connect(into);
      n.start(start, Math.random() * Math.max(0, 1 - tn.ms / 1000));
      src = n;
    } else {
      const o = ctx.createOscillator();
      o.type = tn.type;
      o.frequency.setValueAtTime(tn.from * pitch, start);
      o.frequency.linearRampToValueAtTime(tn.to * pitch, end);
      o.connect(into);
      o.start(start);
      src = o;
    }
    this.voices++;
    src.onended = () => {
      this.voices--;
      g.disconnect();
    };
    src.stop(end + TAIL_S);
  }
}
