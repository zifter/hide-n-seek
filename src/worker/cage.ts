// The cage in a round (OpenSpec cage-rescue): who goes into it, who opens it and who comes out. The engine calls this and
// sends what changed. A mouse in it has the role "caged": it is caught, but a friend can bring it back into play once.
import { BODY, CAGE, SCORE } from "../shared/constants";
import { atCage, cageExits, CAGE_SEATS, seatAt, type CageView } from "../shared/cage";
import { stillAt } from "../shared/cheese";
import type { Vec3 } from "../shared/geom";
import type { Player, RoomEngine } from "./engine";
import { isHeld } from "./items";

/** A mouse opening the cage: it has to stay where it began. */
export interface Opening {
  from: Vec3;
  at: number;
  conn: string | null;
  /** It has held on long enough: only a net that touched it before that still undoes it (`undecided`). */
  held?: true;
}

/** A mouse in the cage: its place, and since when. */
export interface Caged {
  seat: number;
  at: number;
}

/** Freed a moment ago: neither the net nor a net gun gets it. */
export const isSafe = (p: Player, now: number): boolean => (p.safeUntil ?? 0) > now;

/** Whether a mouse that is caught now goes into the cage: only the first time in a round. */
export const goesInCage = (e: RoomEngine, p: Player): boolean => e.cage && !!e.map.cage && !p.wasCaged;

export const inCage = (e: RoomEngine): Player[] => e.players.filter((p) => p.role === "caged");

export const openers = (e: RoomEngine): Player[] => e.players.filter((p) => p.opening);

/** Everything a round's end or start takes away. */
export function dropCage(p: Player): void {
  p.caged = null;
  p.opening = null;
  p.safeUntil = null;
  p.wasCaged = false;
  p.rescues = 0;
}

/** A caught mouse goes to its place in the cage. */
export function putIn(e: RoomEngine, p: Player, now: number): void {
  const taken = new Set(inCage(e).map((x) => x.caged?.seat));
  let seat = 0;
  while (taken.has(seat) && seat < CAGE_SEATS.length - 1) seat++;
  p.role = "caged";
  p.wasCaged = true;
  p.caged = { seat, at: now };
  // Neither a mousetrap nor a net goes in with it.
  p.heldUntil = p.netUntil = null;
  stand(p, seatAt(e.map.cage!, seat), now);
}

/** Puts a body somewhere else, at rest. */
export function stand(p: Player, to: { pos: Vec3; yaw: number }, now: number): void {
  p.pos = [...to.pos] as Vec3;
  p.yaw = to.yaw;
  p.air = false;
  p.groundY = to.pos[1];
  p.groundAt = now;
  p.landedByServer = false;
  p.flight = null;
  p.lastMoveAt = now;
  p.budget = 0;
}

/** Whether a mouse could open the cage now, where it stands. */
export function canOpen(e: RoomEngine, p: Player, now: number): boolean {
  return e.cage && e.state.phase === "seeking" && p.role === "hider" && !p.forfeited && !p.mask && !p.air && !isHeld(p, now) && !e.carriedBy(p) && atCage(e.map, p.pos) && inCage(e).length > 0;
}

/** Whether an opening that has begun still goes on. */
export const stillOpens = (e: RoomEngine, p: Player, now: number): boolean =>
  p.opening!.held ? e.state.phase === "seeking" && p.role === "hider" && inCage(e).length > 0 : canOpen(e, p, now) && p.opening!.conn === p.conn && stillAt(p.opening!.from, p.pos);

/** The cage is open: everybody in it stands beside it and cannot be caught for a moment. */
export function setFree(e: RoomEngine, by: Player, now: number): Player[] {
  const free = inCage(e).sort((a, b) => a.caged!.seat - b.caged!.seat);
  const all = cageExits(e.map);
  // Not on top of whoever opened it, where there is another place.
  const apart = all.filter((x) => Math.hypot(x.pos[0] - by.pos[0], x.pos[2] - by.pos[2]) > 2 * BODY.mouse.radius);
  const exits = [...apart, ...all.filter((x) => !apart.includes(x))];
  by.rescues = (by.rescues ?? 0) + 1;
  free.forEach((p, i) => {
    p.role = "hider";
    p.caughtAt = null;
    p.caged = null;
    p.safeUntil = now + CAGE.safeMs;
    stand(p, exits[i % exits.length] ?? { pos: by.pos, yaw: by.yaw }, now);
  });
  return free;
}

/** What `viewer` may know of the cage; with `now` also who is safe. The cat hears the door, but not whose paws are on it. */
export function cageFor(e: RoomEngine, viewer: Player, now?: number): CageView {
  const safe = now === undefined ? [] : e.players.filter((p) => p.role === "hider" && isSafe(p, now)).map((p) => ({ id: p.id, until: p.safeUntil! }));
  const first = openers(e).sort((a, b) => a.opening!.at - b.opening!.at)[0];
  return {
    opening: first ? { at: first.opening!.at, ...(viewer.role === "seeker" ? {} : { by: first.id }) } : null,
    ...(viewer.role === "caged" && viewer.caged ? { ghostAt: viewer.caged.at + CAGE.ghostAfterMs } : {}),
    ...(safe.length ? { safe } : {}),
  };
}

export const rescuePoints = (p: Player): number => (p.rescues ?? 0) * SCORE.rescue;
