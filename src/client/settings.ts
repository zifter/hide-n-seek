// Device settings kept in localStorage.
import { QUALITY_SETTINGS, type QualitySetting } from "./scene/quality";

const KEY = "nooks:settings";

export type ReduceMotion = "system" | "on" | "off";

export interface Settings {
  quality: QualitySetting;
  mouseSensitivity: number;
  touchSensitivity: number;
  invertY: boolean;
  reduceMotion: ReduceMotion;
  /** Sound volume 0..1, mute and vibration (spec game-ui, settings). */
  volume: number;
  muted: boolean;
  haptics: boolean;
}

/** `?touch=1`: the touch controls on a desktop, worked with the mouse. */
export function touchForced(): boolean {
  return typeof location !== "undefined" && new URLSearchParams(location.search).get("touch") === "1";
}

/** Phones and tablets: coarse pointer, or `?touch=1` to try the touch controls on a desktop. */
export function isTouchDevice(): boolean {
  if (touchForced()) return true;
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
}

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

export function loadSettings(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
  } catch {
    // ignore
  }
  return {
    quality: QUALITY_SETTINGS.includes(saved.quality as QualitySetting) ? saved.quality! : "auto",
    mouseSensitivity: clamp(saved.mouseSensitivity, 0.2, 3, 1),
    touchSensitivity: clamp(saved.touchSensitivity, 0.2, 3, 1),
    invertY: saved.invertY === true,
    reduceMotion: saved.reduceMotion === "on" || saved.reduceMotion === "off" ? saved.reduceMotion : "system",
    volume: clamp(saved.volume, 0, 1, 0.7),
    muted: saved.muted === true,
    haptics: saved.haptics !== false,
  };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}
