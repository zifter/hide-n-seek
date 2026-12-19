// Player settings kept in the browser between visits (player-controls).
export interface Settings {
  mouseSensitivity: number; // 0.2 .. 3, multiplier
  touchSensitivity: number; // 0.2 .. 3, multiplier
  invertY: boolean;
  toggleCrouch: boolean;
  showFps: boolean;
}

export const DEFAULT_SETTINGS: Settings = { mouseSensitivity: 1, touchSensitivity: 1, invertY: false, toggleCrouch: false, showFps: false };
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
