// Bot brains (spec bot-players, rebuild-on-babylon D8). They decide from the anonymous percept only:
// this module must not import the room engine, the room or the perception code (a test checks).
// Movement follows the map's waypoint links with the same steering the map test walks.
import { BODY, BOT_CAGE, BOT_ECHO, BOT_FINALE, BOT_GUN, BOT_ITEMS, BOT_LEVEL, BOT_PACK, BOT_TUNING, BOT_VIEW_HALF_DEG, BOT_VIEW_HALF_V_DEG, CAGE, ECHO, ECONOMY, FINALE, LIGHTS, MOVE, NET, NET_GUN } from "../../shared/constants";
import { cageExits } from "../../shared/cage";
import { reachable } from "../../shared/cheese";
import { yawTo, type Box, type Vec3 } from "../../shared/geom";
import type { BodyTag, HidingSpot, LightSwitch, MapDef } from "../../shared/maps/types";
import { crossesTrap, popperPath, trapPlace } from "../../shared/items";
import { roomAt, standAt, type LightsView } from "../../shared/lights";
import { lineOfSight } from "../../shared/los";
import { arrived, clearWalk, findPath, linksFor, nearestWaypoint, reachableWaypoint, routesFrom, routeTo, speedOf, steer, wayOut } from "../../shared/nav";
import type { FlyingNet } from "../../shared/net-gun";
import { aimAt, swingCatches, type Catchable } from "../../shared/net-check";
import type { Body } from "../../shared/physics";
import { busyPlaces } from "./busy";
import type { BotLevel, CagePercept, CheesePercept, EchoPercept, Intent, ItemsPercept, Observation, Percept } from "./types";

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

/** The level this bot plays at. */
const levelOf = (p: Percept): BotLevel => p.level ?? BOT_LEVEL[p.difficulty];

/** How fast the cat can go now: not every cat makes the most of the finale. */
const pace = (p: Percept): number => MOVE.catSpeed * (p.finale ? 1 + (FINALE.catSpeed - 1) * BOT_FINALE[p.difficulty].hurry : 1) * (p.speed ?? 1);

const STILL: Omit<Intent, "yaw"> = { vx: 0, vz: 0, jump: false, swing: false };

const BOT_VIEW_HALF = (BOT_VIEW_HALF_DEG * Math.PI) / 180;
const BOT_VIEW_HALF_V = (BOT_VIEW_HALF_V_DEG * Math.PI) / 180;

/** Without progress for this long, a bot gives up on its path. */
const STUCK_MS = 1500;
/** Without progress for this long, it steps back to the middle of the last waypoint and tries the leg again. */
const RETRY_MS = 400;
/** How near to the middle that is, m: a leg is only sure to be clear from there. */
const RETRY_WITHIN = 0.005;
/** A decision holds for one turn of the room's loop, s: a last step longer than that would overshoot. */
const DECISION_S = 0.05;

/** Follows a waypoint path, then walks to a final point. Reports when stuck. */
export class PathFollower {
  private i = 0;
  private jumpNext = false;
  private lastProgress = { at: 0, dist: Infinity };
  /** The leg it has already tried again, and until when it steps back for that. */
  private retried = -1;
  private backUntil = 0;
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

  /** The waypoint it walks to now, or null on the way to the final point. */
  nextId(): string | null {
    return this.ids[this.i] ?? null;
  }

  /** Whether the rest of the way from `at` leads over a trap. */
  crosses(at: Vec3, trap: Vec3): boolean {
    const legs = [at, ...this.ids.slice(this.i).map((id) => this.map.waypoints.find((w) => w.id === id)!.pos), ...(this.final ? [this.final] : [])];
    return legs.some((to, i) => i > 0 && crossesTrap(legs[i - 1]!, to, trap) !== null);
  }

  /** The waypoint being walked to, then the final point, then nothing. */
  private target(): Vec3 | null {
    if (this.i < this.ids.length) return this.map.waypoints.find((w) => w.id === this.ids[this.i])!.pos;
    return this.i === this.ids.length ? this.final : null;
  }

  private jumps(from: string | undefined, to: string | undefined): boolean {
    return !!(from && to && linksFor(this.map, this.tag).get(from)?.find((l) => l.to === to)?.jump);
  }

  next(body: Body, now: number, speed = speedOf(this.tag)): { vx: number; vz: number; jump: boolean } {
    let t = this.target();
    while (t && arrived(body, t)) {
      const from = this.ids[this.i];
      this.i++;
      const to = this.ids[this.i];
      // The link from the waypoint just reached decides whether the next leg starts with a jump.
      this.jumpNext = this.jumps(from, to);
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
    // A corner cut a little short on arriving can catch the body on an edge beside the leg.
    const last = this.i > 0 ? this.map.waypoints.find((w) => w.id === this.ids[this.i - 1])!.pos : null;
    if (last && this.retried !== this.i && now - this.lastProgress.at > RETRY_MS && body.onGround && Math.abs(body.pos[1] - last[1]) < 0.02) {
      this.retried = this.i;
      this.backUntil = now + STUCK_MS;
    }
    if (last && now < this.backUntil) {
      const back = Math.hypot(last[0] - body.pos[0], last[2] - body.pos[2]);
      this.lastProgress = { at: now, dist: Infinity };
      if (back > RETRY_WITHIN) return steer(body, last, speed, DECISION_S);
      this.backUntil = 0;
      this.jumpNext = this.jumps(this.ids[this.i - 1], this.ids[this.i]);
    }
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
 * Makes the first leg to a waypoint the body did not get to dearer than any way round, m; the later it was tried, the dearer.
 * Without such waypoints nothing.
 */
const notFirst = (map: MapDef, start: string, avoid?: ReadonlySet<string>): ((at: Vec3, from: Vec3) => number) | undefined => {
  if (!avoid?.size) return undefined;
  const from0 = map.waypoints.find((w) => w.id === start)!.pos;
  const bad = [...avoid].map((id) => map.waypoints.find((w) => w.id === id)!.pos);
  return (at, from) => (from === from0 ? 100 * (bad.indexOf(at) + 1) : 0);
};

/**
 * A path from where the body stands to a point near `goal`, via the waypoint graph. `startNear`
 * leaves from a known waypoint (the tested leg out of a hiding spot) instead of the nearest one the
 * body can walk straight to. `penalty` makes some legs dearer, as in `routesFrom`.
 */
export function planTo(map: MapDef, tag: BodyTag, from: Vec3, goalNear: string | null, final: Vec3 | null, now: number, startNear: string | null = null, avoid?: ReadonlySet<string>, penalty?: (at: Vec3, from: Vec3) => number): PathFollower | null {
  const start = (startNear && !avoid?.has(startNear) ? startNear : null) ?? reachableWaypoint(map, from, tag, avoid)?.id ?? null;
  if (!start || !goalNear) return null;
  // The cat may stand on the first waypoint: then the second is what its way begins with.
  penalty ??= tag === "cat" ? notFirst(map, start, avoid) : undefined;
  const ids = penalty ? routeTo(routesFrom(map, tag, start, penalty), goalNear) : findPath(map, tag, start, goalNear);
  // A cat that is past the first waypoint already does not turn back to it: it would lose the mouse it sees.
  const [first, second] = (tag === "cat" && ids ? ids : []).map((id) => map.waypoints.find((w) => w.id === id)!.pos);
  if (first && second && !avoid?.has(ids![1]!) && Math.abs(second[1] - from[1]) < 0.02 && clearWalk(map, tag, from, second)) ids!.shift();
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
    .map((w) => ({ w, d: apart(w.pos, at) }))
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

/** What the cat goes for: a mouse, or an object with its box. Objects have negative track numbers. */
interface Target {
  pos: Vec3;
  track: number;
  box?: Box;
  safe?: boolean;
}

/** What the cat knows about an object while it stays in view. */
interface Watched {
  pos: Vec3;
  /** The last wobble it had a chance to notice. */
  wobble: number | null;
  suspect: boolean;
  /** Not suspicious before this: it swung at it and nothing happened, or it could not get at it. */
  clearUntil: number;
  /** Which way it faced, and where and how it was last seen. */
  yaw: number;
  last: { pos: Vec3; yaw: number; lying?: boolean };
  /** Left because the net cannot get there: hopping on does not bring the cat back early. */
  barred: boolean;
}

/**
 * What the bot cats of one round tell each other, as friends in a call would (Infection): where each is and where it is going,
 * and which hiding spots it has looked at. A cat that is alone has none.
 */
export interface Pack {
  tell(cat: string, at: Vec3, to: Vec3): void;
  others(cat: string): { at: Vec3; to: Vec3 }[];
  looked(cat: string, spot: string, now: number): void;
  /** Whether another one has looked there a short while ago. */
  lately(cat: string, spot: string, now: number): boolean;
}

/** An object that comes into view this soon where a watched mouse was, is that mouse, ms. */
const VANISHED_MS = 600;

/** The cat goes to a place it heard hopping at most this often, ms. */
const KNOCK_MS = 2500;

/** A mouse slower than this sits still, m/ms. */
const STILL_BELOW = 0.0003;

/** The cat keeps its net on the mouse until the hoop is down. */
const SWING_HOLD_MS = NET.windUpMs + 100;

/**
 * A seeker bot. During hiding it waits at its spawn. Then it walks from hiding spot to hiding spot,
 * looking left and right on the way and around at each spot: the ones in the room it is in first,
 * near where it last saw a mouse, not the ones it checked lately. It runs after a mouse it has
 * noticed, straight if the way is clear and by the waypoints if not, and swings once the mouse has
 * been in the net's way for a moment, with the aim error of its difficulty. It gives up on a mouse
 * the net cannot reach, and after its patience runs out. It also swings, once, at an object it got
 * suspicious of: one that moved, turned, wobbled or showed a tail in its view, or that stands where a mouse
 * it was watching disappeared (spec bot-players, shared flaw schedule). A hop it hears brings it to
 * the place, and an object standing there is suspicious too. In an evening round it hears a cord, goes there
 * unless it is after a mouse, switches the light on and searches that room (spec lights-out).
 */
export class SeekerBrain implements Brain {
  private path: PathFollower | null = null;
  private goal: HidingSpot | null = null;
  private checked: string[] = [];
  /** Standing and looking around: from when until when, and what it looks at first. */
  private look: { from: number; until: number; at: Vec3; tick: number; seen: Map<string, number> } | null = null;
  /** Walking on from a look: it still turns its head far to both sides until then. */
  private glanceUntil = 0;
  /** Where it stood for its last look. */
  private lookedFrom: Vec3 | null = null;
  /** Spots it left out because it had just stood where it looks at them from: they come before any it goes back to. */
  private later = new Set<string>();
  /** Every spot it has looked at. */
  private visited = new Set<string>();
  private lastSeen: { pos: Vec3; at: number } | null = null;
  /** Where the search goes on after a mouse was lost. */
  private focus: { pos: Vec3; until: number } | null = null;
  /** Tracks the cat gave up on until a time. */
  private ignore = new Map<number, number>();
  private chase: { track: number; since: number; seenAt: number; inReachSince: number | null; barredSince: number | null; plannedAt: number; plannedFor: Vec3; box: Box | null } | null = null;
  private objects = new Map<number, Watched>();
  private objectsAt = 0;
  /** Where it last watched a mouse in the open. */
  private watched: { pos: Vec3; at: number } | null = null;
  /** How the mouse it saw last ran, m/ms along x and z. */
  private runs: readonly [number, number] = [0, 0];
  /** Its swing: at what, and how far it aims beside that, rad. */
  private swung: { at: number; track: number; body: Catchable; off: [yaw: number, pitch: number] } | null = null;
  /** The last hop it heard, or the nearest find of its `echo`: it goes there `from` then on, once. What the echo showed makes no object suspicious by itself: a mouse in its own shape is none. */
  private knock: { pos: Vec3; from: number; went: boolean; echo?: boolean } | null = null;
  /** Chasing without getting anywhere, whichever mouse it is after: from where, for how long, ms. */
  private stall: { pos: Vec3; ms: number; at: number } | null = null;
  /** Where it was lately while it was trying to get on. */
  private tries: { pos: Vec3; at: number }[] = [];
  /** Waypoints it did not get to from where it stands, the last one last: its next way does not begin with them, until it has got away from there. */
  private avoid = new Set<string>();
  private avoidAt: Vec3 | null = null;
  /** After such a chase it searches elsewhere until this time, whatever it sees. */
  private calmUntil = 0;
  /** Cheese spots it has seen with their piece. */
  private full = new Set<string>();
  private delivered = 0;
  /** Crumbs in its view: since when, when it last chose which way to go, and the end it has been to. */
  private trail: { since: number; at: number; end: Vec3 | null } | null = null;
  /** The cord it goes to, to switch the light on, and the dark rooms it has made up its mind about. */
  private lamp: { cord: LightSwitch; path: PathFollower } | null = null;
  private darkKnown = new Map<string, { from: number; inside: boolean }>();
  /** Where a popper showed mice, besides the nearest one: it looks there next. */
  private tips: { pos: Vec3; from: number; until: number }[] = [];
  /** Its echo: when it will call without a better reason, and what the last wave has shown so far. */
  private callAt: number | null = null;
  private echoed: { settleAt: number; found: { pos: Vec3; spot: boolean }[] } | null = null;
  private echoedUpTo = -Infinity;
  /** The blurred spot it may swing into, and the places in it that it has thought about. */
  private blur: { pos: Vec3; until: number; thought: Vec3[] } | null = null;
  /** The mouse its net gun follows: since when, and where it was a moment ago. */
  private aim: { track: number; since: number; seen: { pos: Vec3; at: number }[] } | null = null;
  /** The mouse in a trap it has been told of. */
  private heldAt: Vec3 | null = null;
  /** When a popper last showed it something. */
  private shownAt = -Infinity;
  /** It has heard the fuse box. */
  private fuseHeard = false;
  /** The last time it saw the lamps go down. */
  private dimmed = -1;
  /** The last time it heard the door of the cage. */
  private creaked = -Infinity;
  /** How much nearer places by the cage are to it now; 1 while it is empty. */
  private keeps = 1;
  private readonly sway: number;
  /** Other cats in its view. */
  private cats: Vec3[] = [];

  constructor(
    private readonly map: MapDef,
    private readonly random: () => number,
    private readonly pack: { id: string; all: Pack } | null = null,
  ) {
    this.sway = random() * 6;
  }

  /** What had happened before it was a cat is no clue. */
  begin(delivered: number, fuseOut: boolean): void {
    this.delivered = delivered;
    this.fuseHeard = fuseOut;
  }

  think(p: Percept, body: Body, work: Work = UNLIMITED): Intent {
    if (this.getsNowhere(body.pos, p.now)) {
      const to = this.lamp?.path.nextId() ?? this.path?.nextId();
      if (to) {
        this.avoid.delete(to);
        this.avoid.add(to);
      }
      // No way out is left: what it could not get to earlier may do now.
      if (to && !wayOut(this.map, body.pos, "cat", this.avoid)) this.avoid = new Set([to]);
      if (this.goal) this.remember(this.goal.id, levelOf(p).memory, p.now);
      this.avoidAt = [...body.pos] as Vec3;
      this.lamp = null;
      this.goElsewhere(p.now);
    } else if (this.avoidAt && apart(this.avoidAt, body.pos) > BOT_TUNING.headwayWithin) {
      this.avoid.clear();
      this.avoidAt = null;
    }
    this.cats = p.cats ?? [];
    const next = this.act(p, body, work);
    // A look around and a swing are why it stands: what comes after them is a new try.
    if (p.phase !== "seeking" || this.look || this.swung) this.tries = [];
    this.pack?.all.tell(this.pack.id, body.pos, this.chase?.plannedFor ?? (this.lamp && standAt(this.lamp.cord, "cat")) ?? this.goal?.pos ?? (this.path && this.focus?.pos) ?? body.pos);
    return next;
  }

  private act(p: Percept, body: Body, work: Work): Intent {
    const lvl = levelOf(p);
    const yaw = p.self.yaw;
    if (p.phase !== "seeking") return { ...STILL, yaw };
    const knock = p.knocks && nearest([...p.knocks].map((pos) => ({ pos })), body.pos);
    // A mouse hopping on is one noise: the cat does not start over for every hop.
    if (knock && !(this.knock && p.now < this.knock.from + KNOCK_MS && flat(this.knock.pos, knock.pos) < BOT_TUNING.heardWithin)) this.knock = { pos: knock.pos, from: p.now + lvl.reactionMs, went: false };
    if (p.items) this.watchItems(p, p.items, body.pos, lvl.reactionMs);
    if (p.echo) this.watchEcho(p, p.echo, body.pos);
    this.keeps = p.cage?.inside ? BOT_CAGE[p.difficulty].keeps : 1;
    const door = this.map.cage && p.cage?.creak;
    if (door && door !== this.creaked) {
      this.creaked = door;
      // A mouse it is after is worth more. It goes there once, looks around near it and searches on.
      if (!this.chase && this.random() < BOT_CAGE[p.difficulty].listen) this.knock = { pos: this.map.cage!.pos, from: p.now + lvl.reactionMs, went: false, echo: true };
    }
    const suspect = this.watchObjects(p, body.pos);
    if (this.swung) {
      const t = p.now - this.swung.at;
      if (t < SWING_HOLD_MS) {
        // It follows the mouse with the net, as badly as it aimed.
        const { track, body: last } = this.swung;
        const mouse = p.seen.find((o) => o.track === track)?.pos;
        if (mouse) this.sees(mouse, p.now);
        this.swung.body = mouse ?? p.objects.find((o) => -o.track === track)?.box ?? (Array.isArray(last) ? this.runsTo(p.now) : null) ?? last;
        return { ...STILL, ...this.aimed(body.pos) };
      }
      // Out of balance for a moment after a swing.
      if (t < SWING_HOLD_MS + lvl.missPauseMs) return { ...STILL, yaw };
      this.swung = null;
    }
    for (const [track, until] of this.ignore) if (until <= p.now) this.ignore.delete(track);
    const mice = p.now < this.calmUntil ? [] : p.seen.filter((o) => o.kind === "mouse" && !this.ignore.has(o.track));
    // One with cheese is slow and shows from afar: it goes for that one from a little farther off.
    // One that another cat is nearer to and after is that cat's, if there is a choice.
    const near = nearest(mice, body.pos, (o) => (o.cheese ? BOT_TUNING.carrierBonus : 0) - (this.isTaken(o.pos, body.pos) ? BOT_PACK.leave : 0));
    // It stays after the mouse it chases unless another one is clearly nearer.
    const same = mice.find((o) => o.track === this.chase?.track);
    const mouse = near && same && flat(same.pos, body.pos) - flat(near.pos, body.pos) < BOT_TUNING.switchBy ? same : near;
    if (mouse) {
      const next = this.pursue(p, body, mouse, work);
      const use = next.swing ? null : this.netShot(p, body, mouse);
      return use ? { ...next, use } : next;
    }
    if (suspect && p.now >= this.calmUntil) return this.pursue(p, body, suspect, work);
    // A mouse that dropped below its view right at its feet is still there for a moment.
    const c = this.chase;
    if (c && this.lastSeen && p.now - this.lastSeen.at < BOT_TUNING.atFeetMs && Math.hypot(this.lastSeen.pos[0] - body.pos[0], this.lastSeen.pos[2] - body.pos[2]) < NET.reach) return this.pursue(p, body, { pos: this.runsTo(p.now)!, track: c.track, ...(c.box ? { box: c.box } : {}) }, work, false);
    // Something hopped nearby: it goes to look, unless it is on its way to a mouse it lost.
    if (this.knock && !this.knock.went && p.now >= this.knock.from && p.now >= this.calmUntil) {
      this.knock.went = true;
      if (!this.chase) this.lastSeen = { pos: this.knock.pos, at: p.now };
    }
    if (p.dim && p.dim.id !== this.dimmed) {
      this.dimmed = p.dim.id;
      this.haunted(p, p.dim.pos);
    }
    this.watchCheese(p, body.pos);
    const lost = this.lastSeen !== null;
    const next = this.switchOn(p, body, work) ?? this.search(p, body, work);
    if (p.echo?.ready && this.callsNow(p, body.pos, lost)) return { ...next, echo: true };
    const use = p.items && this.trapHere(p.items, body, work);
    return use ? { ...next, use } : next;
  }

  /** What a popper shows and who sits in a trap: it goes to the nearest, and remembers where the others were. */
  private watchItems(p: Percept, items: ItemsPercept, from: Vec3, reactionMs: number): void {
    const { now } = p;
    this.tips = this.tips.filter((t) => t.until > now);
    if (items.shown.length && now - this.shownAt > ECONOMY.revealMs) {
      this.shownAt = now;
      const [first, ...rest] = [...items.shown].sort((a, b) => apart(a, from) - apart(b, from));
      this.knock = { pos: first!, from: now + reactionMs, went: false };
      this.tips = rest.map((pos) => ({ pos, from: now + reactionMs, until: now + BOT_ITEMS.tipMs }));
    }
    const held = [...items.held].sort((a, b) => apart(a, from) - apart(b, from))[0];
    if (held && !(this.heldAt && flat(this.heldAt, held) < BOT_TUNING.heardWithin)) this.knock = { pos: held, from: now + reactionMs, went: false };
    this.heldAt = held ?? null;
  }

  /** What its echo shows: it waits until the wave is over, then goes to the nearest. */
  private watchEcho(p: Percept, echo: EchoPercept, from: Vec3): void {
    const { now } = p;
    if (this.blur && this.blur.until <= now) this.blur = null;
    for (const f of echo.found) {
      if (f.at <= this.echoedUpTo) continue;
      this.echoedUpTo = f.at;
      this.echoed ??= { settleAt: now + ECHO.waveMs, found: [] };
      this.echoed.found.push(...f.mice.map((pos) => ({ pos, spot: false })), ...f.spots.map((pos) => ({ pos, spot: true })));
    }
    if (!this.echoed || now < this.echoed.settleAt) return;
    const [first] = this.echoed.found.sort((a, b) => apart(a.pos, from) - apart(b.pos, from));
    this.echoed = null;
    this.knock = { pos: first!.pos, from: now, went: false, echo: true };
    this.blur = first!.spot ? { pos: first!.pos, until: now + BOT_ITEMS.tipMs, thought: [] } : null;
  }

  /** Whether to call the echo now, while it searches: after a wait of its own, or where it is worth it. */
  private callsNow(p: Percept, from: Vec3, lost: boolean): boolean {
    const { waitMs, spots, lost: atOnce } = BOT_ECHO[p.difficulty];
    this.callAt ??= p.now + waitMs[0] + this.random() * (waitMs[1] - waitMs[0]);
    const near = () => this.map.hidingSpots.filter((s) => !this.checked.includes(s.id) && Math.hypot(...s.pos.map((v, i) => v - from[i]!)) <= ECHO.radius).length;
    if (!(lost && atOnce) && (p.now < this.callAt || near() < spots * this.map.hidingSpots.length)) return false;
    this.callAt = null;
    return true;
  }

  /** On its way over a place where mice pass, a little before it: a trap goes right there. */
  private trapHere(items: ItemsPercept, body: Body, work: Work): Intent["use"] | null {
    const id = items.have.mousetrap && body.onGround ? this.path?.nextId() : null;
    if (!id || !busyPlaces(this.map, work)?.has(id)) return null;
    const { pos } = this.map.waypoints.find((w) => w.id === id)!;
    if (Math.abs(flat(pos, body.pos) - ECONOMY.trapForward) > BOT_ITEMS.trapAim || items.traps.some((t) => apart(t.pos, pos) < BOT_ITEMS.trapApart)) return null;
    const yaw = yawTo(body.pos[0], body.pos[2], pos[0], pos[2]);
    return typeof trapPlace(this.map, body.pos, yaw) === "string" ? null : { item: "mousetrap", yaw, pitch: 0 };
  }

  /** Shoots its net gun at the mouse it chases, once it has watched it for a moment: one that runs is hit where it will be. */
  private netShot(p: Percept, body: Body, mouse: { pos: Vec3; track: number }): Intent["use"] | null {
    const { now, items } = p;
    const { afterMs, errorDeg, lead } = BOT_GUN[p.difficulty];
    if (!items?.have.netgun) return null;
    if (this.aim?.track !== mouse.track) this.aim = { track: mouse.track, since: now, seen: [] };
    const { seen, since } = this.aim;
    seen.push({ pos: mouse.pos, at: now });
    while (seen[1] && now - seen[1].at >= 200) seen.shift();
    const d = flat(mouse.pos, body.pos);
    if (!items.gunReady || now - since < afterMs || d < BOT_GUN.near || d > BOT_GUN.far || items.held.some((h) => flat(h, mouse.pos) < 0.5)) return null;
    const eye: Vec3 = [body.pos[0], body.pos[1] + CAT_EYE, body.pos[2]];
    const was = seen[0]!;
    const ahead = now > was.at ? ((d / NET_GUN.speed) * 1000 * lead) / (now - was.at) : 0;
    const to: Vec3 = [mouse.pos[0] + (mouse.pos[0] - was.pos[0]) * ahead, mouse.pos[1] + BODY.mouse.height / 2, mouse.pos[2] + (mouse.pos[2] - was.pos[2]) * ahead];
    if (Math.abs(angleDiff(yawTo(eye[0], eye[2], to[0], to[2]), p.self.yaw)) > 0.5 || !lineOfSight(eye, to, this.map.boxes)) return null;
    const off = () => ((this.random() * 2 - 1) * errorDeg * Math.PI) / 180;
    return { item: "netgun", yaw: yawTo(eye[0], eye[2], to[0], to[2]) + off(), pitch: Math.atan2(to[1] - eye[1], flat(to, eye)) + off() / 2 };
  }

  /**
   * Where a popper is worth throwing from here: where most hiding spots are around it that it has not looked at lately. It
   * does not know who sits there, and in a dark room a popper shows nothing far from the lantern.
   */
  private popperFrom(p: Percept, body: Body, lost: boolean): Intent["use"] | null {
    if (!p.items?.have.popper) return null;
    const eye: Vec3 = [body.pos[0], body.pos[1] + CAT_EYE, body.pos[2]];
    const dark = p.lights?.fuse === "out" ? null : new Set(p.lights?.dark.map((d) => d.room));
    const open = this.map.hidingSpots.filter((s) => dark && !dark.has(s.room as never) && !this.checked.includes(s.id));
    let best: { yaw: number; pitch: number; n: number } | null = null;
    for (let i = 0; i < 8; i++)
      for (const pitch of [-0.5, -0.15]) {
        const yaw = p.self.yaw + (i * Math.PI) / 4;
        const at = popperPath(this.map, eye, yaw, pitch);
        const n = open.filter((s) => Math.hypot(...s.pos.map((v, k) => v - at[k]!)) <= ECONOMY.popperRadius).length;
        if (n > (best?.n ?? 0)) best = { yaw, pitch, n };
      }
    return best && best.n >= (lost ? BOT_ITEMS.popperLost : BOT_ITEMS.popperSpots) ? { item: "popper", yaw: best.yaw, pitch: best.pitch } : null;
  }

  /** Goes to the cord of a dark room and pulls it; null when there is none to go to, or something better to do. */
  private switchOn(p: Percept, body: Body, work: Work): Intent | null {
    const l = p.lights;
    if (!l) return null;
    const { now } = p;
    const yaw = p.self.yaw;
    if (l.fuse === "out") {
      // No cord helps now. Whoever pulled the lever is near the box, if that is not at the other end of the house.
      this.lamp = null;
      const box = this.map.fuseBox;
      if (!this.fuseHeard && box && apart(box.pos, body.pos) < BOT_TUNING.lampWay) this.knock = { pos: box.pos, from: now + levelOf(p).reactionMs, went: false };
      this.fuseHeard = true;
      return null;
    }
    if (l.cord) {
      const cord = this.map.cords.find((c) => c.id === l.cord)!;
      // Whoever pulled it may still be near, also where it looked a moment ago.
      const here = new Set(this.map.hidingSpots.filter((s) => s.room === cord.room).map((s) => s.id));
      this.checked = this.checked.filter((id) => !here.has(id));
      this.focus = { pos: cord.pos, until: now + BOT_TUNING.focusMs };
      this.lamp = this.path = this.goal = this.look = this.lastSeen = null;
      return { ...STILL, yaw, pull: l.cord };
    }
    if (this.lamp && (this.lamp.path.stuck || this.lamp.path.done || !l.dark.some((d) => d.room === this.lamp!.cord.room))) this.lamp = null;
    // First to where it lost a mouse, and a look around there.
    if (this.lastSeen || this.look || (this.path && !this.goal)) return null;
    const mine = l.dark.length ? roomAt(this.map, body.pos) : null;
    for (const d of l.dark) {
      const key = `${d.room}:${d.since}`;
      let known = this.darkKnown.get(key);
      if (!known) this.darkKnown.set(key, (known = { from: now + levelOf(p).reactionMs, inside: false }));
      // It thinks about it once when it hears the click, and again when it comes into the dark.
      const inside = d.room === mine;
      if (this.lamp || now < known.from || (known.inside && known.from !== Infinity) || (known.from === Infinity && !(inside && !known.inside))) continue;
      const cord = this.map.cords.find((c) => c.room === d.room);
      const start = cord && reachableWaypoint(this.map, body.pos, "cat", this.avoid);
      if (!cord || !start) continue;
      // One cat is enough for a cord.
      if (this.pack?.all.others(this.pack.id).some((o) => apart(o.to, standAt(cord, "cat")) < BOT_PACK.same)) {
        known.from = Infinity;
        known.inside ||= inside;
        continue;
      }
      if (!work.search()) return { ...STILL, yaw };
      known.from = Infinity;
      known.inside ||= inside;
      const routes = routesFrom(this.map, "cat", start.id, notFirst(this.map, start.id, this.avoid));
      const way = (routes.dist.get(cord.near) ?? Infinity) + apart(start.pos, body.pos);
      if (way > BOT_TUNING.lampWay || now + (way / (pace(p) * levelOf(p).chaseSpeed)) * 1000 > d.until - BOT_TUNING.lampLeft) continue;
      this.lamp = { cord, path: new PathFollower(this.map, "cat", routeTo(routes, cord.near)!, standAt(cord, "cat"), now) };
    }
    if (!this.lamp) return null;
    // What it was on its way to look at waits.
    this.path = this.goal = null;
    const input = this.lamp.path.next(body, now, pace(p) * levelOf(p).chaseSpeed);
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    return { ...input, yaw: moving ? turnToward(yaw, Math.atan2(input.vx, input.vz), 0.2) : yaw, swing: false };
  }

  /** Remembers where the mouse is and how it runs. */
  private sees(pos: Vec3, at: number): void {
    const was = this.lastSeen;
    const dt = was ? at - was.at : Infinity;
    // How it ran over the last moments, not just since the last look.
    const now = was && dt > 0 && dt < 300 ? ([(pos[0] - was.pos[0]) / dt, (pos[2] - was.pos[2]) / dt] as const) : null;
    this.runs = now ? [(this.runs[0] + now[0]) / 2, (this.runs[1] + now[1]) / 2] : dt === 0 ? this.runs : [0, 0];
    this.lastSeen = { pos, at };
  }

  /** Where the mouse it saw a moment ago must be now if it ran on: there the cat turns to have it in view again. */
  private runsTo(now: number): Vec3 | null {
    if (!this.lastSeen) return null;
    const { pos, at } = this.lastSeen;
    const t = Math.min(now - at, BOT_TUNING.runsOnMs);
    return [pos[0] + this.runs[0] * t, pos[1], pos[2] + this.runs[1] * t];
  }

  /** Where its swing goes from here. */
  private aimed(from: Vec3): { yaw: number; pitch: number } {
    const { body, off } = this.swung!;
    const { yaw, pitch } = aimAt(from, body, this.map.boxes);
    return { yaw: yaw + off[0], pitch: pitch + off[1] };
  }

  private pursue(p: Percept, body: Body, target: Target, work: Work, inView = true): Intent {
    const { pos: mouse, track, box } = target;
    const lvl = levelOf(p);
    const { now } = p;
    this.look = null;
    this.goal = null;
    if (!this.chase || this.chase.track !== track) {
      // A mouse that was out of view for a moment is the same chase: its patience runs on.
      const was = this.chase && now - this.chase.seenAt < 1500 ? this.chase : null;
      // Its way there too, while the mouse is where it was.
      const goes = was && this.path && flat(was.plannedFor, mouse) < BOT_TUNING.replanAfter ? was : null;
      if (!goes) this.path = null;
      this.chase = { track, since: was?.since ?? now, seenAt: now, inReachSince: null, barredSince: null, plannedAt: goes?.plannedAt ?? 0, plannedFor: goes?.plannedFor ?? mouse, box: box ?? null };
    }
    const c = this.chase;
    if (inView) {
      c.seenAt = now;
      this.sees(mouse, now);
    }
    const d = Math.hypot(mouse[0] - body.pos[0], mouse[2] - body.pos[2]);
    const want = yawTo(body.pos[0], body.pos[2], mouse[0], mouse[2]);
    const yaw = turnToward(p.self.yaw, want, 0.35);
    const near: Catchable = box ?? mouse;
    const catchable = d < NET.reach && swingCatches(body.pos, aimAt(body.pos, near, this.map.boxes), near, this.map.boxes);
    const standOff = box ? BOT_TUNING.objectStandOff : BOT_TUNING.standOff;
    if (inView && catchable && !target.safe && d <= Math.max(lvl.swingRange, standOff + 0.05)) c.inReachSince ??= now;
    else c.inReachSince = null;
    c.barredSince = !catchable && d < NET.reach ? (c.barredSince ?? now) : null;
    if (c.inReachSince !== null && now - c.inReachSince >= lvl.swingDelayMs && Math.abs(angleDiff(want, yaw)) < 0.45) {
      const off = () => ((this.random() * 2 - 1) * lvl.aimErrorDeg * Math.PI) / 180;
      this.swung = { at: now, track, body: near, off: [off(), off() / 2] };
      // One swing settles it for an object: if it is still there, it was only an object. One that
      // moves on is not.
      if (box) this.leaveObject(track, now, false);
      c.inReachSince = null;
      this.stall = null;
      return { ...STILL, ...this.aimed(body.pos), swing: true };
    }
    if (this.stalled(body.pos, now)) {
      if (box) this.leaveObject(track, now);
      this.goElsewhere(now);
      return { ...STILL, yaw: p.self.yaw };
    }
    if ((c.barredSince !== null && now - c.barredSince > BOT_TUNING.barredMs) || now - c.since > lvl.patienceMs) {
      if (box) this.leaveObject(track, now);
      else this.ignore.set(track, now + BOT_TUNING.ignoreMs);
      this.chase = null;
      this.lastSeen = null;
      this.path = null;
      return { ...STILL, yaw: p.self.yaw };
    }
    const speed = pace(p) * lvl.chaseSpeed;
    // Straight at the mouse when nothing is in the way, up to where the net reaches it with the mouse
    // still in view: closer, it would run over it and lose it.
    // One that sits still under something is out of view again a step nearer.
    if (catchable && (d <= standOff || (c.inReachSince !== null && Math.hypot(...this.runs) < STILL_BELOW))) return { ...STILL, yaw };
    const stop = Math.max(0, d - standOff);
    const to: Vec3 = [body.pos[0] + Math.sin(want) * stop, body.pos[1], body.pos[2] + Math.cos(want) * stop];
    // A way around something is walked to its end, or until the mouse has moved on: turning back to
    // the mouse as soon as the line looks clear leads into the same corner again.
    const detour = this.path && !this.path.done && !this.path.stuck && flat(c.plannedFor, mouse) < BOT_TUNING.replanAfter;
    if (d <= standOff || (!detour && clearWalk(this.map, "cat", body.pos, to))) {
      this.path = null;
      const input = steer(body, mouse, speed);
      return { ...input, yaw, swing: false };
    }
    if (!detour && (!this.path || this.path.done || this.path.stuck || now - c.plannedAt > 700) && work.search()) {
      this.path = planTo(this.map, "cat", body.pos, catViewPoint(this.map, mouse), null, now, null, this.avoid);
      c.plannedAt = now;
      c.plannedFor = mouse;
    }
    const input = this.path && !this.path.done ? this.path.next(body, now, speed) : { vx: 0, vz: 0, jump: false };
    return { ...input, yaw, swing: false };
  }

  /**
   * The clues a person would have: a cheese spot that is empty and was not, the counter going up,
   * and crumbs on the floor. Each sends it to look around there, as after losing a mouse.
   */
  private watchCheese(p: Percept, from: Vec3): void {
    const c = p.cheese;
    if (!c) return;
    const go = (pos: Vec3) => {
      this.chase = null;
      this.lastSeen = { pos, at: p.now };
    };
    for (const s of c.spots) {
      if (s.full) this.full.add(s.id);
      else if (this.full.delete(s.id)) go(this.map.cheeseSpots.find((x) => x.id === s.id)!.pos);
    }
    if (c.delivered > this.delivered) {
      // Somebody was at a hole just now; it does not know which one.
      const holes = this.map.mouseHoles;
      const hole = holes[Math.floor(this.random() * holes.length)];
      if (hole) go(hole.pos);
    }
    this.delivered = c.delivered;
    if (!c.crumbs.length) {
      if (this.trail && p.now - this.trail.at > BOT_TUNING.focusMs) this.trail = null;
      return;
    }
    this.trail ??= { since: p.now, at: p.now, end: null };
    if (p.now - this.trail.since < levelOf(p).reactionMs || p.now - this.trail.at < BOT_TUNING.crumbMs) return;
    this.trail.at = p.now;
    // Cheese goes to a hole: it follows the crumbs to the end that is nearer to one.
    const toHole = (x: Vec3) => Math.min(...this.map.mouseHoles.map((h) => flat(x, h.pos)));
    const end = c.crumbs.reduce((a, b) => (toHole(b) < toHole(a) ? b : a));
    if (this.trail.end && toHole(end) > toHole(this.trail.end) - 0.3) return;
    this.trail.end = end;
    if (flat(end, from) > 1) go(end);
  }

  /** Whether it has been trying to get on for a while and is still about where it was, standing or going to and fro. */
  private getsNowhere(pos: Vec3, now: number): boolean {
    const t = this.tries;
    t.push({ pos: [...pos] as Vec3, at: now });
    while (now - t[0]!.at > BOT_TUNING.headwayMs) t.shift();
    if (now - t[0]!.at < BOT_TUNING.headwayMs - 100) return false;
    const size = [0, 1, 2].map((i) => Math.max(...t.map((x) => x.pos[i]!)) - Math.min(...t.map((x) => x.pos[i]!)));
    return Math.hypot(size[0]!, size[1]!, size[2]!) < BOT_TUNING.headwayWithin;
  }

  /** Lets go of everything it was after and searches on, for a while whatever it sees. */
  private goElsewhere(now: number): void {
    this.calmUntil = now + BOT_TUNING.calmMs;
    this.stall = this.chase = this.lastSeen = this.focus = this.path = this.goal = this.knock = null;
    this.tries = [];
  }

  /** Whether the cat has been chasing on one spot for too long; only the time it chases counts. */
  private stalled(pos: Vec3, now: number): boolean {
    if (!this.stall || flat(this.stall.pos, pos) > BOT_TUNING.stallRadius) this.stall = { pos: [...pos] as Vec3, ms: 0, at: now };
    this.stall.ms += Math.min(100, now - this.stall.at);
    this.stall.at = now;
    return this.stall.ms > BOT_TUNING.stallMs;
  }

  /** Something was moved by nobody: a ghost has been there. It may go to look around, unless it is after a mouse. */
  private haunted(p: Percept, pos: Vec3): void {
    if (!this.chase && !this.lastSeen && p.now >= this.calmUntil && this.random() < BOT_TUNING.prankNotice) this.lastSeen = { pos, at: p.now };
  }

  /** Follows the objects in view and returns the nearest one worth a swing. */
  private watchObjects(p: Percept, from: Vec3): Target | undefined {
    const lvl = levelOf(p);
    const dt = Math.min(200, Math.max(0, p.now - this.objectsAt)) / 1000;
    this.objectsAt = p.now;
    const mouse = nearest(p.seen.filter((o) => o.kind === "mouse"), from);
    if (mouse) this.watched = { pos: mouse.pos, at: p.now };
    const gone = !mouse && this.watched && p.now - this.watched.at < VANISHED_MS + lvl.reactionMs ? this.watched.pos : null;
    const heard = this.knock && !this.knock.echo && p.now >= this.knock.from && p.now < this.knock.from + BOT_TUNING.focusMs ? this.knock.pos : null;
    const inView = new Set(p.objects.map((o) => o.track));
    for (const track of [...this.objects.keys()]) if (!inView.has(track)) this.objects.delete(track);
    const worth: Target[] = [];
    for (const o of p.objects) {
      let w = this.objects.get(o.track);
      if (!w) {
        this.objects.set(o.track, (w = { pos: o.pos, wobble: null, suspect: false, clearUntil: 0, yaw: o.yaw, last: o, barred: false }));
        w.suspect = !!gone && Math.hypot(o.pos[0] - gone[0], o.pos[1] - gone[1], o.pos[2] - gone[2]) < 0.4;
      }
      const fell = o.lying && !w.last.lying;
      w.last = o;
      if (o.lying) {
        if (fell) this.haunted(p, o.pos);
        w.suspect = false;
        continue;
      }
      const moved = Math.hypot(o.pos[0] - w.pos[0], o.pos[1] - w.pos[1], o.pos[2] - w.pos[2]) > 0.05 || Math.abs(angleDiff(o.yaw, w.yaw)) > BOT_TUNING.turnedBy;
      if (p.now < w.clearUntil && (!moved || w.barred)) continue;
      if (moved) w.suspect = true;
      if (heard && flat(o.pos, heard) < BOT_TUNING.heardWithin) w.suspect = true;
      // Something in there is a mouse. It thinks about each object once, also when it comes into view again.
      const { blur } = this;
      if (blur && flat(o.pos, blur.pos) < ECHO.blur && Math.abs(o.pos[1] - blur.pos[1]) < ECHO.blur && !blur.thought.some((t) => apart(t, o.pos) < 0.1)) {
        blur.thought.push(o.pos);
        if (this.random() < BOT_ECHO[p.difficulty].suspect) w.suspect = true;
      }
      // Each wobble in view is one chance to notice, better from near.
      if (o.wobble !== null && o.wobble !== w.wobble) {
        w.wobble = o.wobble;
        const d = Math.hypot(o.pos[0] - from[0], o.pos[2] - from[2]);
        if (this.random() < lvl.wobbleNotice * Math.max(0.2, 1 - d / lvl.viewRange)) w.suspect = true;
      }
      if (o.tail && this.random() < 1 - (1 - lvl.tailNotice) ** dt) w.suspect = true;
      if (w.suspect) worth.push({ pos: o.pos, box: o.box, track: -o.track });
    }
    return nearest(worth, from);
  }

  private leaveObject(track: number, now: number, barred = true): void {
    const w = this.objects.get(-track);
    if (w) Object.assign(w, { suspect: false, clearUntil: now + BOT_TUNING.clearedMs, pos: w.last.pos, yaw: w.last.yaw, barred });
    // What it saw vanish there is settled too.
    this.chase = this.lastSeen = this.watched = this.knock = null;
  }

  private search(p: Percept, body: Body, work: Work): Intent {
    const lvl = levelOf(p);
    const { now } = p;
    const yaw = p.self.yaw;
    if (this.chase && now - this.chase.seenAt > 1500) this.chase = null;
    // Lost sight: run to where it was last seen, look around there and go on searching nearby.
    if (this.lastSeen && this.isTaken(this.lastSeen.pos, body.pos)) {
      this.lastSeen = this.focus = null;
      // Nor on the way it had taken there.
      if (!this.goal) this.path = null;
    }
    if (this.lastSeen) {
      if (!work.search()) return { ...STILL, yaw };
      const seen = this.lastSeen.pos;
      this.lastSeen = null;
      this.goal = null;
      this.look = null;
      this.focus = { pos: seen, until: now + BOT_TUNING.focusMs };
      this.path = planTo(this.map, "cat", body.pos, catViewPoint(this.map, seen), null, now, null, this.avoid);
    }
    if (this.look) {
      if (now < this.look.until) {
        this.lookAround(body.pos, yaw, now - this.look.tick, this.look.seen, p.lights?.dark);
        this.look.tick = now;
        // Only a short stop, facing the spot: it looks around as it walks on.
        const at = yawTo(body.pos[0], body.pos[2], this.look.at[0], this.look.at[2]);
        return { ...STILL, yaw: turnToward(yaw, at, 0.16) };
      }
      // Spots beside it that were in view as long as it takes to notice something are looked at too.
      for (const [id, ms] of this.look.seen) if (ms >= lvl.reactionMs && !this.checked.includes(id)) this.remember(id, lvl.memory, now);
      this.glanceUntil = now + BOT_TUNING.glanceMs;
      this.lookedFrom = [...body.pos] as Vec3;
      this.look = null;
    }
    if (this.path?.done) {
      const at = this.goal?.pos ?? this.focus?.pos ?? null;
      const lost = !this.goal;
      if (this.goal) this.remember(this.goal.id, lvl.memory, now);
      this.path = null;
      this.goal = null;
      if (at) {
        this.look = { from: now, until: now + lvl.lookMs * (0.9 + this.random() * 0.2), at, tick: now, seen: new Map() };
        const use = this.popperFrom(p, body, lost);
        return { ...STILL, yaw, ...(use ? { use } : {}) };
      }
    }
    if (!this.path || this.path.stuck) {
      if (this.goal) this.remember(this.goal.id, lvl.memory, now);
      if (!work.search()) return { ...STILL, yaw };
      this.goal = this.pickSpot(body.pos, now);
      this.path = this.goal && planTo(this.map, "cat", body.pos, spotView(this.map, this.goal), null, now, null, this.avoid);
      if (!this.path) {
        // No way there: skip it and try another one next tick.
        if (this.goal) this.remember(this.goal.id, this.map.hidingSpots.length, now);
        this.goal = null;
        return { ...STILL, yaw };
      }
    }
    const running = !this.goal && this.focus !== null && now < this.focus.until;
    const input = this.path.next(body, now, pace(p) * (running ? lvl.chaseSpeed : lvl.searchSpeed));
    const moving = Math.hypot(input.vx, input.vz) > 0.1;
    // Its head goes from side to side as it walks.
    const glance = running ? 0 : now < this.glanceUntil ? Math.sin(((this.glanceUntil - now) / BOT_TUNING.glanceMs) * Math.PI * 2) * 1.2 : Math.sin(now / 520 + this.sway) * 0.5;
    return { ...input, yaw: moving ? turnToward(yaw, Math.atan2(input.vx, input.vz) + glance, 0.2) : yaw, swing: false };
  }

  /** Counts the time each spot near it is inside its frame, which looks level, with a clear line to it. */
  private lookAround(from: Vec3, yaw: number, ms: number, seen: Map<string, number>, dark: { room: string }[] = []): void {
    const eye: Vec3 = [from[0], from[1] + CAT_EYE, from[2]];
    for (const s of this.map.hidingSpots) {
      if (flat(s.pos, from) > BOT_TUNING.sameLook || (dark.some((d) => d.room === s.room) && flat(s.pos, from) > LIGHTS.lantern)) continue;
      const at: Vec3 = [s.pos[0], s.pos[1] + BODY.mouse.height / 2, s.pos[2]];
      const off = angleDiff(yawTo(from[0], from[2], at[0], at[2]), yaw);
      if (Math.abs(off) > BOT_VIEW_HALF || Math.abs(Math.atan2(at[1] - eye[1], flat(at, from) * Math.cos(off))) > BOT_VIEW_HALF_V) continue;
      if (lineOfSight(eye, at, this.map.boxes)) seen.set(s.id, (seen.get(s.id) ?? 0) + ms);
    }
  }

  private remember(id: string, memory: number, now: number): void {
    // The levels are tuned on the flat; on a map with more spots it keeps the same share of them.
    const kept = Math.max(memory, Math.round((memory / TUNED_SPOTS) * this.map.hidingSpots.length));
    this.later.delete(id);
    this.visited.add(id);
    this.pack?.all.looked(this.pack.id, id, now);
    this.checked = [...this.checked.filter((x) => x !== id), id].slice(-Math.max(1, kept));
  }

  private pickSpot(from: Vec3, now: number): HidingSpot | null {
    const open = this.map.hidingSpots.filter((s) => !this.checked.includes(s.id));
    // Not one it would look at from the place it has just stood at: that one keeps for later.
    const stood = this.lookedFrom && apart(this.lookedFrom, from) < BOT_TUNING.stallRadius;
    const away = open.filter((s) => {
      if (!stood) return true;
      const view = this.map.waypoints.find((w) => w.id === spotView(this.map, s));
      return !view || apart(view.pos, from) > BOT_TUNING.stallRadius;
    });
    const focused = this.focus !== null && now < this.focus.until;
    if (away.length) for (const s of open) if (!away.includes(s)) this.later.add(s.id);
    const owed = this.later.size && !focused ? away.filter((s) => this.later.has(s.id) || !this.visited.has(s.id)) : [];
    const pool = this.share(owed.length ? owed : away.length ? away : open.length ? open : this.map.hidingSpots, now);
    const around = focused ? this.focus!.pos : from;
    const room = this.roomOf(around);
    // Nearest first, the same room before the others, with some randomness so two rounds differ.
    const told = (s: HidingSpot) => this.tips.some((t) => now >= t.from && apart(t.pos, s.pos) < BOT_TUNING.heardWithin);
    const shown = this.tips.length ? this.map.hidingSpots.filter(told) : [];
    const scored = (shown.length ? shown : pool).map((s) => ({ s, d: (apart(s.pos, around) + (s.room === room ? 0 : 5)) * (0.6 + this.random() * 0.8) * (this.keeps < 1 && apart(s.pos, this.map.cage!.pos) < BOT_TUNING.cageGuarded ? this.keeps : 1) }));
    scored.sort((a, b) => a.d - b.d);
    const next = scored[0]?.s ?? null;
    if (shown.length) this.tips = this.tips.filter((t) => apart(t.pos, next!.pos) >= BOT_TUNING.heardWithin);
    return next;
  }

  /** Whether another cat is on its way to this place and nearer to it. */
  private isTaken(pos: Vec3, from: Vec3): boolean {
    return !!this.pack?.all.others(this.pack.id).some((o) => apart(o.to, pos) < BOT_PACK.same && apart(o.at, pos) < apart(from, pos));
  }

  /**
   * Of these spots the ones away from where the other cats are and go to, and that none has looked at lately; as far as there are such.
   * In a small house with many cats there may be none: then one of its own that no other has just looked at, never the one it comes from.
   */
  private share(spots: HidingSpot[], now: number): HidingSpot[] {
    const { pack } = this;
    if (!pack) return spots;
    const busy = [...pack.all.others(pack.id).flatMap((o) => [o.at, o.to]), ...this.cats];
    const alone = (s: HidingSpot) => busy.every((b) => apart(b, s.pos) >= BOT_PACK.apart);
    const fresh = this.map.hidingSpots.filter((s) => !this.checked.includes(s.id) && !pack.all.lately(pack.id, s.id, now));
    // Its own order comes first, then any spot in a part of the house where nobody is.
    for (const some of [spots.filter((s) => fresh.includes(s) && alone(s)), fresh.filter(alone), spots.filter(alone), spots.filter((s) => fresh.includes(s))]) if (some.length) return some;
    return spots;
  }

  private roomOf(p: Vec3): string | null {
    return this.map.rooms.find((r) => p[0] >= r.min[0] && p[0] <= r.max[0] && p[2] >= r.min[2] && p[2] <= r.max[2] && p[1] >= r.min[1] - 0.2 && p[1] < r.max[1])?.id ?? null;
  }
}

// ---- The mouse ----------------------------------------------------------------------------------

/** Shared among one room's mouse bots so that no two run to the same spot. */
export interface SpotClaims {
  claim(bot: string, spot: string): void;
  takenBy(spot: string): string | null;
  /** One mouse bot at a time goes for cheese, `rest` ms after the last one: true when it may, and `home` when it is done. */
  run(bot: string, now: number, rest: number): boolean;
  home(bot: string, now: number): void;
  /** The same for the way to the cage. */
  rescue: { run(bot: string, now: number, rest: number): boolean; home(bot: string, now: number): void };
  /** It is in the cage: its spot is free. */
  leave(bot: string): void;
  /** Whether a mouse bot may go for a light cord now, or (`pulls`) pull one: not soon after another one did. */
  light(now: number, pulls?: boolean): boolean;
}

/** A piece it could not get by then is left, ms after setting out. */
const ERRAND_MS = 25_000;
const doors = new WeakMap<MapDef, { pos: Vec3; near: string; last: number }[]>();

/** The places beside the cage, each with the waypoint a mouse walks to it from, and how far that is. */
function doorsOf(map: MapDef): readonly { pos: Vec3; near: string; last: number }[] {
  let list = doors.get(map);
  if (!list)
    doors.set(
      map,
      (list = cageExits(map).flatMap(({ pos }) => {
        const w = reachableWaypoint(map, pos, "mouse");
        return w && clearWalk(map, "mouse", w.pos, pos) ? [{ pos, near: w.id, last: flat(w.pos, pos) }] : [];
      })),
    );
  return list;
}

/** A cord it did not get to by then is left, ms. */
const LAMP_MS = 10_000;
/** How long a mouse on its way for cheese steers clear of where it last saw the cat, ms. */
const CAT_MEMORY_MS = 15_000;

/** A fleeing mouse looks again whether its way is still good this often. */
const RETHINK_MS = 700;

/** A mouse tells how fast the cat comes nearer from this much watching. */
const CLOSING_MS = 400;

/**
 * A mouse bot. During hiding it goes to the spot the driver gave it (each mouse a different one),
 * after a moment of its own. While seeking it stays still, even with the cat walking by, until the
 * cat runs at it from closer than its flee distance, or stands over it. Then it runs to a free spot
 * that is far from the cat, by a way that keeps clear of the cat. At its spot it may turn into an
 * object nearby while no cat is close; then it lets the cat come much closer before it runs.
 * When it has not seen the cat for its calm time it fetches a piece of cheese, one bot at a time,
 * carries it to a mouse hole without a jump, and hides again. With the cat near it lets go and runs.
 * When friends sit in the cage and it has not seen the cat for a while, it goes to let them out, one bot at a time.
 * In an evening round it sometimes puts the light out: before a cheese run, when the cat comes into its
 * room, or when it runs past a cord (spec lights-out). The fuse box is one more cord to it, once.
 */
export class MouseBrain implements Brain {
  private path: PathFollower | null = null;
  private fleeing = false;
  private fledAt = -Infinity;
  /** The spot the mouse is at: it leaves by that spot's approach waypoint. */
  private at: HidingSpot | null = null;
  /** Start waypoints whose first leg got stuck, skipped on the next tries. */
  private avoid = new Set<string>();
  /** The distance of each cat it sees a moment ago, to tell an approach from a cat walking by. */
  private catWas = new Map<number, { d: number; at: number }[]>();
  private readonly delayMs: number;
  /** When to put the disguise on at this spot; null until decided, Infinity for not here. */
  private maskAt: number | null = null;
  private startedAt: number | null = null;
  /** The cheese it went for, by id, and since when; its way there or to the hole. */
  private errand: { piece: string; pos: Vec3; since: number } | null = null;
  private way: PathFollower | null = null;
  private wayFails = 0;
  /** When it last saw the cat (or the search began), and how much longer than others it waits. */
  private calmFrom: number | null = null;
  private patience: number;
  /** The place beside the cage it goes to, to let a friend out, and how often it did not get there. */
  private rescue: { pos: Vec3; way: PathFollower; since: number } | null = null;
  private rescueFails = 0;
  /** The cord it goes to, and whether it has thought of one for this cheese run. */
  private lamp: { cord: LightSwitch; way: PathFollower; since: number } | null = null;
  private litOnce = false;
  /** It has the cheese run for itself while it goes for a cord first. */
  private reserved = false;
  /** The last cord it passed, and the room it last saw the cat in. */
  private passed: string | null = null;
  private catRoom: string | null = null;
  /** The traps it has seen, also after it lost sight of them. */
  private traps = new Map<string, Vec3>();
  /** The last wave of the echo it has made up its mind about. */
  private waveAt = -Infinity;
  /** The nets it has made up its mind about, and its way out of one. */
  private nets = new Set<string>();
  private dodge: { vx: number; vz: number; until: number } | null = null;
  /** Where it last saw or heard the cat. */
  private catAt: { pos: Vec3; at: number } | null = null;
  /** The same for each cat, where there are several, by its track. */
  private catsAt = new Map<string, { pos: Vec3; at: number }>();

  constructor(
    private readonly map: MapDef,
    private spot: HidingSpot,
    private readonly id: string,
    private readonly claims: SpotClaims,
    private readonly random: () => number,
  ) {
    claims.claim(id, spot.id);
    this.delayMs = random() * 2500;
    this.patience = random() * BOT_TUNING.cheeseJitterMs;
  }

  think(p: Percept, body: Body, work: Work = UNLIMITED): Intent {
    const cord = p.lights?.cord ?? null;
    const pull = cord && this.pullsNow(p, cord) ? cord : null;
    const next = this.act(p, body, work);
    return pull ? { ...next, pull } : next;
  }

  private act(p: Percept, body: Body, work: Work): Intent {
    const yaw = p.self.yaw;
    if (p.phase !== "hiding" && p.phase !== "seeking") return { ...STILL, yaw };
    this.startedAt ??= p.now;
    if (p.phase === "hiding" && p.now - this.startedAt < this.delayMs) return { ...STILL, yaw };
    const cats = p.phase === "seeking" ? p.seen.filter((o) => o.kind === "cat").sort((a, b) => flat(a.pos, body.pos) - flat(b.pos, body.pos)) : [];
    const cat = cats[0];
    if (p.phase === "seeking" && (cat || this.calmFrom === null)) this.calmFrom = p.now;
    if (cat) this.catAt = { pos: cat.pos, at: p.now };
    if (p.infection) this.watchCats(cats, p.now);
    for (const track of this.catWas.keys()) if (!cats.some((c) => c.track === track)) this.catWas.delete(track);
    if (p.items) this.watchTraps(p.items, body.pos);
    const aside = p.items?.nets && this.stepAside(p, p.items.nets, body);
    if (aside) return aside;
    const from = cats.find((c) => !this.nearlyHome(p, body, c.pos) && !this.nearlyOpen(p, body, c.pos) && (this.threatened(p, body, c) || this.caughtOut(p, body, c.pos, c.yaw)));
    if (from && p.now - this.fledAt > RETHINK_MS) this.flee(p, body, from.pos, work);
    else if (p.echo?.wave) this.hearEcho(p, p.echo.wave, body, work);
    // It needs its paws to run.
    if (p.cheese?.carrying && this.fleeing) return { ...STILL, yaw, drop: true };
    // Out of the disguise first: an object is too slow to run.
    if (p.mask.on && this.fleeing) return { ...STILL, yaw, mask: false };
    const lamp = p.lights && this.toLamp(p, p.lights, body, work, cat?.pos ?? null);
    if (lamp) return lamp;
    if (p.cage && !this.fleeing) {
      const going = this.toRescue(p, p.cage, body, work);
      if (going) return going;
    }
    if (p.cheese && p.phase === "seeking" && !this.fleeing) {
      const going = this.fetch(p, p.cheese, body, work);
      if (going) return going;
    }
    if (p.phase === "hiding" && p.taken?.includes(this.spot.id) && this.at !== this.spot) this.goElsewhere(p, body);
    if (!this.path && !arrived(body, this.spot.pos)) {
      if (!work.search()) return { ...STILL, yaw };
      this.path = planTo(this.map, "mouse", body.pos, this.spot.near, this.spot.pos, p.now, this.at?.near ?? null, this.avoid, this.around(this.fleeing ? BOT_ITEMS.trapDetour.running : BOT_ITEMS.trapDetour.calm));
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
      const catDistance = cat ? Math.hypot(cat.pos[0] - body.pos[0], cat.pos[2] - body.pos[2]) : Infinity;
      return { ...STILL, yaw, ...(this.wantsMask(p, catDistance) ? { mask: true, turn: this.naturalTurn() } : {}) };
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
   * The echo tells where the cat is. If the wave went over the mouse, the cat knows its place: it may run for another one,
   * after the time it takes to think. In disguise it mostly trusts it, because the cat has only seen a blurred spot.
   */
  private hearEcho(p: Percept, w: NonNullable<EchoPercept["wave"]>, body: Body, work: Work): void {
    if (w.at === this.waveAt || p.now < w.at + ECHO.waveMs + levelOf(p).reactionMs) return;
    this.waveAt = w.at;
    this.catAt = { pos: w.pos, at: w.at };
    const { run, runMasked } = BOT_ECHO[p.difficulty];
    if (!w.reached || this.fleeing || this.nearlyHome(p, body, w.pos) || this.random() >= (p.mask.on ? runMasked : run)) return;
    this.flee(p, body, w.pos, work);
  }

  /** On its way with or for cheese it does not wait for the cat to come at it: looking its way is enough. */
  private caughtOut(p: Percept, body: Body, cat: Vec3, catYaw: number): boolean {
    if (!this.errand && !this.lamp && !this.rescue && !p.cheese?.carrying) return false;
    const d = flat(cat, body.pos);
    if (d > levelOf(p).fleeDistance + BOT_TUNING.errandCare) return false;
    return d <= BOT_TUNING.tooClose || Math.abs(angleDiff(catYaw, yawTo(cat[0], cat[2], body.pos[0], body.pos[2]))) <= 1;
  }

  /** Nearly there with a piece: whatever the cat does, it makes a run for the hole. */
  private nearlyHome(p: Percept, body: Body, cat: Vec3): boolean {
    return !!p.cheese?.carrying && this.map.mouseHoles.some((h) => apart(h.pos, body.pos) < flat(cat, body.pos) * 0.5);
  }

  /** The door is about to open: it holds on if that is quicker than the cat. */
  private nearlyOpen(p: Percept, body: Body, cat: Vec3, seenAt = p.now): boolean {
    const since = p.cage?.opening;
    if (since == null) return false;
    const cats = Math.max(0, flat(cat, body.pos) - NET.reach) / MOVE.catSpeed + NET.windUpMs / 1000;
    // Out of sight it may have come nearer since.
    return (since + CAGE.openMs - seenAt) / 1000 < cats;
  }

  /** The way to the cage and the opening of it: what to do now, or null to leave it at that. */
  private toRescue(p: Percept, c: CagePercept, body: Body, work: Work): Intent | null {
    const yaw = p.self.yaw;
    const site = this.map.cage;
    const calmMs = levelOf(p).rescueCalmMs;
    const { wayMost } = BOT_CAGE[p.difficulty];
    if (!site) return null;
    if (this.rescue) {
      const r = this.rescue;
      if (!c.inside || r.way.stuck || p.now - r.since > ERRAND_MS || (this.guarded(p.now, site.pos) && !this.nearlyOpen(p, body, this.catAt!.pos, this.catAt!.at))) {
        if (r.way.stuck) this.rescueFails++;
        this.stopRescue(p.now);
        return null;
      }
      if (c.can && (c.opening !== null || flat(body.pos, r.pos) < 0.15)) return { ...STILL, yaw: turnToward(yaw, yawTo(body.pos[0], body.pos[2], site.pos[0], site.pos[2]), 0.2), open: true };
      if (r.way.done) {
        // It stands there and cannot open it.
        this.rescueFails++;
        this.stopRescue(p.now);
        return null;
      }
      const input = r.way.next(body, p.now);
      return { ...input, yaw: Math.hypot(input.vx, input.vz) > 0.1 ? Math.atan2(input.vx, input.vz) : yaw, swing: false };
    }
    if (!c.inside || this.path || this.errand || this.lamp || p.cheese?.carrying || this.rescueFails > 2 || this.guarded(p.now, site.pos)) return null;
    // The more of them wait, the sooner it dares, and also when nobody else is left to do it.
    const need = (p.miceLeft === 1 ? 0.6 : 1) * (c.inside > 1 ? 0.8 : 1);
    if (this.calmFrom === null || p.now - this.calmFrom < (calmMs + this.patience * 0.5) * need) return null;
    if (!this.claims.rescue.run(this.id, p.now, calmMs * BOT_TUNING.rescueRest)) return null;
    const { ids, exit, far } = this.wayToCage(p, body, work) ?? {};
    if (!ids || !exit || far! > wayMost || (p.left !== undefined && p.left < (far! / MOVE.mouseSpeed) * 1000 + CAGE.openMs + CAGE.safeMs)) {
      this.claims.rescue.home(this.id, p.now);
      return null;
    }
    if (p.mask.on) return { ...STILL, yaw, mask: false };
    this.rescue = { pos: exit, way: new PathFollower(this.map, "mouse", ids, exit, p.now), since: p.now };
    this.at = null;
    this.maskAt = null;
    return { ...STILL, yaw };
  }

  /** Whether it knows the cat near the cage. */
  private guarded(now: number, cage: Vec3): boolean {
    return !!this.catAt && now - this.catAt.at < CAT_MEMORY_MS && apart(this.catAt.pos, cage) < BOT_TUNING.cageGuarded;
  }

  /** The shortest way it likes to one of the places beside the cage. */
  private wayToCage(p: Percept, body: Body, work: Work): { ids: string[]; exit: Vec3; far: number } | null {
    if (!work.search()) return null;
    const start = this.at?.near ?? reachableWaypoint(this.map, body.pos, "mouse")?.id;
    const routes = start ? routesFrom(this.map, "mouse", start, this.shy(p.now)) : null;
    const best = routes && doorsOf(this.map).map((d) => ({ ...d, far: (routes.dist.get(d.near) ?? Infinity) + d.last })).sort((a, b) => a.far - b.far)[0];
    const ids = best && best.far < Infinity ? routeTo(routes, best.near) : null;
    return ids && { ids, exit: best!.pos, far: best!.far };
  }

  private stopRescue(now: number): void {
    // It may have had the way for itself and not have set out yet.
    this.claims.rescue.home(this.id, now);
    if (!this.rescue) return;
    this.rescue = null;
    this.calmFrom = now;
  }

  /** At a cord that would work now: the one it went for, or one on its way, once, if it feels like it. */
  private pullsNow(p: Percept, cord: string): boolean {
    if (this.lamp?.cord.id === cord) {
      this.lamp = null;
      // Another one was quicker: one dark room will do.
      return this.claims.light(p.now, true);
    }
    if (this.passed === cord || !(this.fleeing || this.errand)) return false;
    this.passed = cord;
    return this.random() < BOT_TUNING.lampChance.passing && this.claims.light(p.now, true);
  }

  /** On the way to a cord, or setting out for one because the cat has come into its room; else null. */
  private toLamp(p: Percept, l: NonNullable<Percept["lights"]>, body: Body, work: Work, cat: Vec3 | null): Intent | null {
    if (this.lamp) {
      const { cord, way, since } = this.lamp;
      if (this.fleeing || way.stuck || way.done || p.now - since > LAMP_MS || !this.works(l, cord, p.now) || !this.claims.light(p.now)) this.lamp = null;
      else {
        const input = way.next(body, p.now);
        return { ...input, yaw: Math.hypot(input.vx, input.vz) > 0.1 ? Math.atan2(input.vx, input.vz) : p.self.yaw, swing: false };
      }
    }
    const was = this.catRoom;
    this.catRoom = cat && roomAt(this.map, cat);
    if (!cat || this.catRoom === was || !this.at || this.path || this.errand || p.mask.on || p.cheese?.carrying) return null;
    if (this.catRoom !== roomAt(this.map, body.pos) || flat(cat, body.pos) < levelOf(p).fleeDistance + BOT_TUNING.errandCare) return null;
    if (this.random() >= BOT_TUNING.lampChance.cat || !this.setOut(p, l, body, work, cat)) return null;
    return { ...STILL, yaw: p.self.yaw };
  }

  /** Whether a pull there would do something. */
  private works(l: LightsView, c: LightSwitch, now: number): boolean {
    if (l.fuse === "out") return false;
    if (c === this.map.fuseBox) return l.fuse === "ready";
    return !l.dark.some((d) => d.room === c.room) && !l.resting.some((r) => r.id === c.id && r.until > now);
  }

  /** Sets out for the nearest cord that works, or the fuse box, not beside the cat. */
  private setOut(p: Percept, l: NonNullable<Percept["lights"]>, body: Body, work: Work, cat: Vec3 | null): boolean {
    if (!this.claims.light(p.now) || !work.search()) return false;
    const start = this.at?.near ?? reachableWaypoint(this.map, body.pos, "mouse")?.id;
    const routes = start ? routesFrom(this.map, "mouse", start, this.shy(p.now)) : null;
    const works = (cs: readonly LightSwitch[]) => cs.filter((c) => this.works(l, c, p.now) && (!cat || flat(cat, c.pos) > levelOf(p).fleeDistance));
    const far = (c: LightSwitch) => routes?.dist.get(c.near) ?? Infinity;
    const box = this.map.fuseBox && works([this.map.fuseBox]).find((b) => far(b) <= BOT_TUNING.fuseDetour && this.random() < BOT_TUNING.fuseChance);
    const cord = box ?? works(this.map.cords).sort((a, b) => far(a) - far(b))[0];
    if (!routes || !cord || (!box && far(cord) > BOT_TUNING.lampDetour)) return false;
    this.lamp = { cord, way: new PathFollower(this.map, "mouse", routeTo(routes, cord.near)!, standAt(cord, "mouse"), p.now), since: p.now };
    this.at = null;
    this.maskAt = null;
    return true;
  }

  /** The cheese run: what to do now, or null to stay with hiding. */
  private fetch(p: Percept, c: CheesePercept, body: Body, work: Work): Intent | null {
    const yaw = p.self.yaw;
    const walk = (tag: BodyTag): Intent => {
      const input = this.way!.next(body, p.now, speedOf(tag));
      return { ...input, yaw: Math.hypot(input.vx, input.vz) > 0.1 ? Math.atan2(input.vx, input.vz) : yaw, swing: false };
    };
    if (c.carrying) {
      if (this.errand) this.errand = this.way = null;
      if (this.way?.stuck) (this.way = null), this.wayFails++;
      if (this.wayFails > 2) {
        this.stopErrand(p.now);
        return { ...STILL, yaw, drop: true };
      }
      if (!this.way || this.way.done) {
        if (!work.search()) return { ...STILL, yaw };
        const from = reachableWaypoint(this.map, body.pos, "carrier");
        const routes = from && routesFrom(this.map, "carrier", from.id, this.shy(p.now));
        const hole = routes && [...this.map.mouseHoles].sort((a, b) => (routes.dist.get(a.near) ?? Infinity) - (routes.dist.get(b.near) ?? Infinity))[0];
        const ids = hole ? routeTo(routes, hole.near) : null;
        if (!ids) {
          this.wayFails++;
          return { ...STILL, yaw };
        }
        this.way = new PathFollower(this.map, "carrier", ids, hole!.pos, p.now);
      }
      return walk("carrier");
    }
    if (!this.errand) {
      // The last one is hunted by all: it stays where it is.
      if (p.infection && p.miceLeft === 1 && !this.way) return null;
      // Delivered, or dropped: back to hiding.
      if (this.way) {
        this.stopErrand(p.now);
        return null;
      }
      const calm = this.calmFrom !== null && p.now - this.calmFrom >= (levelOf(p).cheeseCalmMs + this.patience) * (p.finale ? BOT_FINALE[p.difficulty].calm : 1);
      // Back to hiding after the cord: the others may go for cheese.
      if (this.reserved && (!calm || !c.pieces.length)) this.stopRun(p.now);
      if (!calm || this.path || !c.pieces.length || !this.claims.run(this.id, p.now, levelOf(p).cheeseCalmMs * BOT_TUNING.cheeseRest)) return null;
      // Out of the disguise first: an object cannot take anything.
      if (p.mask.on) return { ...STILL, yaw, mask: false };
      if (p.lights && !this.litOnce) {
        this.litOnce = true;
        if (this.random() < BOT_TUNING.lampChance.cheese && this.setOut(p, p.lights, body, work, null)) {
          this.reserved = true;
          return { ...STILL, yaw };
        }
      }
      if (!work.search()) return null;
      const start = this.at?.near ?? reachableWaypoint(this.map, body.pos, "mouse")?.id;
      const routes = start ? routesFrom(this.map, "mouse", start, this.shy(p.now)) : null;
      const near = (pos: Vec3) => this.map.cheeseSpots.find((s) => flat(s.pos, pos) < 0.01)?.near ?? reachableWaypoint(this.map, pos, "mouse")?.id ?? "";
      const best = c.pieces.map((x) => ({ x, near: near(x.pos) })).map((x) => ({ ...x, d: routes?.dist.get(x.near) ?? Infinity })).sort((a, b) => a.d - b.d)[0]!;
      const ids = routes && best.d < Infinity ? routeTo(routes, best.near) : null;
      if (!ids) {
        this.stopErrand(p.now);
        return null;
      }
      this.errand = { piece: best.x.id, pos: best.x.pos, since: p.now };
      this.way = new PathFollower(this.map, "mouse", ids, best.x.pos, p.now);
      this.at = null;
      this.maskAt = null;
    }
    const e = this.errand!;
    const still = c.pieces.find((x) => x.id === e.piece);
    if (!still || flat(still.pos, e.pos) > 0.1 || p.now - e.since > ERRAND_MS || this.way!.stuck) {
      // Somebody else has it, or there is no getting to it.
      this.stopErrand(p.now);
      return null;
    }
    if (body.onGround && flat(body.pos, e.pos) < 0.55 && reachable(this.map.boxes, body.pos, e.pos)) return { ...STILL, yaw: yawTo(body.pos[0], body.pos[2], e.pos[0], e.pos[2]), take: e.piece };
    return walk("mouse");
  }

  /** Ways past where it saw the cat lately are longer to it, and ways over a trap. */
  private shy(now: number): ((at: Vec3, from: Vec3) => number) | undefined {
    const cats = (this.catsAt.size ? [...this.catsAt.values()] : this.catAt ? [this.catAt] : []).filter((c) => now - c.at <= CAT_MEMORY_MS);
    const around = this.around(BOT_ITEMS.trapDetour.calm);
    if (!cats.length) return around;
    return (at, from) => (cats.some((c) => flat(at, c.pos) < 3) ? 8 : 0) + (around?.(at, from) ?? 0);
  }

  /** Remembers where it saw each cat. It tells them apart by the scarf, as everybody does. */
  private watchCats(cats: readonly Observation[], now: number): void {
    for (const c of cats) this.catsAt.set(c.who ?? `${c.track}`, { pos: c.pos, at: now });
    for (const [t, k] of this.catsAt) if (now - k.at > CAT_MEMORY_MS) this.catsAt.delete(t);
  }

  /** How much longer a leg is to it because of the traps it knows. */
  private around(detour: number): ((at: Vec3, from: Vec3) => number) | undefined {
    const traps = [...this.traps.values()];
    return traps.length ? (at, from) => (traps.some((t) => crossesTrap(from, at, t)) ? detour : 0) : undefined;
  }

  /** Remembers the traps it sees. One on the way it goes: it looks for another way, once. */
  private watchTraps(items: ItemsPercept, at: Vec3): void {
    for (const t of items.traps) {
      if (this.traps.has(t.id)) continue;
      this.traps.set(t.id, t.pos);
      if (this.path?.crosses(at, t.pos)) {
        this.path = null;
        this.fledAt = -Infinity;
      }
      // The errand stays its own: it plans the way again.
      if (this.way?.crosses(at, t.pos)) this.errand = this.way = null;
      if (this.lamp?.way.crosses(at, t.pos)) this.lamp = null;
      // The way to the cage, too: it is still its own.
      if (this.rescue?.way.crosses(at, t.pos)) this.rescue = null;
    }
  }

  private stopErrand(now: number): void {
    this.errand = this.way = null;
    this.wayFails = 0;
    this.calmFrom = now;
    this.stopRun(now);
  }

  private stopRun(now: number): void {
    this.litOnce = this.reserved = false;
    this.claims.home(this.id, now);
  }

  /** A net comes at it: it may step out of its way, once for each. An object is too slow for that. */
  private stepAside(p: Percept, nets: readonly FlyingNet[], body: Body): Intent | null {
    for (const n of nets) {
      if (this.nets.has(n.id)) continue;
      const [dx, dz] = [n.to[0] - n.from[0], n.to[2] - n.from[2]];
      const len = Math.hypot(dx, dz) || 1;
      const [ex, ez] = [body.pos[0] - n.from[0], body.pos[2] - n.from[2]];
      const along = (ex * dx + ez * dz) / len;
      const side = (ex * dz - ez * dx) / len;
      if (Math.abs(side) > NET_GUN.radius + 2 * BODY.mouse.radius || along < 0 || along > len + NET_GUN.radius) continue;
      this.nets.add(n.id);
      if (p.mask.on || this.random() >= BOT_GUN[p.difficulty].dodge) continue;
      // To the side it is nearer to, or the other one where that is not free.
      const sides = side < 0 ? [-1, 1] : [1, -1];
      const free = sides.find((s) => clearWalk(this.map, "mouse", body.pos, [body.pos[0] + (dz / len) * s * 0.8, body.pos[1], body.pos[2] - (dx / len) * s * 0.8]));
      if (free) this.dodge = { vx: (dz / len) * free * MOVE.mouseSpeed, vz: (-dx / len) * free * MOVE.mouseSpeed, until: p.now + 300 };
    }
    if (!this.dodge || p.now >= this.dodge.until) return (this.dodge = null);
    const { vx, vz } = this.dodge;
    return { ...STILL, vx, vz, yaw: Math.atan2(vx, vz) };
  }

  /** Somebody is already in its spot: it goes to the nearest one that is free. */
  private goElsewhere(p: Percept, body: Body): void {
    const free = this.map.hidingSpots.filter((s) => !p.taken?.includes(s.id) && !this.claims.takenBy(s.id));
    const s = free.sort((a, b) => apart(a.pos, body.pos) - apart(b.pos, body.pos))[0];
    if (!s) return;
    this.spot = s;
    this.claims.claim(this.id, s.id);
    this.path = null;
    this.avoid.clear();
  }

  /** Things in a home stand along the furniture, one way or another, and hardly ever quite straight. */
  private naturalTurn(): number {
    return (Math.floor(this.random() * 4) * Math.PI) / 2 + (this.random() - 0.5) * 0.35;
  }

  /** Whether to turn into an object now: at the spot, once the cat is about, and not under its eyes. */
  private wantsMask(p: Percept, catDistance: number): boolean {
    const lvl = levelOf(p);
    if (p.phase !== "seeking" || !p.mask.ready) return false;
    // Each charge at a spot is one decision, a few seconds in, so the mice do not all change at once.
    if (this.maskAt === null) this.maskAt = this.random() < lvl.maskChance ? p.now + this.random() * 6000 : Infinity;
    if (p.now < this.maskAt || catDistance < lvl.fleeDistance + 1) return false;
    this.maskAt = null;
    return true;
  }

  /** Whether the cat is coming for this mouse, as far as the mouse can tell from looking at it. */
  private threatened(p: Percept, body: Body, { pos: cat, yaw: catYaw, track }: Observation): boolean {
    const d = Math.hypot(cat[0] - body.pos[0], cat[2] - body.pos[2]);
    // Its speed over a whole window: a person's cat moves in steps of 100 ms.
    const seen = this.catWas.get(track) ?? [];
    this.catWas.set(track, seen);
    seen.push({ d, at: p.now });
    while (seen[1] && p.now - seen[1].at >= CLOSING_MS) seen.shift();
    const was = seen[0]!;
    const closing = p.now - was.at >= CLOSING_MS ? ((was.d - d) * 1000) / (p.now - was.at) : 0;
    // In a disguise it trusts it until the cat is nearly on top of it.
    if (p.mask.on) return d < levelOf(p).maskNerve;
    // On the way to a new spot it only turns back when it would run into the cat.
    if (this.fleeing) return d < BOT_TUNING.tooClose && d < was.d;
    const facing = Math.abs(angleDiff(catYaw, yawTo(cat[0], cat[2], body.pos[0], body.pos[2]))) < 0.6;
    if (!facing) return d < 0.8;
    // In the finale a cat that only walks by is faster too, and there is less time to get away.
    const [wary, fast] = p.finale ? [BOT_FINALE[p.difficulty].wary, FINALE.catSpeed] : [1, 1];
    return d < BOT_TUNING.tooClose || (d < levelOf(p).fleeDistance * wary && closing > BOT_TUNING.chargeSpeed * fast);
  }

  /**
   * Runs to a free spot far from the cat by the cat's route (walls count) and not much farther for
   * the mouse, by a way that keeps clear of the cat, with a seeded preference per mouse so that
   * fleeing mice spread out. It keeps clear of the other cats it knows of too, by the distance only.
   * Two searches of the tick's allowance; without them it keeps its plan.
   */
  private flee(p: Percept, body: Body, cat: Vec3, work: Work): void {
    const flee = levelOf(p).fleeDistance;
    const catStart = nearestWaypoint(this.map, cat, "cat");
    const start = this.at?.near ?? reachableWaypoint(this.map, body.pos, "mouse")?.id;
    if (!catStart || !start || !work.search(2)) return;
    this.fledAt = p.now;
    const catDist = routesFrom(this.map, "cat", catStart.id).dist;
    const around = this.around(BOT_ITEMS.trapDetour.running);
    const others = [...this.catsAt.values()].filter((c) => p.now - c.at < BOT_PACK.fleeMemoryMs && flat(c.pos, cat) > 0.01).map((c) => c.pos);
    const routes = routesFrom(this.map, "mouse", start, (at, from) => {
      const d = Math.min(flat(at, cat), ...others.map((c) => flat(at, c)));
      return (d < 1.5 ? 12 : d < 2.5 ? 4 : 0) + (around?.(at, from) ?? 0);
    });
    let best: { s: HidingSpot; score: number } | null = null;
    for (const s of this.map.hidingSpots) {
      if (s.id === this.spot.id) continue;
      const owner = this.claims.takenBy(s.id);
      if ((owner && owner !== this.id) || p.taken?.includes(s.id)) continue;
      if (apart(s.pos, cat) < flee || others.some((c) => apart(s.pos, c) < flee)) continue;
      const way = routes.dist.get(s.near);
      if (way === undefined) continue;
      const view = spotView(this.map, s);
      const far = Math.min((view ? catDist.get(view) : undefined) ?? 20, ...others.map((c) => apart(s.pos, c) * BOT_PACK.wayRound));
      const score = far * (0.75 + this.random() * 0.5) - way * 0.6;
      if (!best || score > best.score) best = { s, score };
    }
    if (!best) return;
    this.spot = best.s;
    this.claims.claim(this.id, best.s.id);
    this.path = new PathFollower(this.map, "mouse", routeTo(routes, best.s.near)!, best.s.pos, p.now);
    this.at = null;
    this.fleeing = true;
    this.maskAt = null;
    this.stopRescue(p.now);
    this.stopErrand(p.now);
  }
}

/**
 * Hiding spots for the round's mouse bots, all different: hard bots prefer spots the cat cannot
 * get into (under, on top) and away from where it starts, easy bots take what comes.
 */
export function assignSpots(map: MapDef, count: number, difficulty: keyof typeof BOT_LEVEL, random: () => number): HidingSpot[] {
  const weight = difficulty === "hard" ? 1 : difficulty === "normal" ? 0.5 : 0;
  const cat = map.catSpawn.pos;
  const far = (s: HidingSpot) => Math.min(1, apart(s.pos, cat) / 7);
  const scored = map.hidingSpots.map((s) => ({ s, k: ((s.kind === "behind" ? 0 : 0.6) + far(s)) * weight * 0.7 + random() }));
  scored.sort((a, b) => b.k - a.k);
  return Array.from({ length: count }, (_, i) => scored[i % scored.length]!.s);
}

// ---- Helpers ------------------------------------------------------------------------------------

/** The nearest thing; `bonus` brings one closer by that many metres. */
function nearest<T extends { pos: Vec3 }>(xs: T[], from: Vec3, bonus: (x: T) => number = () => 0): T | undefined {
  const d = (x: T) => flat(x.pos, from) - bonus(x);
  return xs.sort((a, b) => d(a) - d(b))[0];
}

/** Hiding spots of the flat, the map the bot levels are tuned on. */
const TUNED_SPOTS = 11;

/**
 * Farther up or down than this is another storey: the way there leads over the stairs. More than a
 * mouse gets above the floor within one (a jump from the flat's shelf ends at 2.05 m).
 */
const STOREY_GAP = 2.4;

/**
 * How far two places are for choosing between them: over the floor within a storey, and much farther
 * from storey to storey, where a place right above is a long way round.
 */
export function apart(a: Vec3, b: Vec3): number {
  const dy = Math.abs(a[1] - b[1]);
  return flat(a, b) + (dy > STOREY_GAP ? dy * 4 : 0);
}

/** Distance over the floor. */
function flat(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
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
