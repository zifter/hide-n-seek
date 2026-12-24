// The mode Infection in a round (OpenSpec infection-mode): who has turned, where a new cat stands, who has won and what it is
// worth. The engine calls this and sends what changed. A mouse that has turned has the role "seeker" and `turnedAt`; the first
// cat, the only one with the echo and the items, is `RoomEngine.seeker()`.
import { BODY, INFECTION, SCORE } from "../shared/constants";
import type { Vec3 } from "../shared/geom";
import { roomAt } from "../shared/lights";
import type { MapDef } from "../shared/maps/types";
import { wayOut } from "../shared/nav";
import { survivalPoints } from "../shared/net-check";
import { bodyBlocked, nearestFit } from "../shared/physics";
import type { Outcome } from "../shared/protocol";
import type { Player, RoomEngine } from "./engine";

export interface Infection {
  /** Who turned, by whose net and when, server ms, in the order it happened. */
  turned: { id: string; by: string; at: number }[];
  /** The last mouse, once the others have turned or left, and since when it is hunted, server ms. */
  last: { id: string; at: number } | null;
}

export const newInfection = (): Infection => ({ turned: [], last: null });

/** Where a mouse caught at `pos` can stand as a cat: there, else as near in the same room as a cat fits and finds a way from. */
export function catPlace(map: MapDef, pos: Vec3): Vec3 {
  const fits = !bodyBlocked(map.boxes, pos, BODY.cat) && pos[1] + BODY.cat.height <= map.bounds.max[1];
  const room = roomAt(map, pos);
  const here = (p: Vec3) => roomAt(map, p) === room;
  // A mouse close to a wall: the other side of it may be nearer than any place on this one.
  const near = fits ? pos : nearestFit(map, pos, BODY.cat, here);
  if (near && wayOut(map, near, "cat")) return near;
  // Closed in, or high up on furniture: to the nearest place where cats walk, in this room if there is one.
  const walked = new Set(map.links.filter((l) => l.bodies.includes("cat")).flatMap((l) => [l.a, l.b]));
  const ways = map.waypoints.filter((w) => walked.has(w.id) && !bodyBlocked(map.boxes, w.pos, BODY.cat)).map((w) => w.pos);
  const inRoom = ways.filter(here);
  // Down from a cupboard rather than up through the stairs over its head.
  const far = (p: Vec3) => Math.hypot(p[0] - pos[0], (p[1] - pos[1]) * (p[1] > pos[1] ? 4 : 1), p[2] - pos[2]);
  const [way] = (inRoom.length ? inRoom : ways).sort((a, b) => far(a) - far(b));
  return [...way ?? near ?? map.catSpawn.pos] as Vec3;
}

/** Everything a round's end or start takes away. */
export function dropTurn(p: Player): void {
  p.turnedAt = null;
  p.catches = p.recovered = 0;
}

/**
 * Who has won: the last mouse, also when the hunt got it; else everybody who is still free when the time is up; else, when one
 * net got all that were left, those mice. Nobody who left the round.
 */
export function winners(e: RoomEngine): string[] {
  const { turned, last } = e.state.infection!;
  if (last) return e.player(last.id)?.forfeited ? [] : [last.id];
  const free = e.hidersInPlay();
  if (free.length) return free.map((p) => p.id);
  // Two cats may swing in the same moment: the net is known by its cat too.
  const end = turned.at(-1);
  return turned.filter((t) => t.at === end?.at && t.by === end.by).map((t) => t.id);
}

/** What the round is worth: a mouse keeps what it had earned until it turned, and every cat is paid for its own catches. */
export function infectionPoints(e: RoomEngine, p: Player, outcome: Outcome, won: boolean, elapsed: number): number {
  if (outcome === "empty" || outcome === "cold" || p.forfeited) return 0;
  const { seekingMs } = e.state;
  const net = (p.catches ?? 0) * SCORE.perCatch + (p.recovered ?? 0) * SCORE.recovery;
  // The first cat has left, and nobody is there in its place.
  if (p.role === "seeker" && !p.turnedAt) return outcome === "aborted" ? 0 : net;
  if (outcome === "aborted") return survivalPoints(p.caughtAt ?? elapsed, seekingMs, false) + net;
  if (!won) return survivalPoints(p.caughtAt ?? seekingMs, seekingMs, false) + net;
  const hunted = e.state.infection!.last?.id === p.id && p.caughtAt === null;
  return survivalPoints(seekingMs, seekingMs, true) + (hunted ? INFECTION.huntBonus : 0) + net;
}
