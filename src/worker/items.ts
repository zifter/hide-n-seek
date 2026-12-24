// The mousetrap and the popper in a round (spec room-economy, OpenSpec coins-and-shop). The engine calls this. What a player
// is told goes through `itemsFor`: the cat never hears of what the dark hides from it.
import { BODY, ECONOMY, MOVE, NET_GUN } from "../shared/constants";
import type { Vec3 } from "../shared/geom";
import { crossesTrap, popperPath, trapPlace, type ItemError, type ItemEvent, type ItemsView, type Popper, type Trap, type UsableItem } from "../shared/items";
import { bodyBlocked, supportBelow } from "../shared/physics";
import { EYE } from "./bots/perceive";
import type { Player, RoomEngine } from "./engine";
import { netsView, shoot, type Net } from "./net-gun";

export interface Items {
  /** For ids. */
  count: number;
  traps: Trap[];
  poppers: Popper[];
  /** Nets of the net gun on their way, and when the cat can shoot again. */
  nets?: Net[];
  gunAt?: number;
  /** Where the last popper showed the cat mice, and when, for a bot cat. */
  shown?: { at: number; pos: Vec3[] };
  /** Traps that held a mouse: a restricted spectator still sees them, or their end would tell it where a mouse is. */
  sprung: Trap[];
}

export const newItems = (): Items => ({ count: 0, traps: [], poppers: [], sprung: [] });

/** How many of an item the cat still has this round; of a net gun, its shots. */
export const left = (p: Player, item: UsableItem): number => p.items.filter((b) => b.item === item).reduce((n, b) => n + (item === "netgun" ? NET_GUN.shots - (b.used ?? 0) : 1), 0);

/** Until when a mouse cannot move, in a trap or under a net, ms; 0 when nothing holds it. */
export const heldEnd = (p: Player): number => Math.max(p.heldUntil ?? 0, p.netUntil ?? 0);

export const isHeld = (p: Player, now: number): boolean => heldEnd(p) > now;

/** The cat puts a trap down, throws a popper or shoots a net. A refused use costs nothing. */
export function useItem(e: RoomEngine, p: Player, item: UsableItem, yaw: number, pitch: number, now: number): ItemError | ItemEvent {
  const s = e.state;
  if (!e.economy || s.phase !== "seeking" || p !== e.seeker() || !s.items) return "not_allowed";
  const i = p.items.findIndex((b) => b.item === item);
  if (i < 0) return "none_left";
  const id = `${item}${s.items.count + 1}`;
  let event: ItemEvent;
  if (item === "mousetrap") {
    const pos = p.air ? "no_place" : trapPlace(e.map, p.pos, yaw);
    if (typeof pos === "string") return pos;
    s.items.traps.push({ id, pos, yaw });
    event = { kind: "placed", id, pos, at: now };
  } else if (item === "netgun") {
    const shot = shoot(e, p, id, yaw, pitch, now);
    if (typeof shot === "string") return shot;
    event = shot;
  } else {
    const from: Vec3 = [p.pos[0], p.pos[1] + EYE.cat, p.pos[2]];
    const landAt = now + ECONOMY.popperFlightMs;
    s.items.poppers.push({ id, from, to: popperPath(e.map, from, yaw, Math.max(-1.5, Math.min(1.5, pitch))), at: now, landAt, popAt: landAt + ECONOMY.popperFuseMs });
    event = { kind: "thrown", id, pos: from, at: now };
  }
  s.items.count++;
  const b = p.items[i]!;
  b.used = (b.used ?? 0) + 1;
  if (item !== "netgun" || b.used >= NET_GUN.shots) p.items.splice(i, 1);
  return event;
}

/**
 * A mouse went from `from` to where it is. If that crossed a trap, it is held there and the trap is gone, as are others in
 * reach of the place: nobody is held twice by one pile.
 */
export function stepOnTrap(e: RoomEngine, p: Player, from: Vec3, now: number): ItemEvent | null {
  const items = e.state.items;
  if (!items?.traps.length || e.state.phase !== "seeking" || p.role !== "hider") return null;
  const hit = items.traps.flatMap((t) => {
    const at = crossesTrap(from, p.pos, t.pos);
    return at ? [{ t, at, far: Math.hypot(at[0] - from[0], at[2] - from[2]) }] : [];
  }).sort((a, b) => a.far - b.far)[0];
  if (!hit) return null;
  // It comes down where it is, or up a step: never onto a table it goes under.
  const y = supportBelow(e.map.boxes, hit.at[0], hit.at[2], BODY.mouse.radius, hit.at[1] + MOVE.stepUp) ?? e.map.bounds.min[1];
  const at: Vec3 = [hit.at[0], y, hit.at[2]];
  if (!bodyBlocked(e.map.boxes, at, BODY.mouse)) p.pos = at;
  p.heldUntil = now + ECONOMY.trapHoldMs;
  const gone = items.traps.filter((t) => t === hit.t || crossesTrap(p.pos, p.pos, t.pos));
  items.traps = items.traps.filter((t) => !gone.includes(t));
  items.sprung.push(...gone);
  return { kind: "snapped", id: hit.t.id, pos: hit.t.pos, at: now, ids: [p.id] };
}

/** A ghost has made a trap snap at nothing. */
export function disarm(e: RoomEngine, id: string, now: number): ItemEvent {
  const items = e.state.items!;
  const { pos } = items.traps.find((t) => t.id === id)!;
  items.traps = items.traps.filter((t) => t.id !== id);
  return { kind: "disarmed", id, pos, at: now };
}

/** The mice a popper shows the cat when it goes off: through walls, but not where the dark hides them. */
export function popped(e: RoomEngine, popper: Popper, at: number): ItemEvent {
  const items = e.state.items!;
  items.poppers = items.poppers.filter((x) => x !== popper);
  const cat = e.seeker();
  const near = e.hidersInPlay().filter((h) => Math.hypot(...h.pos.map((v, i) => v - popper.to[i]!)) <= ECONOMY.popperRadius && !(cat && e.hiddenFromCat(cat, h)));
  items.shown = { at, pos: near.map((h) => [...h.pos] as Vec3) };
  return { kind: "popped", id: popper.id, pos: popper.to, at, ids: near.map((h) => h.id) };
}

/** Somebody who watches and may not see mice. */
const restricted = (viewer: Player): boolean => viewer.role === "spectator" || viewer.role === "none";

/** The items as `viewer` may know them now. */
export function itemsFor(e: RoomEngine, viewer: Player, now: number): ItemsView {
  const { traps, poppers, sprung, nets } = e.state.items ?? newItems();
  const cat = viewer.role === "seeker";
  const flown = netsView(nets, now);
  const flying = flown.length ? { nets: flown } : {};
  const net = (h: Player) => (h.netUntil ?? 0) > now;
  if (restricted(viewer)) return { traps: [...traps, ...sprung].sort((a, b) => a.id.localeCompare(b.id)), poppers, ...flying, held: [] };
  const known = cat ? e.hidersInPlay().filter((h) => !e.hiddenFromCat(viewer, h)) : e.hidersInPlay().filter((h) => h === viewer || net(h));
  return {
    traps: cat ? traps.filter((t) => !e.tooDark(viewer, t.pos)) : traps,
    poppers,
    ...flying,
    held: known.filter((h) => isHeld(h, now)).map((h) => ({ id: h.id, until: heldEnd(h), ...(net(h) ? { net: h.netUntil! } : {}) })),
  };
}

/** What `viewer` may hear of an event: names go to the cat only, and nothing of a trap that goes off where it cannot see. */
export function eventFor(e: RoomEngine, viewer: Player, event: ItemEvent): ItemEvent | null {
  const { ids, ...bare } = event;
  const caught = bare.kind === "snapped" || bare.kind === "netted";
  if (viewer.role !== "seeker") return caught && restricted(viewer) ? null : bare;
  // What a popper shows is for the cat that threw it.
  if (bare.kind === "disarmed") return e.tooDark(viewer, bare.pos) ? null : bare;
  if (!caught) return bare.kind === "popped" && viewer === e.seeker() ? event : bare;
  const hidden = e.tooDark(viewer, bare.pos) || ids?.some((id) => e.hiddenFromCat(viewer, e.player(id)!));
  return hidden ? null : bare;
}
