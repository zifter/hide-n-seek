// Bot brains (spec bot-players, rebuild-on-babylon D8). They decide from the anonymous percept only:
// this module must not import the room engine, the room or the perception code (a test checks).
// Movement follows the map's waypoint links with the same steering the map test walks.
import { BOT_LEVEL, MOVE, NET } from "../../shared/constants";
import { yawTo, type Vec3 } from "../../shared/geom";
import type { BodyTag, HidingSpot, MapDef } from "../../shared/maps/types";
import { arrived, findPath, linksFor, nearestWaypoint, speedOf, steer } from "../../shared/nav";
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

/** A path from where the body stands to a point near `goal`, via the waypoint graph. */
export function planTo(map: MapDef, tag: BodyTag, from: Vec3, goal: Vec3, goalNear: string | null, final: Vec3 | null, now: number): PathFollower | null {
  const start = nearestWaypoint(map, from, tag);
  const end = goalNear ?? nearestWaypoint(map, goal, tag)?.id ?? null;
  if (!start || !end) return null;
  const ids = findPath(map, tag, start.id, end);
  if (!ids) return null;
  return new PathFollower(map, tag, ids, final, now);
}

export interface Brain {
  think(p: Percept, body: Body): Intent;
}

// ---- The cat ------------------------------------------------------------------------------------

/**
 * A seeker bot: during hiding it waits at its spawn; then it searches the hiding spots, nearest
 * first, skipping the ones it checked lately; it chases a mouse it sees and swings when it is close
 * and in front, with the aim error of its difficulty.
 */
export class SeekerBrain implements Brain {
  private path: PathFollower | null = null;
  private goal: HidingSpot | null = null;
  private checked: string[] = [];
  private lookUntil = 0;
  private lastSeen: { pos: Vec3; at: number } | null = null;

  constructor(
    private readonly map: MapDef,
    private readonly random: () => number,
  ) {}

  think(p: Percept, body: Body): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const yaw = p.self.yaw;
    if (p.phase !== "seeking") return { ...STILL, yaw };
    const mouse = nearest(p.seen.filter((o) => o.kind === "mouse"), body.pos);
    if (mouse) {
      this.lastSeen = { pos: mouse.pos, at: p.now };
      this.path = null;
      const d = Math.hypot(mouse.pos[0] - body.pos[0], mouse.pos[2] - body.pos[2]);
      const want = yawTo(body.pos[0], body.pos[2], mouse.pos[0], mouse.pos[2]);
      const off = Math.abs(angleDiff(want, yaw));
      if (d <= lvl.swingRange && off < 0.45) {
        const err = ((this.random() * 2 - 1) * lvl.aimErrorDeg * Math.PI) / 180;
        return { ...STILL, yaw: want + err, swing: true };
      }
      const input = d > 0.6 ? steer(body, mouse.pos, MOVE.catSpeed) : { vx: 0, vz: 0, jump: false };
      return { ...input, yaw: want, swing: false };
    }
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
      if (this.goal && this.path?.done) {
        this.checked.push(this.goal.id);
        this.checked = this.checked.slice(-lvl.memory);
        this.lookUntil = p.now + 700;
        this.path = null;
        return { ...STILL, yaw };
      }
      this.goal = this.pickSpot(body.pos);
      // Walk to the spot's waypoint (within reach of the spot), then look at it.
      this.path = this.goal ? planTo(this.map, "cat", body.pos, this.goal.pos, this.goal.near, null, p.now) : null;
      if (!this.path) return { ...STILL, yaw };
    }
    const input = this.path.next(body, p.now);
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    return { ...input, yaw: moving ? turnToward(yaw, Math.atan2(input.vx, input.vz), 0.25) : yaw, swing: false };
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

/**
 * A mouse bot: during hiding it goes to the spot the driver gave it (each mouse a different one);
 * while seeking it stays still unless it sees the cat closer than its flee distance, then it runs
 * to the hiding spot farthest from the cat.
 */
export class MouseBrain implements Brain {
  private path: PathFollower | null = null;
  private fleeing = false;

  constructor(
    private readonly map: MapDef,
    private spot: HidingSpot,
  ) {}

  think(p: Percept, body: Body): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const yaw = p.self.yaw;
    if (p.phase !== "hiding" && p.phase !== "seeking") return { ...STILL, yaw };
    const cat = p.seen.find((o) => o.kind === "cat");
    if (p.phase === "seeking" && cat && !this.fleeing) {
      const d = Math.hypot(cat.pos[0] - body.pos[0], cat.pos[2] - body.pos[2]);
      if (d < lvl.fleeDistance) {
        const away = [...this.map.hidingSpots].filter((s) => s.id !== this.spot.id).sort((a, b) => dist2(b.pos, cat.pos) - dist2(a.pos, cat.pos))[0];
        if (away) {
          this.spot = away;
          this.path = planTo(this.map, "mouse", body.pos, away.pos, away.near, away.pos, p.now);
          this.fleeing = true;
        }
      }
    }
    if (!this.path && !this.atSpot(body)) this.path = planTo(this.map, "mouse", body.pos, this.spot.pos, this.spot.near, this.spot.pos, p.now);
    if (!this.path || this.path.done) {
      this.path = null;
      this.fleeing = false;
      return { ...STILL, yaw };
    }
    if (this.path.stuck) {
      this.path = null;
      return { ...STILL, yaw };
    }
    const input = this.path.next(body, p.now);
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    return { ...input, yaw: moving ? Math.atan2(input.vx, input.vz) : yaw, swing: false };
  }

  private atSpot(body: Body): boolean {
    return arrived(body, this.spot.pos);
  }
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
