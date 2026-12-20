// Seeker brain (add-solo-bots D6): searches hiding spots by priority and memory, reacts only to
// what it observes (mice in view, noticed wobbles, misplaced props, crumbs, visible pranks, an
// emptied cheese spot, the delivered counter), chases and swings with aim error. A small state
// machine; all randomness from the bot's seeded RNG.
//
// Difficulty (BOTS.difficulty) sets reaction time, view range, aim error, spot memory and notice
// chances. On top of those constants, the search style follows the difficulty's character: an
// easy seeker looks at the obvious spots first, glances instead of sweeping some of them and
// lingers; a hard seeker sweeps every spot it checks, starts with the clever ones and moves on
// quickly.
import { NET, type BotDifficultyRow } from "../../../shared/constants";
import type { LevelAdapter } from "../../../shared/level/adapter";
import type { SpotDef } from "../../../shared/level/types";
import type { Vec3 } from "../../../shared/map";
import type { BrainContext, BrainOutput, Observation, Percept } from "../types";

const yawTo = (from: Vec3, to: Vec3) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** Seeker eye height above its feet (client first-person camera). */
const EYE = 1.35;
/** Camera pitch to look at a point (radians, negative is down). */
const pitchTo = (from: Vec3, to: Vec3) => Math.atan2(to[1] + 0.15 - (from[1] + EYE), Math.max(0.3, flat(from, to)));
/** Scanning pitch: a little down, as a human looks over floors and furniture. */
const SCAN_PITCH = -0.25;

/** Extra search cost (metres) of a spot by quality, per search order. */
const QUALITY_BIAS: Record<BotDifficultyRow["searchOrder"], Record<string, number>> = {
  obvious: { obvious: -1.5, clever: 2.5, risky: 3 },
  any: { obvious: 0, clever: 1, risky: 1.5 },
  clever: { obvious: 0.5, clever: -1, risky: 0 },
};

interface Lead {
  pos: Vec3;
  until: number;
  kind: "track" | "clue";
}

export class SeekerBrain {
  readonly kind = "seeker";
  private checked = new Map<string, number>();
  private spot: {
    def: SpotDef;
    stand: Vec3;
    /** At the stand node: then a short walk toward the spot (furniture may stop it). */
    arrivedAt: number | null;
    closeAt: number | null;
    jumpAt: number | null;
    swung: boolean;
    sweep: boolean;
  } | null = null;
  private suspicious = new Map<number, number>();
  private lead: Lead | null = null;
  private lastThink = 0;
  private scanYaw = 0;
  private delivered = 0;
  private lostAt: { pos: Vec3; at: number } | null = null;
  /** Chase: how close to get before swinging; shrinks after each miss on the same target. */
  private chase: { track: number; near: number; swungAt: number } | null = null;
  state: "wait" | "search" | "check" | "chase" | "investigate" = "wait";

  constructor(private readonly level: LevelAdapter) {}

  /** The server rejected an action (the seeker only swings; a rejected swing just waits). */
  onRejected(_action: string, _code: string): void {}

  /** The driver could not reach the goal: give up that spot or lead (checked for now). */
  onUnreachable(_goal: Vec3): void {
    if (this.spot) this.remember(this.spot.def.id, this.lastThink);
    this.spot = null;
    this.lead = null;
    this.chase = null;
  }

  private standFor(s: SpotDef): Vec3 {
    const n = this.level.nearestNode(s.pos, "seeker");
    return n ? n.pos : s.pos;
  }

  /** A prop observation with no original prop within 0.3 m (map knowledge). */
  private misplaced(o: Observation): boolean {
    return !this.level.def.props.some((p) => p.kind === o.propKind && Math.hypot(p.pos[0] - o.pos[0], p.pos[1] - o.pos[1], p.pos[2] - o.pos[2]) <= 0.3);
  }

  private remember(id: string, now: number): void {
    this.checked.delete(id);
    this.checked.set(id, now);
    if (this.checked.size > 64) this.checked.delete(this.checked.keys().next().value!);
  }

  /** The best unchecked hiding spot near `from` (at most 16 candidates after a cheap pre-score). */
  private nextSpot(p: Percept, ctx: BrainContext, from: Vec3): SpotDef | null {
    const bias = QUALITY_BIAS[ctx.difficulty.searchOrder];
    const zone = this.level.zoneOf(from)?.id;
    const cands = this.level
      .spotsOf("hide")
      .filter((s) => p.now - (this.checked.get(s.id) ?? -Infinity) > ctx.difficulty.checkedSpotMemoryMs)
      .map((s) => ({ s, d: flat(s.pos, from) + Math.abs(s.pos[1] - from[1]) + (bias[s.quality ?? "obvious"] ?? 0) + (s.zone === zone ? -2 : 0) + ctx.rng() * 1.5 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 16);
    return cands[0]?.s ?? null;
  }

  think(p: Percept, ctx: BrainContext): BrainOutput {
    const dt = Math.max(0, Math.min(1, (p.now - (this.lastThink || p.now)) / 1000));
    this.lastThink = p.now;
    const out: BrainOutput = { goal: null, actions: [] };
    if (p.phase !== "seeking") {
      // Hiding: frozen and blind at the spawn, like a human; turn slowly.
      this.state = "wait";
      this.scanYaw += dt * 0.8;
      out.face = this.scanYaw;
      this.delivered = p.delivered;
      return out;
    }
    const me = p.self.pos;
    // Clues: wobbles noticed with the difficulty's chance; misplaced props per second in view.
    for (const e of p.events) if (ctx.rng() < ctx.difficulty.wobbleNotice) this.suspicious.set(e.track, p.now);
    for (const o of p.observations) {
      if (o.kind === "prop" && o.visible && !this.suspicious.has(o.track) && this.misplaced(o) && ctx.rng() < ctx.difficulty.misplacedNoticePerS * dt) this.suspicious.set(o.track, p.now);
    }
    for (const [t, at] of this.suspicious) if (p.now - at > 8_000 || !p.observations.some((o) => o.track === t)) this.suspicious.delete(t);
    // Other observable clues lead the search: crumbs and an emptied cheese spot most of all.
    for (const c of p.clues) {
      if (!c.pos) continue;
      const weight = c.kind === "prank" ? 0.5 : 1;
      if (ctx.rng() < weight) this.lead = { pos: c.pos, until: p.now + (c.kind === "prank" ? 2_500 : 6_000), kind: "clue" };
    }
    if (p.delivered > this.delivered) {
      // The counter went up: a mouse got to a hole. Look around the nearest hole.
      this.delivered = p.delivered;
      const hole = this.level.spotsOf("hole").sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0];
      if (hole) this.lead = { pos: this.standFor(hole), until: p.now + 8_000, kind: "clue" };
    }

    const targets = p.observations.filter((o) => (o.kind === "mouse" && p.now - o.lastSeenAt < 1_500) || (o.kind === "prop" && this.suspicious.has(o.track)));
    // A carrier is the juiciest target; otherwise the nearest.
    targets.sort((a, b) => Number(b.carrying) - Number(a.carrying) || flat(a.pos, me) - flat(b.pos, me));
    const target = targets[0];
    out.pitch = SCAN_PITCH;
    if (target) {
      this.state = "chase";
      this.spot = null;
      this.lostAt = { pos: target.pos, at: p.now };
      if (!this.chase || this.chase.track !== target.track) this.chase = { track: target.track, near: NET.reach - 0.2, swungAt: 0 };
      // Still there after a swing resolved: it missed, so get closer before the next one.
      if (this.chase.swungAt && p.now - this.chase.swungAt > 400) {
        this.chase.near = Math.max(0.5, this.chase.near - 0.45);
        this.chase.swungAt = 0;
      }
      const d = flat(target.pos, me);
      const dy = target.pos[1] - me[1];
      out.face = yawTo(me, target.pos);
      out.pitch = pitchTo(me, target.pos);
      const inReach = d <= this.chase.near && dy > -0.2 && dy < 0.9;
      out.goal = inReach ? null : target.pos;
      if (inReach && p.now >= p.self.swingReadyAt && !this.chase.swungAt) {
        const err = ((ctx.rng() * 2 - 1) * ctx.difficulty.aimErrorDeg * Math.PI) / 180;
        out.actions.push({ t: "swingStart", yaw: yawTo(me, target.pos) + err });
        this.chase.swungAt = p.now;
      }
      return out;
    }
    this.chase = null;
    // Lost the target: search the spots around where it was last seen first.
    if (this.lostAt && p.now - this.lostAt.at < 4_000 && !this.lead) this.lead = { pos: this.lostAt.pos, until: this.lostAt.at + 4_000, kind: "track" };
    this.lostAt = null;
    if (this.lead && p.now < this.lead.until) {
      this.state = "investigate";
      this.spot = null;
      if (flat(me, this.lead.pos) > 0.8) {
        out.goal = this.lead.pos;
        return out;
      }
      // At the clue: check the nearest spot from here.
      const s = this.nextSpot(p, ctx, this.lead.pos);
      this.lead = null;
      if (s) this.spot = { def: s, stand: this.standFor(s), arrivedAt: null, closeAt: null, jumpAt: null, swung: false, sweep: true };
    } else this.lead = null;

    const st = ctx.difficulty;
    if (!this.spot) {
      const s = this.nextSpot(p, ctx, me);
      if (!s) {
        // Every spot checked within memory: forget the oldest half and look around.
        const keys = [...this.checked.keys()];
        for (const k of keys.slice(0, Math.ceil(keys.length / 2))) this.checked.delete(k);
        this.scanYaw += dt * 1.2;
        out.face = this.scanYaw;
        return out;
      }
      this.spot = { def: s, stand: this.standFor(s), arrivedAt: null, closeAt: null, jumpAt: null, swung: false, sweep: ctx.rng() < st.sweepChance };
    }
    this.state = this.spot.arrivedAt === null ? "search" : "check";
    const sp = this.spot;
    if (sp.arrivedAt === null && flat(me, sp.stand) < 0.4 && Math.abs(me[1] - sp.stand[1]) < 0.35) sp.arrivedAt = p.now;
    if (sp.arrivedAt === null) {
      out.goal = sp.stand;
      return out;
    }
    // Step up close to the spot (furniture may stop the walk; that is fine).
    out.face = yawTo(me, sp.def.pos);
    out.pitch = pitchTo(me, sp.def.pos);
    const d = flat(me, sp.def.pos);
    if (sp.closeAt === null) {
      if (d > 0.9 && p.now - sp.arrivedAt < 1_200) {
        const k = 0.8 / Math.max(d, 0.01);
        out.goal = [sp.def.pos[0] + (me[0] - sp.def.pos[0]) * k, me[1], sp.def.pos[2] + (me[2] - sp.def.pos[2]) * k];
        return out;
      }
      sp.closeAt = p.now;
    }
    // Check the spot: face it, sweep the net once (or just look), then move on. A high spot is
    // checked from the top of a jump, as a human would: jump, then swing on the way up.
    const high = sp.def.pos[1] - me[1] > 0.75;
    if (sp.sweep && !sp.swung && p.now - sp.closeAt > 150 && p.now >= p.self.swingReadyAt && d <= NET.reach + 0.25) {
      if (high && sp.jumpAt === null) {
        out.jump = true;
        sp.jumpAt = p.now;
      } else if (!high || (sp.jumpAt !== null && p.now - sp.jumpAt >= 100)) {
        out.actions.push({ t: "swingStart", yaw: out.face });
        sp.swung = true;
      }
    }
    if (p.now - sp.closeAt > st.lingerMs || (sp.swung && p.now - sp.closeAt > Math.min(st.lingerMs, 600))) {
      this.remember(sp.def.id, p.now);
      this.spot = null;
    }
    return out;
  }
}
