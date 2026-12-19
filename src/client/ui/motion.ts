// Motion system (redesign-game-ui D7): one inventory of every animation with its budget, Web
// Animations on transform and opacity only, interruptible (finishAll), fixed animation slots, and a
// reduced-motion mode in which everything is a short crossfade.

export type MotionKind = "screen" | "moment" | "tap" | "ambient";

export interface MotionSpec {
  kind: MotionKind;
  /** Wall time of the animation itself, ms. */
  durationMs: number;
  /** Elements this animation may animate at once (counts against the slot pool). */
  elements: number;
  /** Hold after the animation (banners), ms; part of the phase-moment limit. */
  holdMs?: number;
  /** Keyframes in full motion. Only transform and opacity. */
  keyframes: Keyframe[];
  easing: string;
  /** Reduced motion: replaced by a crossfade of this duration (0 = skipped). */
  reducedMs: number;
}

const OUT = "cubic-bezier(.2,.8,.2,1)";
const PUNCH = "cubic-bezier(.34,1.7,.6,1)";
const IN = "cubic-bezier(.5,0,1,1)";

export const MOTION = {
  tap: { kind: "tap", durationMs: 100, elements: 1, keyframes: [{ transform: "translateY(0)" }, { transform: "translateY(4px)" }, { transform: "translateY(0)" }], easing: OUT, reducedMs: 0 },
  screenIn: { kind: "screen", durationMs: 180, elements: 1, keyframes: [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 120 },
  screenOut: { kind: "screen", durationMs: 120, elements: 1, keyframes: [{ opacity: 1 }, { opacity: 0 }], easing: IN, reducedMs: 120 },
  wipe: { kind: "screen", durationMs: 240, elements: 1, keyframes: [{ transform: "translateX(-120%) skewX(-14deg)" }, { transform: "translateX(120%) skewX(-14deg)" }], easing: OUT, reducedMs: 0 },
  wipeShort: { kind: "moment", durationMs: 120, elements: 1, keyframes: [{ transform: "translateX(-120%) skewX(-14deg)" }, { transform: "translateX(120%) skewX(-14deg)" }], easing: OUT, reducedMs: 0 },
  punch: { kind: "moment", durationMs: 240, elements: 1, keyframes: [{ opacity: 0, transform: "scale(1.15)" }, { opacity: 1, transform: "scale(1)" }], easing: PUNCH, reducedMs: 150 },
  starburstIn: { kind: "moment", durationMs: 200, elements: 1, holdMs: 550, keyframes: [{ opacity: 0, transform: "scale(.4) rotate(-6deg)" }, { opacity: 1, transform: "scale(1) rotate(0deg)" }], easing: PUNCH, reducedMs: 150 },
  starburstOut: { kind: "moment", durationMs: 150, elements: 1, keyframes: [{ opacity: 1 }, { opacity: 0 }], easing: IN, reducedMs: 150 },
  confetti: { kind: "moment", durationMs: 900, elements: 1, keyframes: [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: "translate(40px,160px) rotate(540deg)" }], easing: "linear", reducedMs: 0 },
  ledFlip: { kind: "ambient", durationMs: 100, elements: 1, keyframes: [{ transform: "scaleY(.6)" }, { transform: "scaleY(1)" }], easing: OUT, reducedMs: 0 },
  bannerIn: { kind: "moment", durationMs: 240, elements: 1, holdMs: 1200, keyframes: [{ opacity: 0, transform: "translateY(-40px) rotate(-3deg)" }, { opacity: 1, transform: "rotate(-3deg)" }], easing: PUNCH, reducedMs: 150 },
  revealIn: { kind: "moment", durationMs: 240, elements: 1, holdMs: 1360, keyframes: [{ opacity: 0, transform: "scale(1.15) skew(-4deg)" }, { opacity: 1, transform: "skew(-4deg)" }], easing: PUNCH, reducedMs: 150 },
  countUp: { kind: "moment", durationMs: 600, elements: 1, keyframes: [{ opacity: 1 }, { opacity: 1 }], easing: "linear", reducedMs: 0 },
  jolt: { kind: "moment", durationMs: 66, elements: 1, keyframes: [{ transform: "translate(0,0)" }, { transform: "translate(3px,-2px)" }, { transform: "translate(0,0)" }], easing: "linear", reducedMs: 0 },
} satisfies Record<string, MotionSpec>;

export type MotionName = keyof typeof MOTION;

/** Limits checked by tests (D7, D14). */
export const LIMITS = { screenMs: 240, momentMs: 1600, reducedMs: 150 } as const;

/** Fixed animation slots per context (D7). A request beyond the free slots is skipped, never queued. */
export const SLOTS = { hud: 3, moment: 13, results: 36, title: 20 } as const;
export type SlotContext = keyof typeof SLOTS;

export class SlotPool {
  private used: Record<SlotContext, number> = { hud: 0, moment: 0, results: 0, title: 0 };
  /** Takes up to `n` slots and returns how many were granted. */
  take(ctx: SlotContext, n: number): number {
    const free = SLOTS[ctx] - this.used[ctx];
    const got = Math.max(0, Math.min(n, free));
    this.used[ctx] += got;
    return got;
  }
  give(ctx: SlotContext, n: number): void {
    this.used[ctx] = Math.max(0, this.used[ctx] - n);
  }
  inUse(ctx: SlotContext): number {
    return this.used[ctx];
  }
  /** Animations allowed at once during a round (HUD and moment slots together). */
  static roundMax(): number {
    return SLOTS.hud + SLOTS.moment;
  }
}

// ---- Reduced motion ------------------------------------------------------------------------------

export type ReduceMotionSetting = "system" | "on" | "off";
let setting: ReduceMotionSetting = "system";

export function setReduceMotion(s: ReduceMotionSetting): void {
  setting = s;
}

export function reducedMotion(): boolean {
  if (setting === "on") return true;
  if (setting === "off") return false;
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The keyframes and timing actually used for a motion, after the reduced-motion rule. */
export function resolve(name: MotionName, reduced = reducedMotion()): { keyframes: Keyframe[]; durationMs: number; easing: string } | null {
  const m: MotionSpec = MOTION[name];
  if (!reduced) return { keyframes: m.keyframes, durationMs: m.durationMs, easing: m.easing };
  if (m.reducedMs === 0) return null;
  const opacities = m.keyframes.map((k) => (typeof k.opacity === "number" ? k.opacity : 1));
  const from = opacities[0] ?? 1;
  const to = opacities[opacities.length - 1] ?? 1;
  return { keyframes: [{ opacity: from === to ? 0 : from }, { opacity: from === to ? 1 : to }], durationMs: m.reducedMs, easing: "linear" };
}

// ---- Running animations ---------------------------------------------------------------------------

const running = new Set<Animation>();

/** Plays a motion on an element; resolves when it ends (at once when skipped or unsupported). */
export function play(el: Element, name: MotionName, opts: { delayMs?: number; reduced?: boolean; keyframes?: Keyframe[] } = {}): Promise<void> {
  const r = resolve(name, opts.reduced);
  if (!r || typeof (el as HTMLElement).animate !== "function") return Promise.resolve();
  // Per-element variants (confetti directions) keep the inventory's timing; reduced motion ignores them.
  const frames = opts.keyframes && !(opts.reduced ?? reducedMotion()) ? opts.keyframes : r.keyframes;
  const a = (el as HTMLElement).animate(frames, { duration: r.durationMs, easing: r.easing, delay: opts.delayMs ?? 0, fill: "both" });
  running.add(a);
  const done = () => {
    running.delete(a);
  };
  return a.finished.then(done, done);
}

/** Ends every running animation in its final state (a new navigation never stacks on an old one). */
export function finishAll(): void {
  for (const a of [...running]) {
    try {
      a.finish();
    } catch {
      a.cancel();
    }
    running.delete(a);
  }
}

export function runningCount(): number {
  return running.size;
}
