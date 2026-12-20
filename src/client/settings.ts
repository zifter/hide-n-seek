// Device settings kept in localStorage.
import type { Quality } from "./scene/stage";

const KEY = "nooks:settings";

export interface Settings {
  quality: Quality;
}

/** Phones and tablets start on Low (spec game-rendering, phone default). */
export function isTouchDevice(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
}

export function loadSettings(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
  } catch {
    // ignore
  }
  return { quality: saved.quality === "high" || saved.quality === "low" ? saved.quality : isTouchDevice() ? "low" : "high" };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}
