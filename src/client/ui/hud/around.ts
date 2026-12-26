// What the marks over the scene keep clear of, measured where it is really drawn: the buttons and the stick of the touch
// layer, the lines and tiles of the HUD, and the notch. The places come from CSS (role, screen size, safe area, language),
// so numbers kept in the code would go stale.
import type { Around, Plate } from "./marks";

/** Everything with a place of its own; containers are not, their children are. */
const PLACES = ".touch:not([hidden]) .tbtn, .touch:not([hidden]) .joy-base, .hud:not([hidden]) :is(.stat, .hud-feed, .hud-timer, .hud-phase, .hud-loading, .hud-coins, .hud-hint, .act, .hud-spectator), .moments :is(.banner-text, .catch-line, .reveal-card)";
/** Buttons come and go with what the player does; this often is soon enough, ms. */
const AGAIN_MS = 150;

export class AroundMarks {
  private at = -Infinity;
  private size = "";
  private last: Around = { plates: [], left: 0, right: 0 };

  /** `root` holds the HUD and the touch layer, and fills the screen. */
  constructor(private readonly root: HTMLElement) {}

  look(now: number, width: number, height: number): Around {
    const size = `${width}x${height}`;
    if (size === this.size && now - this.at < AGAIN_MS) return this.last;
    this.at = now;
    this.size = size;
    const r = this.root.getBoundingClientRect();
    const plates: Plate[] = [];
    for (const el of this.root.querySelectorAll(PLACES)) {
      const b = el.getBoundingClientRect();
      if (b.width && b.height) plates.push({ x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, w: b.width, h: b.height });
    }
    // The touch layer's padding is the safe area.
    const touch = this.root.querySelector(".touch");
    const cs = touch && getComputedStyle(touch);
    this.last = { plates, left: parseFloat(cs?.paddingLeft ?? "") || 0, right: parseFloat(cs?.paddingRight ?? "") || 0 };
    return this.last;
  }
}
