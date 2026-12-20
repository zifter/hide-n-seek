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

/** A guarded adapter over sessionStorage (or memory, where it is denied, throws or is full). */
export function guardedSessionStore(get: () => Storage | undefined = () => globalThis.sessionStorage): GuardedStore {
  const mem = new Map<string, string>();
  let store: Storage | undefined;
  let persistent = false;
  try {
    store = get();
    const k = "nooks:probe";
    store?.setItem(k, "1");
    persistent = store?.getItem(k) === "1";
    store?.removeItem(k);
  } catch {
    persistent = false;
  }
  if (!persistent) store = undefined;
  const g: GuardedStore = {
    get persistent() {
      return persistent;
    },
    getItem: (k) => {
      try {
        return store ? store.getItem(k) : (mem.get(k) ?? null);
      } catch {
        return mem.get(k) ?? null;
      }
    },
    setItem: (k, v) => void g.set(k, v),
    removeItem: (k) => {
      mem.delete(k);
      try {
        store?.removeItem(k);
      } catch {
        // ignore
      }
    },
    set: (k, v) => {
      mem.set(k, v);
      if (!store) return false;
      try {
        store.setItem(k, v);
        return store.getItem(k) === v;
      } catch {
        // Full or denied now (a late failure): nothing persists from here on.
        persistent = false;
        return false;
      }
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
