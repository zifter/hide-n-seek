// The cat's net gun in a round (spec room-economy, OpenSpec net-gun). The engine calls this. A net on its way is the same to
// everybody until its end, also when it has caught somebody: who may not see that mouse learns nothing from the net.
import { NET_GUN } from "../shared/constants";
import { propBox } from "../shared/disguise";
import type { Vec3 } from "../shared/geom";
import type { ItemError, ItemEvent } from "../shared/items";
import { lineOfSight } from "../shared/los";
import { boxSamples, mouseSamples } from "../shared/net-check";
import { fromBox, mouseBox, netAt, netWay, type FlyingNet } from "../shared/net-gun";
import { EYE } from "./bots/perceive";
import { addCoins } from "./economy";
import type { Player, RoomEngine } from "./engine";

export interface Net extends FlyingNet {
  /** Up to when its way has been looked at, and whether it has caught somebody. */
  seen: number;
  full: boolean;
}

/** The way is looked at in steps of this, m. */
const STEP = 0.05;

/** The cat shoots. */
export function shoot(e: RoomEngine, cat: Player, id: string, yaw: number, pitch: number, now: number): ItemError | ItemEvent {
  const items = e.state.items!;
  if (now < (items.gunAt ?? 0)) return "reload";
  const from: Vec3 = [cat.pos[0], cat.pos[1] + EYE.cat, cat.pos[2]];
  const { to, ms } = netWay(e.map, from, yaw, Math.max(-1.5, Math.min(1.5, pitch)));
  (items.nets ??= []).push({ id, from, to, at: now, endAt: now + ms, seen: now, full: false });
  items.gunAt = now + NET_GUN.reloadMs;
  return { kind: "fired", id, pos: from, at: now };
}

/** The first mouse the net has reached since it was last looked at, or null. */
function reached(e: RoomEngine, n: Net, now: number): Player | null {
  const mice = e.hidersInPlay().filter((h) => !(h.netted && (h.heldUntil ?? 0) > now));
  if (!mice.length) return null;
  const far = Math.hypot(...n.to.map((v, i) => v - n.from[i]!));
  const until = Math.min(now, n.endAt);
  const steps = Math.max(1, Math.ceil((((until - n.seen) / 1000) * NET_GUN.speed) / STEP));
  const bodies = mice.map((h) => {
    const object = h.mask ? propBox(e.map, { slot: h.mask.slot, pos: h.pos, turn: h.mask.turn }) : null;
    return { h, box: object ?? mouseBox(h.pos), points: (from: Vec3) => (object ? boxSamples(object) : mouseSamples(h.pos, from)) };
  });
  for (let i = far ? 1 : 0; i <= steps; i++) {
    const at = netAt(n, n.seen + ((until - n.seen) * i) / steps);
    const near = bodies
      .map((b) => ({ ...b, d: fromBox(at, b.box) }))
      .filter((b) => b.d <= NET_GUN.radius)
      .sort((a, b) => a.d - b.d)
      // Beside it, not behind a wall.
      .find((b) => b.points(at).some((s) => lineOfSight(at, s, e.map.boxes)));
    if (near) return near.h;
  }
  return null;
}

/** Lets the nets fly on to where they are now; whom each has caught. */
export function flyNets(e: RoomEngine, now: number): { id: string; mouse: Player }[] {
  const items = e.state.items;
  if (!items?.nets?.length || e.state.phase !== "seeking") return [];
  const caught: { id: string; mouse: Player }[] = [];
  for (const n of items.nets) {
    if (n.full || now <= n.seen) continue;
    const mouse = reached(e, n, now);
    n.seen = now;
    if (!mouse) continue;
    n.full = true;
    mouse.heldUntil = Math.max(mouse.heldUntil ?? 0, now + NET_GUN.holdMs);
    mouse.netted = true;
    caught.push({ id: n.id, mouse });
  }
  items.nets = items.nets.filter((n) => n.endAt > now);
  return caught;
}

/** The nets on their way, as everybody may know them. */
export const netsView = (nets: readonly Net[] = []): FlyingNet[] => nets.map(({ id, from, to, at, endAt }) => ({ id, from, to, at, endAt }));

/** A room that comes back without the gun: what was paid for the next round is paid back, the rest is gone. */
export function withoutGun(e: RoomEngine): void {
  for (const p of e.players) {
    addCoins(p, p.reserved.filter((b) => b.item === "netgun").reduce((sum, b) => sum + b.paid, 0));
    p.reserved = p.reserved.filter((b) => b.item !== "netgun");
    p.items = p.items.filter((b) => b.item !== "netgun");
  }
  if (e.state.items) e.state.items.nets = [];
}
