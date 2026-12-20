// Screen router (redesign-game-ui D2): one current screen, a stack of menu screens for Back, and a
// stack of overlays. Transitions run through motion.ts; a new navigation first finishes every
// running transition, so double taps never leave parts of an old screen behind.
import { finishAll, play } from "./motion";

export interface Screen {
  /** Root element of the screen, created by the factory. */
  el: HTMLElement;
  /** Called after the element is attached. */
  enter?(): void;
  /** Called before the element is removed (unsubscribe here). */
  leave?(): void;
}

export type ScreenFactory = () => Screen;

interface Entry {
  name: string;
  factory: ScreenFactory;
  screen: Screen;
}

export class Router {
  private current: Entry | null = null;
  private history: { name: string; factory: ScreenFactory }[] = [];
  private overlays: Entry[] = [];

  constructor(private readonly root: HTMLElement) {}

  get screenName(): string | null {
    return this.current?.name ?? null;
  }

  get overlayNames(): string[] {
    return this.overlays.map((o) => o.name);
  }

  /** Shows a screen. `push` keeps the previous one for Back (menus); otherwise history is reset. */
  show(name: string, factory: ScreenFactory, opts: { push?: boolean } = {}): Screen {
    finishAll();
    const prev = this.current;
    if (opts.push && prev) this.history.push({ name: prev.name, factory: prev.factory });
    else if (!opts.push) this.history = [];
    const screen = factory();
    screen.el.dataset.screen = name;
    this.current = { name, factory, screen };
    this.root.append(screen.el);
    screen.enter?.();
    if (prev) this.dispose(prev);
    void play(screen.el, "screenIn");
    return screen;
  }

  /** Opens an overlay on top of everything (settings, pause, errors). */
  open(name: string, factory: ScreenFactory): Screen {
    finishAll();
    const screen = factory();
    screen.el.dataset.overlay = name;
    this.overlays.push({ name, factory, screen });
    this.root.append(screen.el);
    screen.enter?.();
    void play(screen.el, "screenIn");
    return screen;
  }

  /** Closes the named overlay, or the top one. */
  close(name?: string): boolean {
    finishAll();
    const i = name ? this.overlays.findIndex((o) => o.name === name) : this.overlays.length - 1;
    if (i < 0) return false;
    const [o] = this.overlays.splice(i, 1);
    this.dispose(o!);
    return true;
  }

  /**
   * Back button: closes the top overlay, else returns to the previous menu screen. Returns false
   * when there is nothing to go back to (the app then decides, e.g. asks before leaving a room).
   */
  back(): boolean {
    if (this.close()) return true;
    const prev = this.history.pop();
    if (!prev) return false;
    const keep = this.history;
    this.show(prev.name, prev.factory, { push: false });
    this.history = keep;
    return true;
  }

  /** Removes everything (leaving the app or tests). */
  clear(): void {
    finishAll();
    for (const o of this.overlays.splice(0)) this.dispose(o, true);
    if (this.current) this.dispose(this.current, true);
    this.current = null;
    this.history = [];
  }

  private dispose(e: Entry, now = false): void {
    e.screen.leave?.();
    const el = e.screen.el;
    if (now) {
      el.remove();
      return;
    }
    // The leaving screen fades out; if another navigation comes first, finishAll() ends the fade and
    // the element is removed right away, so no stale nodes remain.
    void play(el, "screenOut").then(() => el.remove());
    el.setAttribute("aria-hidden", "true");
    el.style.pointerEvents = "none";
    if (typeof (el as HTMLElement).animate !== "function") el.remove();
  }
}
