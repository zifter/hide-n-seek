// The two small files that the room needs before its models. They are asked for together with the game
// code, not after it (improve-rendering D10), so this file must not import Babylon.js.
import type { Manifest } from "./assets";

/** The room HDRI (Poly Haven "Lebombo", CC0; see public/assets/env/LICENSE.md). */
export const ENVIRONMENT_URL = "/assets/env/room.env";
/** The room looks poorer for the whole visit without these files, so slow ones are waited for, but not for ever. */
const TIMEOUT_MS = 15_000;

export interface RoomFiles {
  manifest: Promise<Manifest>;
  /** Null if it failed or took too long. */
  environment: Promise<Blob | null>;
}

export function fetchRoomFiles(): RoomFiles {
  return { manifest: loadManifest(), environment: fetchEnvironment() };
}

/** Waits before asking again for a file that failed: a deploy may still be rolling it out. */
const RETRY_MS = [1000, 2000, 4000, 8000];

/** Downloads and reads a file, again after any error; throws after the last try or on abort. */
export async function fetchPatiently<T>(url: string, read: (res: Response) => Promise<T>, init: RequestInit = {}, waits: readonly number[] = RETRY_MS): Promise<T> {
  for (let i = 0; ; i++) {
    let error: unknown;
    try {
      const res = await fetch(url, init);
      if (res.ok) return await read(res);
      error = new Error(`HTTP ${res.status}`);
    } catch (e) {
      error = e;
    }
    if (i >= waits.length || init.signal?.aborted) throw error;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, waits[i]);
      init.signal?.addEventListener("abort", () => resolve(), { once: true });
    });
  }
}

async function fetchEnvironment(): Promise<Blob | null> {
  try {
    return await fetchPatiently(ENVIRONMENT_URL, (res) => res.blob(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    console.warn("room environment not downloaded", e);
    return null;
  }
}

/** Without it every model is a plain stand-in. */
async function loadManifest(url = "/assets/manifest.json"): Promise<Manifest> {
  try {
    const m = await fetchPatiently(url, (res) => res.json() as Promise<Partial<Manifest>>, { cache: "no-cache", signal: AbortSignal.timeout(TIMEOUT_MS) });
    const part = <T>(v: T | undefined) => (v && typeof v === "object" ? v : ({} as T));
    return { assets: part(m.assets), materials: part(m.materials) };
  } catch (e) {
    console.warn("manifest not downloaded", e);
    return { assets: {} };
  }
}
