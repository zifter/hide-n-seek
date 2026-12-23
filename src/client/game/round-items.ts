// The mousetraps and poppers of a round as this player knows them (spec room-economy), and what the cat has in hand. The
// server says what there is; this keeps what a picture needs a little longer: a trap that snapped, paper in the air.
import type { Vec3 } from "../../shared/geom";
import { ECONOMY } from "../../shared/constants";
import { crossesTrap, USABLE, type ItemEvent, type ItemsView, type Popper, type Trap, type UsableItem } from "../../shared/items";

/** How long a trap that has snapped stays to be seen, ms. */
export const SNAPPED_MS = ECONOMY.trapHoldMs;
/** Paper in the air after the pop, ms. */
const PAPER_MS = 1500;
/** A trap I ran into holds me from the same moment; the server has this long to say so, ms. */
const GUESS_MS = 500;

export interface DrawnTrap extends Trap {
  /** When it snapped, server ms; null while it is armed. */
  snapped: number | null;
}

export class RoundItems {
  /** What the cat has left. */
  have: Partial<Record<UsableItem, number>> = {};
  private chosen: UsableItem | null = null;
  private view: ItemsView = { traps: [], poppers: [], held: [] };
  private gone: DrawnTrap[] = [];
  private flying = new Map<string, Popper>();
  private shown: { ids: readonly string[]; until: number } | null = null;
  private wheel = 0;
  private guess = -Infinity;
  private last: Vec3 | null = null;

  setHave(have: Partial<Record<UsableItem, number>> = {}): void {
    this.have = have;
  }

  /** The kinds in hand, in their fixed order. */
  get kinds(): UsableItem[] {
    return USABLE.filter((k) => this.have[k]);
  }

  /** What the next press uses; another kind when the last one of this is gone. */
  get selected(): UsableItem | null {
    const kinds = this.kinds;
    return this.chosen && kinds.includes(this.chosen) ? this.chosen : (kinds[0] ?? null);
  }

  /** Chooses by number (1 is the mousetrap, also when there is none), or the next one by the wheel or a swipe. */
  choose(pick: number | null, turn: number): void {
    const wanted = pick === null ? undefined : USABLE[pick - 1];
    if (wanted && this.have[wanted]) this.chosen = wanted;
    this.wheel += turn;
    if (Math.abs(this.wheel) < 1) return;
    const kinds = this.kinds;
    if (kinds.length > 1) this.chosen = kinds[(kinds.indexOf(this.selected!) + Math.sign(this.wheel) + kinds.length) % kinds.length]!;
    this.wheel = 0;
  }

  set(view: ItemsView, event: ItemEvent | undefined, now: number): void {
    if (event?.kind === "snapped" || event?.kind === "disarmed") {
      const trap = this.view.traps.find((t) => t.id === event.id) ?? { id: event.id, pos: event.pos, yaw: 0 };
      this.gone.push({ ...trap, snapped: Math.max(event.at, now - 100) });
    }
    if (event?.kind === "popped" && event.ids) this.shown = { ids: event.ids, until: Math.max(event.at, now) + ECONOMY.revealMs };
    for (const p of view.poppers) this.flying.set(p.id, p);
    this.view = view;
  }

  /** When the trap that holds this mouse lets go, server ms, or null. */
  heldUntil(id: string, now: number): number | null {
    const h = this.view.held.find((x) => x.id === id);
    return h && h.until > now ? h.until : null;
  }

  /** The armed ones. */
  get traps(): readonly Trap[] {
    return this.view.traps;
  }

  /** The mice in a trap now, as far as I am told: a hold ends by the clock, also without a word from the server. */
  held(now: number): ItemsView["held"] {
    return this.view.held.filter((h) => h.until > now);
  }

  /** My own mouse is at `pos` now. True while a trap holds it: from the step onto it, not from the answer. */
  holds(me: string, pos: Vec3, now: number): boolean {
    const from = this.last;
    this.last = [...pos] as Vec3;
    if (this.heldUntil(me, now)) {
      this.guess = -Infinity;
      return true;
    }
    if (from && Math.hypot(pos[0] - from[0], pos[2] - from[2]) < 0.5 && this.view.traps.some((t) => crossesTrap(from, pos, t.pos) && !crossesTrap(from, from, t.pos))) this.guess = now;
    return now - this.guess < GUESS_MS;
  }

  /** The mice a popper shows the cat now, and for how much longer, ms. */
  revealed(now: number): { ids: readonly string[]; left: number } | null {
    return this.shown && this.shown.until > now ? { ids: this.shown.ids, left: this.shown.until - now } : null;
  }

  /** What there is to draw now. */
  drawn(now: number): { traps: DrawnTrap[]; poppers: Popper[] } {
    this.gone = this.gone.filter((t) => now - t.snapped! < SNAPPED_MS);
    for (const [id, p] of this.flying) if (now - p.popAt > PAPER_MS) this.flying.delete(id);
    return { traps: [...this.view.traps.map((t) => ({ ...t, snapped: null })), ...this.gone], poppers: [...this.flying.values()] };
  }

  /** A new round, or none. What the cat has comes with its coins. */
  reset(): void {
    this.view = { traps: [], poppers: [], held: [] };
    this.gone = [];
    this.flying.clear();
    this.shown = null;
    this.chosen = null;
    this.wheel = 0;
    this.guess = -Infinity;
    this.last = null;
  }
}
