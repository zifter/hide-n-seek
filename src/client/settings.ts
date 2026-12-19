// Player settings kept in the browser between visits (player-controls).
import type { QualitySetting } from "./art/quality";

export interface Settings {
  mouseSensitivity: number; // 0.2 .. 3, multiplier
  touchSensitivity: number; // 0.2 .. 3, multiplier
  invertY: boolean;
  toggleCrouch: boolean;
  showFps: boolean;
  /** Rendering quality (rich-house-art D8). */
  quality: QualitySetting;
  /** Dev stats overlay: draw calls, triangles, GPU memory by category. */
  showStats: boolean;
  /** Interface sound volume 0..1 and mute (redesign-game-ui D9). */
  volume: number;
  muted: boolean;
  /** Vibration on supported phones, on by default (D6). */
  haptics: boolean;
  /** Reduce motion: follow the system, or force on or off (D7). */
  reduceMotion: "system" | "on" | "off";
}

export const DEFAULT_SETTINGS: Settings = { mouseSensitivity: 1, touchSensitivity: 1, invertY: false, toggleCrouch: false, showFps: false, quality: "auto", showStats: false, volume: 0.7, muted: false, haptics: true, reduceMotion: "system" };
const KEY = "nooks:settings";

export function loadSettings(store: Pick<Storage, "getItem"> | null = safe()): Settings {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const o = JSON.parse(raw) as Partial<Settings>;
    const clampNum = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0.2, Math.min(3, v)) : d);
    return {
      mouseSensitivity: clampNum(o.mouseSensitivity, 1),
      touchSensitivity: clampNum(o.touchSensitivity, 1),
      invertY: o.invertY === true,
      toggleCrouch: o.toggleCrouch === true,
      showFps: o.showFps === true,
      quality: o.quality === "low" || o.quality === "medium" || o.quality === "high" ? o.quality : "auto",
      showStats: o.showStats === true,
      volume: typeof o.volume === "number" && Number.isFinite(o.volume) ? Math.max(0, Math.min(1, o.volume)) : 0.7,
      muted: o.muted === true,
      haptics: o.haptics !== false,
      reduceMotion: o.reduceMotion === "on" || o.reduceMotion === "off" ? o.reduceMotion : "system",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings, store: Pick<Storage, "setItem"> | null = safe()): void {
  store?.setItem(KEY, JSON.stringify(s));
}

function safe(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}
