// Bot brains (spec bot-players, rebuild-on-babylon D8). They decide from the anonymous percept only:
// this module must not import the room engine, the room or the perception code (a test checks).
// Movement follows the map's waypoint links with the same steering the map test walks.
import { BODY, BOT_LEVEL, BOT_TUNING, MOVE, NET } from "../../shared/constants";
import { yawTo, type Vec3 } from "../../shared/geom";
import type { BodyTag, HidingSpot, MapDef } from "../../shared/maps/types";
import { lineOfSight } from "../../shared/los";
import { arrived, clearWalk, findPath, linksFor, nearestWaypoint, reachableWaypoint, routesFrom, routeTo, speedOf, steer } from "../../shared/nav";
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

/** Without progress for this long, a bot gives up on its path. */
const STUCK_MS = 1500;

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

  next(body: Body, now: number, speed = speedOf(this.tag)): { vx: number; vz: number; jump: boolean } {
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
    else if (now - this.lastProgress.at > STUCK_MS) this.stuck = true;
    const input = steer(body, t, speed);
    if (this.jumpNext && body.onGround) {
      input.jump = true;
      this.jumpNext = false;
    }
    return input;
  }
}

/** What a bot may spend in a tick: the driver shares one allowance among the room's bots. */
export interface Work {
  /** Takes `n` route searches from the tick's allowance; false when they are used up. */
  search(n?: number): boolean;
}

const UNLIMITED: Work = { search: () => true };

/**
 * A path from where the body stands to a point near `goal`, via the waypoint graph. `startNear`
 * leaves from a known waypoint (the tested leg out of a hiding spot) instead of the nearest one the
 * body can walk straight to.
 */
export function planTo(map: MapDef, tag: BodyTag, from: Vec3, goalNear: string | null, final: Vec3 | null, now: number, startNear: string | null = null, avoid?: ReadonlySet<string>): PathFollower | null {
  const start = (startNear && !avoid?.has(startNear) ? startNear : null) ?? reachableWaypoint(map, from, tag, avoid)?.id ?? null;
  if (!start || !goalNear) return null;
  const ids = findPath(map, tag, start, goalNear);
  return ids && new PathFollower(map, tag, ids, final, now);
}

/** The cat's eye above its feet, for choosing where to look from. */
const CAT_EYE = 0.88;

/**
 * The cat waypoint nearest to a point among those with a clear view of it, from far enough away that
 * a mouse there is not below the cat's level view; else the nearest with a clear line, else the nearest.
 */
export function catViewPoint(map: MapDef, at: Vec3): string | null {
  const links = linksFor(map, "cat");
  const target: Vec3 = [at[0], at[1] + BODY.mouse.height / 2, at[2]];
  const near = map.waypoints
    .filter((w) => links.get(w.id)!.length > 0)
    .map((w) => ({ w, d: Math.hypot(w.pos[0] - at[0], w.pos[2] - at[2]) }))
    .sort((a, b) => a.d - b.d);
  const clear = near.slice(0, 8).filter(({ w }) => lineOfSight([w.pos[0], w.pos[1] + CAT_EYE, w.pos[2]], target, map.boxes));
  return (clear.find(({ d }) => d >= BOT_TUNING.lookFrom) ?? clear[0] ?? near[0])?.w.id ?? null;
}

const spotViews = new WeakMap<MapDef, Map<string, string | null>>();

/** Where the cat looks at a hiding spot from; worked out once per map. */
export function spotView(map: MapDef, spot: HidingSpot): string | null {
  let views = spotViews.get(map);
  if (!views) spotViews.set(map, (views = new Map(map.hidingSpots.map((s) => [s.id, catViewPoint(map, s.pos)]))));
  return views.get(spot.id) ?? null;
}

export interface Brain {
  think(p: Percept, body: Body, work?: Work): Intent;
}

// ---- The cat ------------------------------------------------------------------------------------

/** The cat keeps facing where it swung until the net has landed: its aim error counts. */
const SWING_HOLD_MS = NET.windUpMs + 100;

/**
 * A seeker bot. During hiding it waits at its spawn. Then it walks from hiding spot to hiding spot,
 * looking left and right on the way and around at each spot: the ones in the room it is in first,
 * near where it last saw a mouse, not the ones it checked lately. It runs after a mouse it has
 * noticed, straight if the way is clear and by the waypoints if not, and swings once the mouse has
 * been in the net's way for a moment, with the aim error of its difficulty. It gives up on a mouse
 * the net cannot reach, and after its patience runs out.
 */
export class SeekerBrain implements Brain {
  private path: PathFollower | null = null;
  private goal: HidingSpot | null = null;
  private checked: string[] = [];
  /** Standing and looking around: from when until when, and what it looks at first. */
  private look: { from: number; until: number; at: Vec3 } | null = null;
  private lastSeen: { pos: Vec3; at: number } | null = null;
  /** Where the search goes on after a mouse was lost. */
  private focus: { pos: Vec3; until: number } | null = null;
  /** Tracks the cat gave up on until a time. */
  private ignore = new Map<number, number>();
  private chase: { track: number; since: number; seenAt: number; inReachSince: number | null; barredSince: number | null; plannedAt: number; plannedFor: Vec3 } | null = null;
  private swung: { yaw: number; at: number } | null = null;
  /** Chasing without getting anywhere, whichever mouse it is after: from where, for how long, ms. */
  private stall: { pos: Vec3; ms: number; at: number } | null = null;
  /** After such a chase it searches elsewhere until this time, whatever it sees. */
  private calmUntil = 0;
  private readonly sway: number;

  constructor(
    private readonly map: MapDef,
    private readonly random: () => number,
  ) {
    this.sway = random() * 6;
  }

  think(p: Percept, body: Body, work: Work = UNLIMITED): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const yaw = p.self.yaw;
    if (p.phase !== "seeking") return { ...STILL, yaw };
    if (this.swung) {
      const t = p.now - this.swung.at;
      if (t < SWING_HOLD_MS) return { ...STILL, yaw: this.swung.yaw };
      // Out of balance for a moment after a swing.
      if (t < SWING_HOLD_MS + lvl.missPauseMs) return { ...STILL, yaw };
      this.swung = null;
    }
    for (const [track, until] of this.ignore) if (until <= p.now) this.ignore.delete(track);
    const mice = p.now < this.calmUntil ? [] : p.seen.filter((o) => o.kind === "mouse" && !this.ignore.has(o.track));
    const near = nearest(mice, body.pos);
    // It stays after the mouse it chases unless another one is clearly nearer.
    const same = mice.find((o) => o.track === this.chase?.track);
    const mouse = near && same && flat(same.pos, body.pos) - flat(near.pos, body.pos) < BOT_TUNING.switchBy ? same : near;
    if (mouse) return this.pursue(p, body, mouse.pos, mouse.track, work);
    // A mouse that dropped below its view right at its feet is still there for a moment.
    const c = this.chase;
    if (c && this.lastSeen && p.now - this.lastSeen.at < BOT_TUNING.atFeetMs && Math.hypot(this.lastSeen.pos[0] - body.pos[0], this.lastSeen.pos[2] - body.pos[2]) < NET.reach) return this.pursue(p, body, this.lastSeen.pos, c.track, work, false);
    return this.search(p, body, work);
  }

  private pursue(p: Percept, body: Body, mouse: Vec3, track: number, work: Work, inView = true): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const { now } = p;
    this.look = null;
    this.goal = null;
    if (!this.chase || this.chase.track !== track) {
      // A mouse that was out of view for a moment is the same chase: its patience runs on.
      const same = this.chase && now - this.chase.seenAt < 1500;
      this.path = null;
      this.chase = { track, since: same ? this.chase!.since : now, seenAt: now, inReachSince: null, barredSince: null, plannedAt: 0, plannedFor: mouse };
    }
    const c = this.chase;
    if (inView) {
      c.seenAt = now;
      this.lastSeen = { pos: mouse, at: now };
    }
    const d = Math.hypot(mouse[0] - body.pos[0], mouse[2] - body.pos[2]);
    const want = yawTo(body.pos[0], body.pos[2], mouse[0], mouse[2]);
    const yaw = turnToward(p.self.yaw, want, 0.35);
    const catchable = d < NET.reach && swingCatches(body.pos, want, mouse, this.map.boxes, false);
    if (catchable && d <= lvl.swingRange) c.inReachSince ??= now;
    else c.inReachSince = null;
    c.barredSince = !catchable && d < NET.reach ? (c.barredSince ?? now) : null;
    if (c.inReachSince !== null && now - c.inReachSince >= lvl.swingDelayMs && Math.abs(angleDiff(want, yaw)) < 0.45) {
      const err = ((this.random() * 2 - 1) * lvl.aimErrorDeg * Math.PI) / 180;
      this.swung = { yaw: want + err, at: now };
      c.inReachSince = null;
      this.stall = null;
      return { ...STILL, yaw: want + err, swing: true };
    }
    if (this.stalled(body.pos, now)) {
      this.calmUntil = now + BOT_TUNING.calmMs;
      this.stall = null;
      this.chase = null;
      this.lastSeen = null;
      this.focus = null;
      this.path = null;
      return { ...STILL, yaw: p.self.yaw };
    }
    if ((c.barredSince !== null && now - c.barredSince > BOT_TUNING.barredMs) || now - c.since > lvl.patienceMs) {
      this.ignore.set(track, now + BOT_TUNING.ignoreMs);
      this.chase = null;
      this.lastSeen = null;
      this.path = null;
      return { ...STILL, yaw: p.self.yaw };
    }
    const speed = MOVE.catSpeed * lvl.chaseSpeed;
    // Straight at the mouse when nothing is in the way, up to where the net reaches it with the mouse
    // still in view: closer, it would run over it and lose it.
    if (catchable && d <= BOT_TUNING.standOff) return { ...STILL, yaw };
    const stop = Math.max(0, d - BOT_TUNING.standOff);
    const to: Vec3 = [body.pos[0] + Math.sin(want) * stop, body.pos[1], body.pos[2] + Math.cos(want) * stop];
    // A way around something is walked to its end, or until the mouse has moved on: turning back to
    // the mouse as soon as the line looks clear leads into the same corner again.
    const detour = this.path && !this.path.done && !this.path.stuck && flat(c.plannedFor, mouse) < BOT_TUNING.replanAfter;
    if (d <= BOT_TUNING.standOff || (!detour && clearWalk(this.map, "cat", body.pos, to))) {
      this.path = null;
      const input = steer(body, mouse, speed);
      return { ...input, yaw, swing: false };
    }
    if (!detour && (!this.path || this.path.done || this.path.stuck || now - c.plannedAt > 700) && work.search()) {
      this.path = planTo(this.map, "cat", body.pos, catViewPoint(this.map, mouse), null, now);
      c.plannedAt = now;
      c.plannedFor = mouse;
    }
    const input = this.path && !this.path.done ? this.path.next(body, now, speed) : { vx: 0, vz: 0, jump: false };
    return { ...input, yaw, swing: false };
  }

  /** Whether the cat has been chasing on one spot for too long; only the time it chases counts. */
  private stalled(pos: Vec3, now: number): boolean {
    if (!this.stall || flat(this.stall.pos, pos) > BOT_TUNING.stallRadius) this.stall = { pos: [...pos] as Vec3, ms: 0, at: now };
    this.stall.ms += Math.min(100, now - this.stall.at);
    this.stall.at = now;
    return this.stall.ms > BOT_TUNING.stallMs;
  }

  private search(p: Percept, body: Body, work: Work): Intent {
    const lvl = BOT_LEVEL[p.difficulty];
    const { now } = p;
    const yaw = p.self.yaw;
    if (this.chase && now - this.chase.seenAt > 1500) this.chase = null;
    // Lost sight: run to where it was last seen, look around there and go on searching nearby.
    if (this.lastSeen) {
      if (!work.search()) return { ...STILL, yaw };
      const seen = this.lastSeen.pos;
      this.lastSeen = null;
      this.goal = null;
      this.look = null;
      this.focus = { pos: seen, until: now + BOT_TUNING.focusMs };
      this.path = planTo(this.map, "cat", body.pos, catViewPoint(this.map, seen), null, now);
    }
    if (this.look) {
      if (now < this.look.until) {
        // At the spot first, then a sweep to both sides of it.
        const at = yawTo(body.pos[0], body.pos[2], this.look.at[0], this.look.at[2]);
        const k = (now - this.look.from) / (this.look.until - this.look.from);
        const sweep = k < 0.4 ? 0 : Math.sin(((k - 0.4) / 0.6) * Math.PI * 2) * 1.2;
        return { ...STILL, yaw: turnToward(yaw, at + sweep, 0.16) };
      }
      this.look = null;
    }
    if (this.path?.done) {
      const at = this.goal?.pos ?? this.focus?.pos ?? null;
      if (this.goal) this.remember(this.goal.id, lvl.memory);
      this.path = null;
      this.goal = null;
      if (at) {
        this.look = { from: now, until: now + lvl.lookMs * (0.8 + this.random() * 0.4), at };
        return { ...STILL, yaw };
      }
    }
    if (!this.path || this.path.stuck) {
      if (this.goal) this.remember(this.goal.id, lvl.memory);
      if (!work.search()) return { ...STILL, yaw };
      this.goal = this.pickSpot(body.pos, now);
      this.path = this.goal && planTo(this.map, "cat", body.pos, spotView(this.map, this.goal), null, now);
      if (!this.path) {
        // No way there: skip it and try another one next tick.
        if (this.goal) this.remember(this.goal.id, this.map.hidingSpots.length);
        this.goal = null;
        return { ...STILL, yaw };
      }
    }
    const running = !this.goal && this.focus !== null && now < this.focus.until;
    const input = this.path.next(body, now, MOVE.catSpeed * (running ? lvl.chaseSpeed : lvl.searchSpeed));
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    // Its head goes from side to side as it walks.
    const glance = running ? 0 : Math.sin(now / 520 + this.sway) * 0.5;
    return { ...input, yaw: moving ? turnToward(yaw, Math.atan2(input.vx, input.vz) + glance, 0.2) : yaw, swing: false };
  }

  private remember(id: string, memory: number): void {
    this.checked = [...this.checked.filter((x) => x !== id), id].slice(-Math.max(1, memory));
  }

  private pickSpot(from: Vec3, now: number): HidingSpot | null {
    const open = this.map.hidingSpots.filter((s) => !this.checked.includes(s.id));
    const pool = open.length ? open : this.map.hidingSpots;
    const around = this.focus && now < this.focus.until ? this.focus.pos : from;
    const room = this.roomOf(around);
    // Nearest first, the same room before the others, with some randomness so two rounds differ.
    const scored = pool.map((s) => ({ s, d: (Math.hypot(s.pos[0] - around[0], s.pos[2] - around[2]) + (s.room === room ? 0 : 5)) * (0.6 + this.random() * 0.8) }));
    scored.sort((a, b) => a.d - b.d);
    return scored[0]?.s ?? null;
  }

  private roomOf(p: Vec3): string | null {
    return this.map.rooms.find((r) => p[0] >= r.min[0] && p[0] <= r.max[0] && p[2] >= r.min[2] && p[2] <= r.max[2])?.id ?? null;
  }
}

// ---- The mouse ----------------------------------------------------------------------------------

/** Shared among one room's mouse bots so that no two run to the same spot. */
export interface SpotClaims {
  claim(bot: string, spot: string): void;
  takenBy(spot: string): string | null;
}

/** A fleeing mouse looks again whether its way is still good this often. */
const RETHINK_MS = 700;

/** A mouse tells how fast the cat comes nearer from this much watching. */
const CLOSING_MS = 400;

/**
 * A mouse bot. During hiding it goes to the spot the driver gave it (each mouse a different one),
 * after a moment of its own. While seeking it stays still, even with the cat walking by, until the
 * cat runs at it from closer than its flee distance, or stands over it. Then it runs to a free spot
 * that is far from the cat, by a way that keeps clear of the cat.
 */
export class MouseBrain implements Brain {
  private path: PathFollower | null = null;
  private fleeing = false;
  private fledAt = -Infinity;
  /** The spot the mouse is at: it leaves by that spot's approach waypoint. */
  private at: HidingSpot | null = null;
  /** Start waypoints whose first leg got stuck, skipped on the next tries. */
  private avoid = new Set<string>();
  /** The cat's distance a moment ago, to tell an approach from a cat walking by. */
  private catWas: { d: number; at: number }[] = [];
  private readonly delayMs: number;
  private startedAt: number | null = null;

  constructor(
    private readonly map: MapDef,
    private spot: HidingSpot,
    private readonly id: string,
    private readonly claims: SpotClaims,
    private readonly random: () => number,
  ) {
    claims.claim(id, spot.id);
    this.delayMs = random() * 2500;
  }

  think(p: Percept, body: Body, work: Work = UNLIMITED): Intent {
    const yaw = p.self.yaw;
    if (p.phase !== "hiding" && p.phase !== "seeking") return { ...STILL, yaw };
    this.startedAt ??= p.now;
    if (p.phase === "hiding" && p.now - this.startedAt < this.delayMs) return { ...STILL, yaw };
    const cat = p.phase === "seeking" ? p.seen.find((o) => o.kind === "cat") : undefined;
    if (cat && this.threatened(p, body, cat.pos, cat.yaw) && p.now - this.fledAt > RETHINK_MS) this.flee(p, body, cat.pos, work);
    if (!cat) this.catWas = [];
    if (p.phase === "hiding" && p.taken?.includes(this.spot.id) && this.at !== this.spot) this.goElsewhere(p, body);
    if (!this.path && !arrived(body, this.spot.pos)) {
      if (!work.search()) return { ...STILL, yaw };
      this.path = planTo(this.map, "mouse", body.pos, this.spot.near, this.spot.pos, p.now, this.at?.near ?? null, this.avoid);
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

  /** Somebody is already in its spot: it goes to the nearest one that is free. */
  private goElsewhere(p: Percept, body: Body): void {
    const free = this.map.hidingSpots.filter((s) => !p.taken?.includes(s.id) && !this.claims.takenBy(s.id));
    const s = nearest(free, body.pos);
    if (!s) return;
    this.spot = s;
    this.claims.claim(this.id, s.id);
    this.path = null;
    this.avoid.clear();
  }

  /** Whether the cat is coming for this mouse, as far as the mouse can tell from looking at it. */
  private threatened(p: Percept, body: Body, cat: Vec3, catYaw: number): boolean {
    const d = Math.hypot(cat[0] - body.pos[0], cat[2] - body.pos[2]);
    // Its speed over a whole window: a person's cat moves in steps of 100 ms.
    this.catWas.push({ d, at: p.now });
    while (this.catWas[1] && p.now - this.catWas[1].at >= CLOSING_MS) this.catWas.shift();
    const was = this.catWas[0]!;
    const closing = p.now - was.at >= CLOSING_MS ? ((was.d - d) * 1000) / (p.now - was.at) : 0;
    // On the way to a new spot it only turns back when it would run into the cat.
    if (this.fleeing) return d < BOT_TUNING.tooClose && d < was.d;
    const facing = Math.abs(angleDiff(catYaw, yawTo(cat[0], cat[2], body.pos[0], body.pos[2]))) < 0.6;
    if (!facing) return d < 0.8;
    return d < BOT_TUNING.tooClose || (d < BOT_LEVEL[p.difficulty].fleeDistance && closing > BOT_TUNING.chargeSpeed);
  }

  /**
   * Runs to a free spot far from the cat by the cat's route (walls count) and not much farther for
   * the mouse, by a way that keeps clear of the cat, with a seeded preference per mouse so that
   * fleeing mice spread out. Two searches of the tick's allowance; without them it keeps its plan.
   */
  private flee(p: Percept, body: Body, cat: Vec3, work: Work): void {
    const flee = BOT_LEVEL[p.difficulty].fleeDistance;
    const catStart = nearestWaypoint(this.map, cat, "cat");
    const start = this.at?.near ?? reachableWaypoint(this.map, body.pos, "mouse")?.id;
    if (!catStart || !start || !work.search(2)) return;
    this.fledAt = p.now;
    const catDist = routesFrom(this.map, "cat", catStart.id).dist;
    const routes = routesFrom(this.map, "mouse", start, (at) => {
      const d = Math.hypot(at[0] - cat[0], at[2] - cat[2]);
      return d < 1.5 ? 12 : d < 2.5 ? 4 : 0;
    });
    let best: { s: HidingSpot; score: number } | null = null;
    for (const s of this.map.hidingSpots) {
      if (s.id === this.spot.id) continue;
      const owner = this.claims.takenBy(s.id);
      if ((owner && owner !== this.id) || p.taken?.includes(s.id)) continue;
      if (Math.hypot(s.pos[0] - cat[0], s.pos[2] - cat[2]) < flee) continue;
      const way = routes.dist.get(s.near);
      if (way === undefined) continue;
      const view = spotView(this.map, s);
      const far = (view ? catDist.get(view) : undefined) ?? 20;
      const score = far * (0.75 + this.random() * 0.5) - way * 0.6;
      if (!best || score > best.score) best = { s, score };
    }
    if (!best) return;
    this.spot = best.s;
    this.claims.claim(this.id, best.s.id);
    this.path = new PathFollower(this.map, "mouse", routeTo(routes, best.s.near)!, best.s.pos, p.now);
    this.at = null;
    this.fleeing = true;
  }
}

/**
 * Hiding spots for the round's mouse bots, all different: hard bots prefer spots the cat cannot
 * get into (under, on top) and away from where it starts, easy bots take what comes.
 */
export function assignSpots(map: MapDef, count: number, difficulty: keyof typeof BOT_LEVEL, random: () => number): HidingSpot[] {
  const weight = difficulty === "hard" ? 1 : difficulty === "normal" ? 0.5 : 0;
  const cat = map.catSpawn.pos;
  const far = (s: HidingSpot) => Math.min(1, Math.hypot(s.pos[0] - cat[0], s.pos[2] - cat[2]) / 7);
  const scored = map.hidingSpots.map((s) => ({ s, k: ((s.kind === "behind" ? 0 : 0.6) + far(s)) * weight * 0.7 + random() }));
  scored.sort((a, b) => b.k - a.k);
  return Array.from({ length: count }, (_, i) => scored[i % scored.length]!.s);
}

// ---- Helpers ------------------------------------------------------------------------------------

function nearest<T extends { pos: Vec3 }>(xs: T[], from: Vec3): T | undefined {
  return xs.sort((a, b) => dist2(a.pos, from) - dist2(b.pos, from))[0];
}

/** Distance over the floor. */
function flat(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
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
