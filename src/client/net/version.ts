// Returning players get the new build (build-version-refresh). The server tells its build in the
// welcome and in /api/features. When it differs from this page's build:
// - at a safe moment (title, lobby, results) the page reloads itself, but only when it can remember
//   that it did (a stale edge copy of index.html must not loop the reload): each build gets one
//   automatic attempt, and at most MAX_AUTO_RELOADS attempts happen until a matching build is
//   confirmed; otherwise it asks;
// - mid-round it never reloads: it shows a "new version" prompt and reloads as soon as the round is
//   over (lobby or results), or when the player taps the prompt.
// A reload keeps the tab's session (the token in sessionStorage), so the room rejoins the same
// player and seat; where that storage cannot persist, the page asks instead of reloading.
import { isOtherBuild } from "../../shared/build";

/** Storage that never throws; `set` reports whether the value really persisted. */
export interface GuardedStore {
  /** Whether writes persist across a reload (a probe write and read back succeeded). */
  readonly persistent: boolean;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  /** Writes and reads back: true only when the value is stored. */
  set(k: string, v: string): boolean;
}

/**
 * A guarded adapter over sessionStorage. It never throws. Reads see this page's own writes and
 * deletions first (an in-memory overlay), then the real storage, which stays readable even when
 * writes fail (a full quota still lets a stored seat token be read). `persistent` says whether
 * writes reach the real storage; it turns off at the first failed write.
 */
export function guardedSessionStore(get: () => Storage | undefined = () => globalThis.sessionStorage): GuardedStore {
  /** Pending writes (a string) and deletions (null) of this page. */
  const overlay = new Map<string, string | null>();
  let store: Storage | undefined;
  let persistent = false;
  try {
    store = get();
  } catch {
    store = undefined;
  }
  if (store) {
    try {
      const k = "nooks:probe";
      store.setItem(k, "1");
      persistent = store.getItem(k) === "1";
      store.removeItem(k);
    } catch {
      persistent = false;
    }
  }
  const read = (k: string): string | null => {
    if (overlay.has(k)) return overlay.get(k)!;
    try {
      return store ? store.getItem(k) : null;
    } catch {
      return null;
    }
  };
  const g: GuardedStore = {
    get persistent() {
      return persistent;
    },
    getItem: read,
    setItem: (k, v) => void g.set(k, v),
    removeItem: (k) => {
      overlay.set(k, null);
      try {
        store?.removeItem(k);
      } catch {
        persistent = false;
      }
    },
    set: (k, v) => {
      overlay.set(k, v);
      if (!store || !persistent) return false;
      try {
        store.setItem(k, v);
        if (store.getItem(k) === v) return true;
      } catch {
        // full or denied now (a late failure)
      }
      persistent = false;
      return false;
    },
  };
  return g;
}

export interface VersionDeps {
  /** This page's build. */
  build: string;
  reload(): void;
  /** Shows (or hides with null) the "new version" prompt. */
  prompt(serverBuild: string | null): void;
  /** The tab's session storage (also holds the room token, so a reload rejoins the seat). */
  store: GuardedStore;
}

const ATTEMPTS_KEY = "nooks:reloadAttempts";
/** Automatic reloads until a matching build is confirmed; then it asks. */
export const MAX_AUTO_RELOADS = 2;

export class VersionWatch {
  /** A different server build seen, not yet running here. */
  pending: string | null = null;
  private safe = true;

  constructor(private readonly deps: VersionDeps) {}

  /** The server's build, from a welcome or the title's /api/features; `safe` = no round is being played here. */
  server(build: string | undefined | null, safe: boolean): void {
    this.safe = safe;
    if (!build) return;
    if (!isOtherBuild(this.deps.build, build)) {
      // This page runs the server's build: a confirmed match ends any attempt series.
      this.pending = null;
      this.deps.prompt(null);
      if (build === this.deps.build && this.attempts().length) this.deps.store.set(ATTEMPTS_KEY, "[]");
      return;
    }
    this.pending = build;
    this.maybeReload();
  }

  /** The phase changed (a room update, or the title shown): reload now if an update waits and this is safe. */
  phase(safe: boolean): void {
    this.safe = safe;
    if (this.pending) this.maybeReload();
  }

  /** The player tapped the prompt. */
  reloadNow(): void {
    this.deps.reload();
  }

  private attempts(): string[] {
    try {
      const v = JSON.parse(this.deps.store.getItem(ATTEMPTS_KEY) ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }

  private maybeReload(): void {
    const b = this.pending!;
    const tried = this.attempts();
    const auto = this.safe && this.deps.store.persistent && !tried.includes(b) && tried.length < MAX_AUTO_RELOADS;
    // The attempt must be remembered before reloading, or a stale page would reload forever.
    if (!auto || !this.deps.store.set(ATTEMPTS_KEY, JSON.stringify([...tried, b]))) {
      this.deps.prompt(b);
      return;
    }
    this.deps.reload();
  }
}

/** Phases in which a reload interrupts nothing: no round is being played. */
export function isSafePhase(phase: string | undefined | null): boolean {
  return phase !== "hiding" && phase !== "seeking";
}
