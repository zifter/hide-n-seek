// Returning players get the new build (build-version-refresh). The server tells its build in the
// welcome and in /api/features. When it differs from this page's build:
// - at a safe moment (title, lobby, results) the page reloads itself, at most once per server
//   build (a stale edge copy of index.html must not loop the reload);
// - mid-round it never reloads: it shows a "new version" prompt, and reloads as soon as the round
//   is over (lobby or results), or when the player taps the prompt.
// A reload keeps the tab's session (sessionStorage), so the room rejoins the same player and seat.
import { isOtherBuild } from "../../shared/build";

export interface VersionDeps {
  /** This page's build. */
  build: string;
  reload(): void;
  /** Shows (or hides with null) the "new version" prompt; `reload` reloads now. */
  prompt(serverBuild: string | null): void;
  /** Per-tab memory of the server build this tab already reloaded for. */
  store: Pick<Storage, "getItem" | "setItem">;
}

const RELOADED_KEY = "nooks:reloadedFor";

export class VersionWatch {
  /** A newer server build seen, not yet reloaded for. */
  pending: string | null = null;
  private safe = true;

  constructor(private readonly deps: VersionDeps) {}

  /** The server's build, from a welcome or /api/features; `safe` = no round is being played here. */
  server(build: string | undefined | null, safe: boolean): void {
    this.safe = safe;
    if (!isOtherBuild(this.deps.build, build)) {
      this.pending = null;
      this.deps.prompt(null);
      return;
    }
    this.pending = build!;
    this.maybeReload();
  }

  /** The room's phase changed: reload now if an update waits and this is a safe moment. */
  phase(safe: boolean): void {
    this.safe = safe;
    if (this.pending) this.maybeReload();
  }

  /** The player tapped the prompt. */
  reloadNow(): void {
    if (this.pending) this.deps.store.setItem(RELOADED_KEY, this.pending);
    this.deps.reload();
  }

  private maybeReload(): void {
    const b = this.pending!;
    if (!this.safe || this.deps.store.getItem(RELOADED_KEY) === b) {
      // Mid-round, or this tab already reloaded for this build and still got the old page: ask.
      this.deps.prompt(b);
      return;
    }
    this.deps.store.setItem(RELOADED_KEY, b);
    this.deps.reload();
  }
}

/** Phases in which a reload interrupts nothing: no round is being played. */
export function isSafePhase(phase: string | undefined | null): boolean {
  return phase !== "hiding" && phase !== "seeking";
}
