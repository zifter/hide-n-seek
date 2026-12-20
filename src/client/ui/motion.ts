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

// Interface v3 motion rules: opacity plus a short move (8 px), ease-out in, ease-in out at about
// 0.7 of the in time; scale only for a press; no overshoot, no skew, no loops.
const OUT = "cubic-bezier(.2,.7,.2,1)";
const IN = "cubic-bezier(.4,0,1,1)";

export const MOTION = {
  tap: { kind: "tap", durationMs: 90, elements: 1, keyframes: [{ transform: "scale(1)" }, { transform: "scale(.97)" }, { transform: "scale(1)" }], easing: OUT, reducedMs: 0 },
  screenIn: { kind: "screen", durationMs: 220, elements: 1, keyframes: [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 120 },
  screenOut: { kind: "screen", durationMs: 150, elements: 1, keyframes: [{ opacity: 1 }, { opacity: 0 }], easing: IN, reducedMs: 120 },
  /** The scene darkens under the round-end line (and quicker after a catch freeze). */
  dim: { kind: "screen", durationMs: 240, elements: 1, keyframes: [{ opacity: 0 }, { opacity: 1 }], easing: OUT, reducedMs: 0 },
  dimShort: { kind: "moment", durationMs: 120, elements: 1, keyframes: [{ opacity: 0 }, { opacity: 1 }], easing: OUT, reducedMs: 0 },
  plateIn: { kind: "moment", durationMs: 160, elements: 1, keyframes: [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 150 },
  cardIn: { kind: "moment", durationMs: 220, elements: 1, keyframes: [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 150 },
  hitMark: { kind: "moment", durationMs: 120, elements: 1, holdMs: 240, keyframes: [{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1)" }], easing: OUT, reducedMs: 0 },
  plateOut: { kind: "moment", durationMs: 110, elements: 1, keyframes: [{ opacity: 1 }, { opacity: 0 }], easing: IN, reducedMs: 110 },
  bannerIn: { kind: "moment", durationMs: 160, elements: 1, holdMs: 1040, keyframes: [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 150 },
  revealIn: { kind: "moment", durationMs: 220, elements: 1, holdMs: 1380, keyframes: [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], easing: OUT, reducedMs: 150 },
  /** A refused letter in the code cells: one small sideways nudge. */
  nudge: { kind: "moment", durationMs: 90, elements: 1, keyframes: [{ transform: "translateX(0)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }], easing: "linear", reducedMs: 0 },
} as const satisfies Record<string, MotionSpec>;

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
