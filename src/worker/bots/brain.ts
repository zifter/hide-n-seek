// Bot brains (spec bot-players, rebuild-on-babylon D8). They decide from the anonymous percept only:
// this module must not import the room engine, the room or the perception code (a test checks).
// Movement follows the map's waypoint links with the same steering the map test walks.
import { BOT_LEVEL, MOVE, NET } from "../../shared/constants";
import { yawTo, type Vec3 } from "../../shared/geom";
import type { BodyTag, HidingSpot, MapDef } from "../../shared/maps/types";
import { arrived, distancesFrom, findPath, linksFor, nearestWaypoint, speedOf, steer } from "../../shared/nav";
import { swingCatches } from "../../shared/net-check";
import type { Body } from "../../shared/physics";
import type { Intent, Percept } from "./types";

/** A small seeded random source (bots draw only from seeds of the room, round and bot). */
export function rng(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

const STILL: Omit<Intent, "yaw"> = { vx: 0, vz: 0, jump: false, swing: false };

/** Follows a waypoint path, then walks to a final point. Reports when stuck. */
export class PathFollower {
  private i = 0;
  private jumpNext = false;
  private lastProgress = { at: 0, dist: Infinity };
  done = false;
  stuck = false;

  constructor(
    private readonly map: MapDef,
    private readonly tag: BodyTag,
    private readonly ids: string[],
    private readonly final: Vec3 | null,
    now: number,
  ) {
    this.lastProgress.at = now;
    this.jumpNext = false;
  }

  /** The first waypoint of the path (its first leg). */
  firstId(): string | null {
    return this.ids[0] ?? null;
  }

  /** The waypoint being walked to, then the final point, then nothing. */
  private target(): Vec3 | null {
    if (this.i < this.ids.length) return this.map.waypoints.find((w) => w.id === this.ids[this.i])!.pos;
    return this.i === this.ids.length ? this.final : null;
  }

  next(body: Body, now: number): { vx: number; vz: number; jump: boolean } {
    let t = this.target();
    while (t && arrived(body, t)) {
      const from = this.ids[this.i];
      this.i++;
      const to = this.ids[this.i];
      // The link from the waypoint just reached decides whether the next leg starts with a jump.
      this.jumpNext = !!(from && to && linksFor(this.map, this.tag).get(from)?.find((l) => l.to === to)?.jump);
      this.lastProgress = { at: now, dist: Infinity };
      t = this.target();
    }
    if (!t) {
      this.done = true;
      return { vx: 0, vz: 0, jump: false };
    }
    const d = Math.hypot(t[0] - body.pos[0], t[2] - body.pos[2]);
    if (d < this.lastProgress.dist - 0.05) this.lastProgress = { at: now, dist: d };
    else if (now - this.lastProgress.at > 2500) this.stuck = true;
    const input = steer(body, t, speedOf(this.tag));
    if (this.jumpNext && body.onGround) {
      input.jump = true;
      this.jumpNext = false;
    }
    return input;
  }
}

/**
 * A path from where the body stands to a point near `goal`, via the waypoint graph. `startNear`
 * leaves from a known waypoint (the tested leg out of a hiding spot) instead of the nearest one.
 */
export function planTo(map: MapDef, tag: BodyTag, from: Vec3, goal: Vec3, goalNear: string | null, final: Vec3 | null, now: number, startNear: string | null = null, avoid?: ReadonlySet<string>): PathFollower | null {
  const start = (startNear && !avoid?.has(startNear) ? startNear : null) ?? nearestWaypoint(map, from, tag, 0.3, avoid)?.id ?? null;
  const end = goalNear ?? nearestWaypoint(map, goal, tag)?.id ?? null;
  if (!start || !end) return null;
  const ids = findPath(map, tag, start, end);
  if (!ids) return null;
  return new PathFollower(map, tag, ids, final, now);
}

/** A cat waypoint to look at a spot from: its own approach if the cat may use it, else the nearest. */
export function catViewPoint(map: MapDef, spot: HidingSpot): string | null {
  const catIds = new Set(map.links.filter((l) => l.bodies.includes("cat")).flatMap((l) => [l.a, l.b]));
  if (catIds.has(spot.near)) return spot.near;
  return nearestWaypoint(map, spot.pos, "cat", Infinity)?.id ?? null;
}

export interface Brain {
  think(p: Percept, body: Body): Intent;
}

// ---- The cat ------------------------------------------------------------------------------------

/**
 * A seeker bot: during hiding it waits at its spawn; then it searches the hiding spots, nearest
 * first, skipping the ones it checked lately and the ones it cannot reach; it chases a mouse it
 * sees and swings only when the net can reach it, with the aim error of its difficulty. A mouse the
 * net cannot reach (on a high shelf) is left alone for a while.
 */
export class SeekerBrain implements Brain {
  private path: PathFollower | null = null;
  private goal: HidingSpot | null = null;
  private checked: string[] = [];
  private lookUntil = 0;
  private lastSeen: { pos: Vec3; at: number } | null = null;
  /** Tracks the cat gave up on until a time (unreachable mice). */
  private ignore = new Map<number, number>();
  private chase: { track: number; since: number } | null = null;

  constructor(
    private readonly map: MapDef,
    private readonly random: () => number,
  ) {}

  think(p: Percept, body: Body): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const yaw = p.self.yaw;
    if (p.phase !== "seeking") return { ...STILL, yaw };
    for (const [track, until] of this.ignore) if (until <= p.now) this.ignore.delete(track);
    const mouse = nearest(p.seen.filter((o) => o.kind === "mouse" && !this.ignore.has(o.track)), body.pos);
    if (mouse) {
      this.lastSeen = { pos: mouse.pos, at: p.now };
      this.path = null;
      if (this.chase?.track !== mouse.track) this.chase = { track: mouse.track, since: p.now };
      const d = Math.hypot(mouse.pos[0] - body.pos[0], mouse.pos[2] - body.pos[2]);
      const want = yawTo(body.pos[0], body.pos[2], mouse.pos[0], mouse.pos[2]);
      const catchable = swingCatches(body.pos, want, mouse.pos, this.map.boxes, false);
      const off = Math.abs(angleDiff(want, yaw));
      if (catchable && d <= lvl.swingRange && off < 0.45) {
        const err = ((this.random() * 2 - 1) * lvl.aimErrorDeg * Math.PI) / 180;
        return { ...STILL, yaw: want + err, swing: true };
      }
      // Close but the net cannot get there (too high, behind something): give up on it for a while.
      if (!catchable && (d < NET.reach || p.now - this.chase.since > 6000)) {
        this.ignore.set(mouse.track, p.now + 8000);
        this.chase = null;
        this.lastSeen = null;
        return { ...STILL, yaw };
      }
      const input = d > 0.6 ? steer(body, mouse.pos, MOVE.catSpeed) : { vx: 0, vz: 0, jump: false };
      return { ...input, yaw: want, swing: false };
    }
    this.chase = null;
    // Lost sight: go where it was last seen first.
    if (this.lastSeen && p.now - this.lastSeen.at < 4000 && !this.path) {
      this.path = planTo(this.map, "cat", body.pos, this.lastSeen.pos, null, this.lastSeen.pos, p.now);
      this.lastSeen = null;
      this.goal = null;
    }
    if (p.now < this.lookUntil && this.goal) {
      // Looking at a spot: turn toward it.
      return { ...STILL, yaw: turnToward(yaw, yawTo(body.pos[0], body.pos[2], this.goal.pos[0], this.goal.pos[2]), 0.15) };
    }
    if (!this.path || this.path.done || this.path.stuck) {
      if (this.goal && (this.path?.done || this.path?.stuck)) this.remember(this.goal.id, lvl.memory);
      if (this.goal && this.path?.done) {
        this.lookUntil = p.now + 700;
        this.path = null;
        return { ...STILL, yaw };
      }
      // Pick the next spot; a spot it cannot plan a route to is skipped (one plan per tick).
      this.goal = this.pickSpot(body.pos);
      const view = this.goal ? catViewPoint(this.map, this.goal) : null;
      this.path = this.goal && view ? planTo(this.map, "cat", body.pos, this.goal.pos, view, null, p.now) : null;
      if (!this.path) {
        if (this.goal) this.remember(this.goal.id, this.map.hidingSpots.length);
        return { ...STILL, yaw };
      }
    }
    const input = this.path.next(body, p.now);
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    return { ...input, yaw: moving ? turnToward(yaw, Math.atan2(input.vx, input.vz), 0.25) : yaw, swing: false };
  }

  private remember(id: string, memory: number): void {
    this.checked = [...this.checked.filter((x) => x !== id), id].slice(-Math.max(1, memory));
  }

  private pickSpot(from: Vec3): HidingSpot | null {
    const open = this.map.hidingSpots.filter((s) => !this.checked.includes(s.id));
    const pool = open.length ? open : this.map.hidingSpots;
    // Nearest first, with a little randomness so two rounds differ.
    const scored = pool.map((s) => ({ s, d: Math.hypot(s.pos[0] - from[0], s.pos[2] - from[2]) * (0.8 + this.random() * 0.4) }));
    scored.sort((a, b) => a.d - b.d);
    return scored[0]?.s ?? null;
  }
}

// ---- The mouse ----------------------------------------------------------------------------------

/** Shared among one room's mouse bots so that no two run to the same spot. */
export interface SpotClaims {
  claim(bot: string, spot: string): void;
  takenBy(spot: string): string | null;
}

/**
 * A mouse bot: during hiding it goes to the spot the driver gave it (each mouse a different one);
 * while seeking it stays still unless it sees the cat closer than its flee distance, then it runs
 * to a free hiding spot that is far from the cat by the cat's own route, leaving its spot by the
 * spot's tested approach leg.
 */
export class MouseBrain implements Brain {
  private path: PathFollower | null = null;
  private fleeing = false;
  /** The approach waypoint to leave by: the spot the mouse is at. */
  private at: HidingSpot | null = null;
  /** Start waypoints whose first leg got stuck, skipped on the next tries. */
  private avoid = new Set<string>();

  constructor(
    private readonly map: MapDef,
    private spot: HidingSpot,
    private readonly id: string,
    private readonly claims: SpotClaims,
    private readonly random: () => number,
  ) {
    claims.claim(id, spot.id);
  }

  think(p: Percept, body: Body): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const yaw = p.self.yaw;
    if (p.phase !== "hiding" && p.phase !== "seeking") return { ...STILL, yaw };
    const cat = p.seen.find((o) => o.kind === "cat");
    if (p.phase === "seeking" && cat && !this.fleeing) {
      const d = Math.hypot(cat.pos[0] - body.pos[0], cat.pos[2] - body.pos[2]);
      if (d < lvl.fleeDistance) {
        const away = this.escapeSpot(cat.pos, lvl.fleeDistance);
        if (away) {
          const leaveBy = this.at?.near ?? null;
          this.spot = away;
          this.claims.claim(this.id, away.id);
          this.path = planTo(this.map, "mouse", body.pos, away.pos, away.near, away.pos, p.now, leaveBy) ?? planTo(this.map, "mouse", body.pos, away.pos, away.near, away.pos, p.now);
          this.at = null;
          this.fleeing = true;
        }
      }
    }
    if (!this.path && !arrived(body, this.spot.pos)) {
      this.path = planTo(this.map, "mouse", body.pos, this.spot.pos, this.spot.near, this.spot.pos, p.now, this.at?.near ?? null, this.avoid);
      // Nothing left to try from here: start over with every waypoint allowed.
      if (!this.path) this.avoid.clear();
    }
    if (!this.path || this.path.done) {
      if (this.path?.done || arrived(body, this.spot.pos)) {
        this.at = this.spot;
        this.avoid.clear();
      }
      this.path = null;
      this.fleeing = false;
      return { ...STILL, yaw };
    }
    if (this.path.stuck) {
      // Retry from another waypoint than the one whose first leg failed.
      const failed = this.path.firstId();
      if (failed) this.avoid.add(failed);
      this.path = null;
      this.at = null;
      return { ...STILL, yaw };
    }
    const input = this.path.next(body, p.now);
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    return { ...input, yaw: moving ? Math.atan2(input.vx, input.vz) : yaw, swing: false };
  }

  /**
   * A free spot far from the cat by the cat's route (walls count), not within the flee distance of
   * it, with a seeded per-mouse preference so that fleeing mice spread out.
   */
  private escapeSpot(catPos: Vec3, flee: number): HidingSpot | null {
    const catStart = nearestWaypoint(this.map, catPos, "cat");
    // One bounded search for the cat's route lengths to every spot (shared per decision).
    const catDist = catStart ? distancesFrom(this.map, "cat", catStart.id) : new Map<string, number>();
    let best: { s: HidingSpot; score: number } | null = null;
    for (const s of this.map.hidingSpots) {
      if (s.id === this.spot.id) continue;
      const owner = this.claims.takenBy(s.id);
      if (owner && owner !== this.id) continue;
      if (Math.hypot(s.pos[0] - catPos[0], s.pos[2] - catPos[2]) < flee) continue;
      const view = catViewPoint(this.map, s);
      const d = (view ? catDist.get(view) : undefined) ?? 30;
      const score = d * (0.75 + this.random() * 0.5);
      if (!best || score > best.score) best = { s, score };
    }
    return best?.s ?? null;
  }
}

/**
 * Hiding spots for the round's mouse bots, all different: hard bots prefer spots the cat cannot
 * get into (under, on top), easy bots take what comes.
 */
export function assignSpots(map: MapDef, count: number, difficulty: keyof typeof BOT_LEVEL, random: () => number): HidingSpot[] {
  const weight = difficulty === "hard" ? 1 : difficulty === "normal" ? 0.5 : 0;
  const scored = map.hidingSpots.map((s) => ({ s, k: (s.kind === "behind" ? 0 : weight) + random() }));
  scored.sort((a, b) => b.k - a.k);
  return Array.from({ length: count }, (_, i) => scored[i % scored.length]!.s);
}

// ---- Helpers ------------------------------------------------------------------------------------

function nearest<T extends { pos: Vec3 }>(xs: T[], from: Vec3): T | undefined {
  return xs.sort((a, b) => dist2(a.pos, from) - dist2(b.pos, from))[0];
}

function dist2(a: Vec3, b: Vec3): number {
  return (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2;
}

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

function turnToward(from: number, to: number, step: number): number {
  const d = angleDiff(to, from);
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
}

/** The net's reach for brains that want to know it. */
export const NET_REACH = NET.reach;
