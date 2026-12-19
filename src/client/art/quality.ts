// Quality levels and Auto (rich-house-art D8). Auto starts at Medium on phones and High on
// desktops and steps down one level when the median frame time over a sliding 5 s window is above
// 1000/30 ms; it skips the first 3 s after loading or a change, steps down at most twice per
// session and never steps up.
export type QualitySetting = "auto" | "low" | "medium" | "high";
export type QualityLevel = "low" | "medium" | "high";

export interface QualityParams {
  /** Multiplies the device pixel ratio (Low renders at 0.75 of CSS pixels). */
  renderScale: number;
  maxDpr: number;
  shadows: "none" | "static" | "dynamic";
  shadowMapSize: number;
  pointLights: number;
  clutterDistance: number;
  aa: "none" | "fxaa" | "msaa";
  /** Lambert on Low/Medium, Standard (roughness) on High. */
  standardMaterials: boolean;
}

export const QUALITY: Record<QualityLevel, QualityParams> = {
  low: { renderScale: 0.75, maxDpr: 1, shadows: "none", shadowMapSize: 0, pointLights: 0, clutterDistance: 8, aa: "none", standardMaterials: false },
  medium: { renderScale: 1, maxDpr: 1.5, shadows: "static", shadowMapSize: 1024, pointLights: 0, clutterDistance: 14, aa: "fxaa", standardMaterials: false },
  high: { renderScale: 1, maxDpr: 2, shadows: "dynamic", shadowMapSize: 2048, pointLights: 4, clutterDistance: 25, aa: "msaa", standardMaterials: true },
};

export const AUTO = { windowMs: 5_000, graceMs: 3_000, thresholdMs: 1000 / 30, maxSteps: 2 } as const;

export function initialLevel(setting: QualitySetting, phone: boolean): QualityLevel {
  if (setting !== "auto") return setting;
  return phone ? "medium" : "high";
}

const lower: Record<QualityLevel, QualityLevel | null> = { high: "medium", medium: "low", low: null };

/** Auto step-down controller. Feed it every frame's time; it returns a new level when it steps. */
export class AutoQuality {
  level: QualityLevel;
  steps = 0;
  private samples: { at: number; ms: number }[] = [];
  private graceUntil: number;

  constructor(
    start: QualityLevel,
    now: number,
    private enabled = true,
  ) {
    this.level = start;
    this.graceUntil = now + AUTO.graceMs;
  }

  /** After loading or a manual change: restart the grace period and the window. */
  reset(now: number, level?: QualityLevel, enabled = this.enabled): void {
    if (level) this.level = level;
    this.enabled = enabled;
    this.samples = [];
    this.graceUntil = now + AUTO.graceMs;
  }

  frame(now: number, frameMs: number): QualityLevel | null {
    if (!this.enabled || now < this.graceUntil) return null;
    this.samples.push({ at: now, ms: frameMs });
    while (this.samples.length && this.samples[0]!.at < now - AUTO.windowMs) this.samples.shift();
    // Judge only a full window.
    if (!this.samples.length || this.samples[0]!.at > now - AUTO.windowMs + 250) return null;
    const sorted = this.samples.map((s) => s.ms).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    if (median <= AUTO.thresholdMs || this.steps >= AUTO.maxSteps) return null;
    const next = lower[this.level];
    if (!next) return null;
    this.level = next;
    this.steps++;
    this.reset(now);
    return next;
  }
}
