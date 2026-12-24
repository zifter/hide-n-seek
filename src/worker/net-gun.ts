// The cat's net gun in a round (spec room-economy, OpenSpec net-gun). The engine calls this. A net on its way is the same to
// everybody until its end, also when it has caught somebody: who may not see that mouse learns nothing from the net.
import { MOVE, NET_GUN } from "../shared/constants";
import { propBox } from "../shared/disguise";
import type { Vec3 } from "../shared/geom";
import type { ItemError, ItemEvent } from "../shared/items";
import { lineOfSight } from "../shared/los";
import { boxSamples, mouseSamples } from "../shared/net-check";
import { fromBox, fromMouse, netAt, netWay, type FlyingNet } from "../shared/net-gun";
import { EYE } from "./bots/perceive";
import { isSafe } from "./cage";
import { addCoins } from "./economy";
import type { Player, RoomEngine } from "./engine";

export interface Net extends FlyingNet {
  /** Up to when it is known, for each mouse, that the net has not reached it, ms. */
  clear: Record<string, number>;
  /** The mice it has reached, and when; the first of them is caught once no other can have been earlier. */
  met: { id: string; at: number; pos: Vec3 }[];
  /** It has caught somebody. */
  full: boolean;
}

export interface Contact {
  net: Net;
  mouse: Player;
  /** When, ms, and where the mouse was then. */
  at: number;
  pos: Vec3;
}

/** A net is looked at in steps of this, m. */
const STEP = 0.05;
/** A mouse that has moved tells its next place within this time, or it stands, ms. */
const NEWS_MS = MOVE.uploadIntervalMs + 50;
/** Longer than any flight and the wait for news, ms. */
const KEEP_MS = 1500;

/**
 * Where the mice were lately. A person's mouse tells its place every 100 ms: between two of them it went straight from one to
 * the other, and after the last one it is not known yet where it is.
 */
export class Trails {
  private readonly all = new Map<string, { at: number; pos: Vec3 }[]>();

  /** The mouse was at `from` and is at `to` now. */
  moved(id: string, from: Vec3, to: Vec3, now: number): void {
    if (from.every((v, i) => Math.abs(v - to[i]!) < 1e-6)) return;
    let t = this.all.get(id);
    if (!t || !same(t.at(-1)!.pos, from)) this.all.set(id, (t = [{ at: -Infinity, pos: [...from] as Vec3 }]));
    const last = t.at(-1)!;
    // It stood there until its first news of the way was due.
    if (now - last.at > NEWS_MS) t.push({ at: now - MOVE.uploadIntervalMs, pos: last.pos });
    t.push({ at: now, pos: [...to] as Vec3 });
    while (t.length > 2 && t[1]!.at < now - KEEP_MS) t.shift();
  }

  /** Up to when it is known where this mouse was. */
  known(p: Player, now: number): number {
    const last = this.all.get(p.id)?.at(-1);
    return last && same(last.pos, p.pos) && now - last.at < NEWS_MS ? Math.min(now, last.at) : now;
  }

  at(p: Player, time: number): Vec3 {
    const t = this.all.get(p.id);
    // Put somewhere else since then: it is there.
    if (!t || !same(t.at(-1)!.pos, p.pos)) return p.pos;
    const i = t.findIndex((x) => x.at >= time);
    if (i < 0) return p.pos;
    if (i === 0) return t[0]!.pos;
    const [a, b] = [t[i - 1]!, t[i]!];
    const k = b.at - a.at > 0 && a.at > -Infinity ? (time - a.at) / (b.at - a.at) : 1;
    return a.pos.map((v, j) => v + (b.pos[j]! - v) * k) as Vec3;
  }

  clear(): void {
    this.all.clear();
  }
}
const same = (a: Vec3, b: Vec3): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 1e-6);

/** The cat shoots. */
export function shoot(e: RoomEngine, cat: Player, id: string, yaw: number, pitch: number, now: number): ItemError | ItemEvent {
  const items = e.state.items!;
  if (now < (items.gunAt ?? 0)) return "reload";
  const from: Vec3 = [cat.pos[0], cat.pos[1] + EYE.cat, cat.pos[2]];
  const { to, ms } = netWay(e.map, from, yaw, Math.max(-1.5, Math.min(1.5, pitch)));
  (items.nets ??= []).push({ id, from, to, at: now, endAt: now + ms, clear: {}, met: [], full: false });
  items.gunAt = now + NET_GUN.reloadMs;
  return { kind: "fired", id, pos: from, at: now };
}

/** Whether the net at `net` reaches a mouse that is at `pos`: beside it, not behind a wall. */
function reaches(e: RoomEngine, net: Vec3, h: Player, pos: Vec3): boolean {
  const object = h.mask ? propBox(e.map, { slot: h.mask.slot, pos, turn: h.mask.turn }) : null;
  if ((object ? fromBox(net, object) : fromMouse(net, pos)) > NET_GUN.radius) return false;
  return (object ? boxSamples(object) : mouseSamples(pos, net)).some((s) => lineOfSight(net, s, e.map.boxes));
}

/**
 * Lets the nets fly on to `until`; the next mouse one of them has caught by then, or null. The engine asks in the order of
 * time, so everything else that happened before `until` has been done.
 */
export function nextContact(e: RoomEngine, until: number): Contact | null {
  const items = e.state.items;
  if (!items?.nets?.length || e.state.phase !== "seeking") return null;
  let first: Contact | null = null;
  for (const net of items.nets) {
    if (net.full) continue;
    const mice = e.hidersInPlay();
    net.met = net.met.filter((m) => mice.some((h) => h.id === m.id));
    let all = Infinity;
    for (const h of mice) {
      if (net.met.some((m) => m.id === h.id)) continue;
      const to = Math.min(e.trails.known(h, until), net.endAt);
      const from = net.clear[h.id];
      if (from === undefined || to > from) {
        const steps = Math.max(1, Math.ceil((((to - (from ?? net.at)) / 1000) * NET_GUN.speed) / STEP));
        for (let i = from === undefined ? 0 : 1; i <= steps && to >= net.at; i++) {
          const at = (from ?? net.at) + ((to - (from ?? net.at)) * i) / steps;
          // One that is under a net already is flown past, and one just freed from the cage.
          if (at < (h.netUntil ?? 0) || isSafe(h, at)) continue;
          const pos = e.trails.at(h, at);
          if (!reaches(e, netAt(net, at), h, pos)) continue;
          net.met.push({ id: h.id, at, pos: [...pos] as Vec3 });
          break;
        }
        if (to >= net.at) net.clear[h.id] = to;
      }
      if (!net.met.some((m) => m.id === h.id) && to < net.endAt) all = Math.min(all, to);
    }
    const m = [...net.met].sort((a, b) => a.at - b.at)[0];
    if (m && m.at <= all && (!first || m.at < first.at)) first = { net, mouse: e.player(m.id)!, at: m.at, pos: m.pos };
  }
  if (first) {
    first.net.full = true;
    first.net.met = [];
  }
  return first;
}

/**
 * Whether a net may still turn out to have caught this mouse by `at`, after `nextContact` has looked that far: it has reached
 * the mouse, but maybe another one before, or it is not known yet where the mouse was. That is settled within `NEWS_MS`.
 */
export function undecided(e: RoomEngine, p: Player, at: number): boolean {
  return (e.state.items?.nets ?? []).some((n) => !n.full && n.at < at && (n.met.some((m) => m.id === p.id && m.at <= at) || (n.clear[p.id] ?? n.at) < Math.min(at, n.endAt)));
}

/** Nets that are over, and of which nothing more can become known, go. */
export function dropNets(e: RoomEngine, now: number): void {
  const items = e.state.items;
  if (items?.nets?.length) items.nets = items.nets.filter((n) => now <= n.endAt + NEWS_MS);
}

/** The nets on their way, as everybody may know them. */
export const netsView = (nets: readonly Net[] = [], now: number): FlyingNet[] => nets.filter((n) => now < n.endAt).map(({ id, from, to, at, endAt }) => ({ id, from, to, at, endAt }));

/** A room that comes back without the gun: what was paid for the next round is paid back, the rest is gone, also a net over a mouse. */
export function withoutGun(e: RoomEngine): void {
  for (const p of e.players) {
    addCoins(p, p.reserved.filter((b) => b.item === "netgun").reduce((sum, b) => sum + b.paid, 0));
    p.reserved = p.reserved.filter((b) => b.item !== "netgun");
    p.items = p.items.filter((b) => b.item !== "netgun");
    p.netUntil = null;
  }
  if (e.state.items) e.state.items.nets = [];
}
