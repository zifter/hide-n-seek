// The mousetraps, poppers and flying nets of a round as this player knows them (spec room-economy), and what the cat has in hand. The
// server says what there is; this keeps what a picture needs a little longer: a trap that snapped, paper in the air.
import type { Box, Vec3 } from "../../shared/geom";
import { ECONOMY, NET_GUN } from "../../shared/constants";
import { crossesTrap, USABLE, type ItemEvent, type ItemsView, type Popper, type Trap, type UsableItem } from "../../shared/items";
import { netCatches, NET_LIES_MS, type FlyingNet } from "../../shared/net-gun";

/** How long a trap that has snapped stays to be seen, ms. */
export const SNAPPED_MS = ECONOMY.trapHoldMs;
/** Paper in the air after the pop, ms. */
const PAPER_MS = 1500;
/** A trap I ran into holds me from the same moment; the server has this long to say so, ms. */
const GUESS_MS = 500;
/** The server sees my way a little later than I do: a net counts as on me only this much further in, m. */
const SURE = 0.12;
/** Between two frames a net is looked at this often, ms. A longer pause than the second is not made up for: my way in it is not known. */
const LOOK_MS = 10;
const PAUSE_MS = 200;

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
  /** Nets on their way or just down, all there were this round, and when the cat last shot, server ms. */
  private nets = new Map<string, FlyingNet>();
  private known = new Set<string>();
  shotAt = -Infinity;
  private shown: { ids: readonly string[]; until: number } | null = null;
  private wheel = 0;
  private guess = -Infinity;
  /** The net I think I am in, and since when, until the server says whom it holds. */
  private inNet: { id: string; at: number } | null = null;
  private last: Vec3 | null = null;
  /** The time of the last frame, server ms. */
  private lastAt = -Infinity;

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
    for (const n of view.nets ?? []) {
      if (this.known.has(n.id)) continue;
      this.known.add(n.id);
      this.nets.set(n.id, n);
      this.shotAt = Math.max(this.shotAt, n.at);
    }
    // Where it caught somebody, it is over that mouse from then on.
    if (event?.kind === "netted") {
      this.nets.delete(event.id);
      // The view says whether that is me.
      if (this.inNet?.id === event.id) this.inNet = null;
    }
    this.view = view;
  }

  /** When the trap or the net that holds this mouse lets go, server ms, or null. */
  heldUntil(id: string, now: number): number | null {
    const h = this.view.held.find((x) => x.id === id);
    return h && h.until > now ? h.until : null;
  }

  /** How many nets I have seen fly this round. */
  get shots(): number {
    return this.known.size;
  }

  /** How much of the wait for the next net is left, 0..1; 0 is ready. */
  loading(now: number): number {
    return Math.max(0, Math.min(1, (this.shotAt + NET_GUN.reloadMs - now) / NET_GUN.reloadMs));
  }

  /** I have just shot: the gun loads from now, not from the answer. */
  shot(now: number): void {
    this.shotAt = now;
  }

  /** The mice under a net now, and until when, server ms. A trap may hold one of them for longer. */
  netted(now: number): { id: string; until: number }[] {
    return this.view.held.flatMap(({ id, net }) => (net && net > now ? [{ id, until: net }] : []));
  }

  /** The armed ones. */
  get traps(): readonly Trap[] {
    return this.view.traps;
  }

  /** The mice in a trap now, as far as I am told: a hold ends by the clock, also without a word from the server. */
  held(now: number): ItemsView["held"] {
    return this.view.held.filter((h) => h.until > now);
  }

  /**
   * My own mouse is at `pos` now. True while a trap or a net holds it: from the touch, not from the answer. `walls` stop a net;
   * null when the server's answer is waited for: a mouse that looks like an object has another body, and one just freed is
   * flown past.
   */
  holds(me: string, pos: Vec3, now: number, walls: readonly Box[] | null = []): boolean {
    const from = this.last;
    this.last = [...pos] as Vec3;
    // The clock may be set back a little between two frames.
    const since = now >= this.lastAt && now - this.lastAt <= PAUSE_MS ? this.lastAt : now;
    this.lastAt = now;
    if (this.heldUntil(me, now)) {
      this.guess = -Infinity;
      this.inNet = null;
      return true;
    }
    if (from && Math.hypot(pos[0] - from[0], pos[2] - from[2]) < 0.5 && this.view.traps.some((t) => crossesTrap(from, pos, t.pos) && !crossesTrap(from, from, t.pos))) this.guess = now;
    for (const n of walls ? this.nets.values() : []) if (n.id !== this.inNet?.id && this.onMe(n, from ?? pos, since, pos, now, walls!)) this.inNet = { id: n.id, at: now };
    return now - this.guess < GUESS_MS || this.netGuessed(now) !== null;
  }

  /** Whether a net has come over my mouse on its way from `from` at `since`, the last frame, to `pos` now. */
  private onMe(n: FlyingNet, from: Vec3, since: number, pos: Vec3, now: number, walls: readonly Box[]): boolean {
    const [start, end] = [Math.max(n.at, since), Math.min(n.endAt, now)];
    if (end < start) return false;
    const steps = Math.ceil((end - start) / LOOK_MS);
    for (let i = 0; i <= steps; i++) {
      const at = steps ? start + ((end - start) * i) / steps : end;
      const k = now > since ? (at - since) / (now - since) : 1;
      if (netCatches(n, at, pos.map((v, j) => from[j]! + (v - from[j]!) * k) as Vec3, walls, SURE)) return true;
    }
    return false;
  }

  private netGuessed(now: number): string | null {
    return this.inNet && now - this.inNet.at < GUESS_MS ? this.inNet.id : null;
  }

  /** Caught: a popper has nothing more to say about them, also when they sit in the cage. */
  hide(ids: readonly string[]): void {
    if (this.shown) this.shown = { ...this.shown, ids: this.shown.ids.filter((id) => !ids.includes(id)) };
  }

  /** The mice a popper shows the cat now, and for how much longer, ms. */
  revealed(now: number): { ids: readonly string[]; left: number } | null {
    return this.shown && this.shown.until > now ? { ids: this.shown.ids, left: this.shown.until - now } : null;
  }

  /** What there is to draw now. */
  drawn(now: number): { traps: DrawnTrap[]; poppers: Popper[]; nets: FlyingNet[] } {
    this.gone = this.gone.filter((t) => now - t.snapped! < SNAPPED_MS);
    for (const [id, p] of this.flying) if (now - p.popAt > PAPER_MS) this.flying.delete(id);
    for (const [id, n] of this.nets) if (now - n.endAt > NET_LIES_MS) this.nets.delete(id);
    const onMe = this.netGuessed(now);
    return { nets: [...this.nets.values()].filter((n) => n.id !== onMe), traps: [...this.view.traps.map((t) => ({ ...t, snapped: null })), ...this.gone], poppers: [...this.flying.values()] };
  }

  /** A new round, or none. What the cat has comes with its coins. */
  reset(): void {
    this.view = { traps: [], poppers: [], held: [] };
    this.gone = [];
    this.flying.clear();
    this.nets.clear();
    this.known.clear();
    this.shotAt = -Infinity;
    this.shown = null;
    this.chosen = null;
    this.wheel = 0;
    this.guess = -Infinity;
    this.inNet = null;
    this.last = null;
    this.lastAt = -Infinity;
  }
}
