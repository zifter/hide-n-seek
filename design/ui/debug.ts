// Debug flag and frame probe (redesign-game-ui D11, D14). `?debug=1` turns debug on for the tab,
// `?debug=0` turns it off; development builds are always debug. Without it there is no FPS line, no
// graphics stats line, no developer settings and no window.__nooksDebug, whatever was saved before.

const KEY = "nooks:debug";

export interface DebugState {
  enabled: boolean;
  fps: boolean;
  stats: boolean;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function session(): Store | null {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

let state: DebugState = { enabled: false, fps: false, stats: false };

/** Reads the flag from the URL (remembered for the tab) and the build mode. */
export function initDebug(search: string = typeof location !== "undefined" ? location.search : "", dev: boolean = import.meta.env?.DEV === true, store: Store | null = session()): DebugState {
  const q = new URLSearchParams(search).get("debug");
  if (q === "1") store?.setItem(KEY, "1");
  if (q === "0") store?.removeItem(KEY);
  const enabled = dev || store?.getItem(KEY) === "1";
  let toggles = { fps: false, stats: false };
  try {
    toggles = { ...toggles, ...(JSON.parse(store?.getItem(`${KEY}:toggles`) ?? "{}") as Partial<typeof toggles>) };
  } catch {
    // ignore
  }
  state = { enabled, fps: enabled && toggles.fps === true, stats: enabled && toggles.stats === true };
  return state;
}

export function debugState(): DebugState {
  return state;
}

/** Developer toggles, per tab; ignored without the flag. */
export function setDebugToggle(key: "fps" | "stats", on: boolean, store: Store | null = session()): void {
  if (!state.enabled) return;
  state = { ...state, [key]: on };
  store?.setItem(`${KEY}:toggles`, JSON.stringify({ fps: state.fps, stats: state.stats }));
}

// ---- Frame probe ----------------------------------------------------------------------------------

export type FrameTag = "none" | "catch" | "caught" | "roundEnd" | "results" | "title";

interface Series {
  ui: number[];
  maxFrame: number;
  writes: number;
  timeMs: number;
}

const CAP = 200_000;

/** Interface time per frame, tagged by the phase moment running, kept for the whole session. */
export class FrameProbe {
  private series = new Map<FrameTag, Series>();
  private writesThisFrame = 0;

  /** Counts a DOM write made by the interface during the current frame. */
  write(): void {
    this.writesThisFrame++;
  }

  /** Records one frame: interface work (ms) and the whole frame time (ms). */
  frame(tag: FrameTag, uiMs: number, frameMs: number): void {
    let s = this.series.get(tag);
    if (!s) this.series.set(tag, (s = { ui: [], maxFrame: 0, writes: 0, timeMs: 0 }));
    if (s.ui.length < CAP) s.ui.push(uiMs);
    s.maxFrame = Math.max(s.maxFrame, frameMs);
    s.writes += this.writesThisFrame;
    s.timeMs += frameMs;
    this.writesThisFrame = 0;
  }

  report(): Record<string, { frames: number; median: number; p95: number; max: number; maxFrameMs: number; domWritesPerSec: number }> {
    const out: ReturnType<FrameProbe["report"]> = {};
    for (const [tag, s] of this.series) {
      const sorted = [...s.ui].sort((a, b) => a - b);
      const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
      out[tag] = { frames: sorted.length, median: q(0.5), p95: q(0.95), max: sorted[sorted.length - 1] ?? 0, maxFrameMs: s.maxFrame, domWritesPerSec: s.timeMs > 0 ? (s.writes * 1000) / s.timeMs : 0 };
    }
    return out;
  }
}
