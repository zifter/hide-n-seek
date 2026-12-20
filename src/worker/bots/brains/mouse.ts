// Mouse brain (add-solo-bots D6): claims a distinct hiding spot (room blackboard), disguises there
// when it can, stays still, flees from a seeker it sees coming within its flee distance, and makes
// cheese runs when it has been calm long enough, dropping the cheese on danger. There is no
// crouching (remove-crouch).
//
// Difficulty: spot choice (easy: random of the nearest 5, mostly obvious; normal: weighted by
// exposure; hard: best free by exposure and distance, preferring clever and risky spots), flee
// distance and the calm time before a cheese run, all from BOTS.difficulty.
import { CHEESE, Posture } from "../../../shared/constants";
import type { LevelAdapter } from "../../../shared/level/adapter";
import type { SpotDef } from "../../../shared/level/types";
import type { Vec3 } from "../../../shared/map";
import type { BrainContext, BrainOutput, Observation, Percept } from "../types";

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Cosine between a facing and the direction to a point. */
function facesTo(from: Vec3, yaw: number, to: Vec3): number {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const l = Math.hypot(dx, dz) || 1;
  return (fx * dx + fz * dz) / l;
}

type Mode = "hide" | "flee" | "scout" | "cheese" | "carry";

/** A seeker seen within this distance resets the calm timer. */
const CALM_RADIUS_M = 6;

export class MouseBrain {
  readonly kind = "mouse";
  private spot: SpotDef | null = null;
  private calmSince = 0;
  private fleeTo: Vec3 | null = null;
  private fleeUntil = 0;
  private seekerSeen: { pos: Vec3; d: number; at: number } | null = null;
  private take: { piece: string; startedAt: number } | null = null;
  private cheeseTarget: { id: string; pos: Vec3 } | null = null;
  /** Cheese pieces seen at home (id -> position); forgotten when seen gone or taken. */
  private knownCheese = new Map<string, Vec3>();
  /** Cheese spots already looked at (map knowledge says where they may be). */
  private scouted = new Set<string>();
  private scoutTo: SpotDef | null = null;
  private scoutedAt = 0;
  private noDisguise = new Set<string>();
  mode: Mode = "hide";

  constructor(private readonly level: LevelAdapter) {}

  private release(ctx: BrainContext, prefix: string): void {
    for (const [k, v] of [...ctx.claims]) if (v === ctx.botId && k.startsWith(prefix)) ctx.claims.delete(k);
  }

  /** Claims one place of a hiding spot (capacity places per spot) on the room blackboard. */
  private claim(p: Percept, ctx: BrainContext, avoid?: Vec3): SpotDef | null {
    const me = p.self.pos;
    const mine = (id: string) => [...ctx.claims].some(([k, v]) => v === ctx.botId && k.startsWith(`${id}#`));
    const freePlace = (s: SpotDef) => {
      for (let i = 0; i < (s.capacity ?? 1); i++) if (!ctx.claims.has(`${s.id}#${i}`)) return `${s.id}#${i}`;
      return null;
    };
    const spots = this.level.spotsOf("hide").filter((s) => !this.noGo.has(s.id));
    const empty = (s: SpotDef) => mine(s.id) || ![...ctx.claims.keys()].some((k) => k.startsWith(`${s.id}#`));
    const away = (s: SpotDef) => !avoid || flat(s.pos, avoid) > 3;
    const score = (s: SpotDef) => ({ s, d: flat(s.pos, me) + Math.abs(s.pos[1] - me[1]) });
    // Spots nobody claimed first (mice spread out), then free places of shared spots, then any.
    let free = spots.filter((s) => empty(s) && away(s)).map(score);
    if (!free.length) free = spots.filter((s) => freePlace(s) && away(s)).map(score);
    if (!free.length) free = spots.filter((s) => empty(s) || freePlace(s)).map(score);
    if (!free.length) free = spots.map(score);
    if (!free.length) return null;
    const pick = this.choose(free, ctx);
    if (mine(pick.id)) return pick;
    for (const [k, v] of [...ctx.claims]) if (v === ctx.botId && !k.startsWith("cheese:")) ctx.claims.delete(k);
    const place = freePlace(pick);
    if (place) ctx.claims.set(place, ctx.botId);
    return pick;
  }

  /** Spot choice by difficulty (D6 table). */
  private choose(free: { s: SpotDef; d: number }[], ctx: BrainContext): SpotDef {
    const rng = ctx.rng;
    const weighted = (items: { s: SpotDef; w: number }[]) => {
      let r = rng() * items.reduce((a, b) => a + b.w, 0);
      for (const it of items) {
        r -= it.w;
        if (r <= 0) return it.s;
      }
      return items[items.length - 1]!.s;
    };
    const near = [...free].sort((a, b) => a.d - b.d);
    switch (ctx.difficulty.spotChoice) {
      case "nearest5":
        return weighted(near.slice(0, 5).map((f) => ({ s: f.s, w: f.s.quality === "obvious" ? 3 : 1 })));
      case "exposure":
        return weighted(near.slice(0, 16).map((f) => ({ s: f.s, w: (1.1 - (f.s.exposure ?? 0.5)) / (1 + f.d / 6) })));
      case "best": {
        const score = (f: { s: SpotDef; d: number }) => (f.s.exposure ?? 0.5) * 4 + f.d / 8 - (f.s.quality === "clever" || f.s.quality === "risky" ? 0.8 : 0) + rng() * 0.6;
        return near.slice(0, 16).sort((a, b) => score(a) - score(b))[0]!.s;
      }
    }
  }

  /** Where to flee: a hiding spot far from the seeker, not past it, not too far from us. */
  private fleeSpot(me: Vec3, seeker: Vec3): Vec3 | null {
    const away: Vec3 = [me[0] - seeker[0], 0, me[2] - seeker[2]];
    const al = Math.hypot(away[0], away[2]) || 1;
    let best: { pos: Vec3; score: number } | null = null;
    for (const s of this.level.spotsOf("hide")) {
      const dx = s.pos[0] - me[0];
      const dz = s.pos[2] - me[2];
      const dl = Math.hypot(dx, dz);
      if (dl < 1.5) continue;
      const cos = (dx * away[0] + dz * away[2]) / (dl * al);
      if (cos < -0.2) continue; // the other side of the seeker
      const score = flat(s.pos, seeker) - 0.5 * dl + cos * 2;
      if (!best || score > best.score) best = { pos: s.pos, score };
    }
    return best?.pos ?? null;
  }

  think(p: Percept, ctx: BrainContext): BrainOutput {
    const out: BrainOutput = { goal: null, actions: [] };
    const me = p.self.pos;
    if (p.self.role !== "hider") return out;
    // Cheese knowledge: pieces seen at home; a scout of a spot marks it seen.
    for (const c of p.cheese) this.knownCheese.set(c.id, c.pos);
    // A spot seen empty after it was seen occupied (the same clue a seeker gets): the piece is gone.
    for (const c of p.clues) {
      if (c.kind !== "cheeseGone" || !c.pos) continue;
      for (const [id, pos] of this.knownCheese) if (dist3(pos, c.pos) < 0.2) this.knownCheese.delete(id);
    }
    // Nothing known and every spot looked at: pieces may be back home, look again later.
    if (!this.knownCheese.size && this.scouted.size >= this.level.spotsOf("cheese").length && p.now - this.scoutedAt > 30_000) {
      this.scouted.clear();
      this.scoutedAt = p.now;
    }
    for (const s of this.level.spotsOf("cheese")) if (dist3(s.pos, me) < 2.5) this.scouted.add(s.id);
    if (!this.spot) this.spot = this.claim(p, ctx);
    const seeker = p.observations.find((o: Observation) => o.kind === "seeker" && p.now - o.lastSeenAt < 1_000);
    const sd = seeker ? flat(seeker.pos, me) : Infinity;
    // Approaching: the seeker itself moved this way since it was last seen (not this mouse moving).
    let approaching = false;
    if (seeker && this.seekerSeen && p.now - this.seekerSeen.at < 1_500) {
      const mx = seeker.pos[0] - this.seekerSeen.pos[0];
      const mz = seeker.pos[2] - this.seekerSeen.pos[2];
      const tx = me[0] - seeker.pos[0];
      const tz = me[2] - seeker.pos[2];
      approaching = (mx * tx + mz * tz) / (Math.hypot(tx, tz) || 1) > 0.1;
    }
    if (seeker) this.seekerSeen = { pos: seeker.pos, d: sd, at: p.now };
    // Whether the seeker looks this way (within 60 degrees), as a human sees the cat's facing.
    const facing = !!seeker && seeker.yaw !== undefined && facesTo(seeker.pos, seeker.yaw, me) > 0.5;
    const fd = ctx.difficulty.fleeDistance;
    const danger = !!seeker && p.phase === "seeking" && ((sd < fd * 0.5 && (facing || approaching)) || (sd < fd && approaching));
    // Calm counts from the start of seeking; a seeker close by and looking or coming this way resets it.
    if (!this.calmSince || p.phase !== "seeking" || (seeker && sd < CALM_RADIUS_M && (facing || approaching))) this.calmSince = p.now;

    if (danger) {
      if (p.self.carrying) out.actions.push({ t: "dropCheese" });
      if (this.take) {
        out.actions.push({ t: "takeCancel" });
        this.take = null;
      }
      this.cheeseTarget = null;
      this.scoutTo = null;
      this.release(ctx, "cheese:");
      // A disguised mouse trusts its disguise until the seeker is very close.
      if (p.self.disguised && sd > 1.6) {
        this.mode = "hide";
        return out;
      }
      if (p.self.disguised) out.actions.push({ t: "undisguise" });
      if (!this.fleeTo || p.now > this.fleeUntil) {
        this.fleeTo = this.fleeSpot(me, seeker!.pos);
        this.fleeUntil = p.now + 3_000;
        this.spot = null; // hide again afterwards, away from where the seeker was
      }
      this.mode = "flee";
      out.goal = this.fleeTo;
      return out;
    }
    if (this.fleeTo && p.now > this.fleeUntil) this.fleeTo = null;
    if (this.fleeTo && flat(this.fleeTo, me) > 0.4) {
      this.mode = "flee";
      out.goal = this.fleeTo;
      return out;
    }
    this.fleeTo = null;

    // Carrying: run to the nearest hole on carrier moves.
    if (p.self.carrying) {
      this.mode = "carry";
      this.take = null;
      const hole = this.level.spotsOf("hole").sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0];
      out.goal = hole ? hole.pos : null;
      out.carrier = true;
      return out;
    }
    if (this.mode === "carry") {
      // Delivered (or lost it): free the piece and hide again.
      this.release(ctx, "cheese:");
      this.cheeseTarget = null;
      this.spot = null;
      this.mode = "hide";
    }

    const calm = p.phase === "seeking" && p.now - this.calmSince >= ctx.difficulty.calmBeforeCheeseMs && !p.self.disguised && p.now >= p.self.heldUntil;
    if (calm) {
      // A known piece that no other mouse is fetching.
      if (!this.cheeseTarget || !this.knownCheese.has(this.cheeseTarget.id)) {
        this.release(ctx, "cheese:");
        const c = [...this.knownCheese]
          .filter(([id]) => !ctx.claims.has(`cheese:${id}`) || ctx.claims.get(`cheese:${id}`) === ctx.botId)
          .sort((a, b) => flat(a[1], me) - flat(b[1], me))[0];
        this.cheeseTarget = c ? { id: c[0], pos: c[1] } : null;
        if (c) ctx.claims.set(`cheese:${c[0]}`, ctx.botId);
      }
      if (this.cheeseTarget) {
        this.mode = "cheese";
        this.scoutTo = null;
        const d = dist3(this.cheeseTarget.pos, me);
        if (d <= CHEESE.pickupRange - 0.15) {
          if (!this.take) {
            out.actions.push({ t: "takeStart", piece: this.cheeseTarget.id });
            this.take = { piece: this.cheeseTarget.id, startedAt: p.now };
          } else if (p.now - this.take.startedAt >= CHEESE.holdMs + 50) {
            out.actions.push({ t: "takeCommit" });
            this.take = null;
          }
          return out;
        }
        out.goal = this.cheeseTarget.pos;
        return out;
      }
      // No piece known: look at a cheese spot not seen yet (one scout at a time per spot).
      if (!this.scoutTo || this.scouted.has(this.scoutTo.id)) {
        this.scoutTo =
          this.level
            .spotsOf("cheese")
            .filter((s) => !this.scouted.has(s.id))
            .sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0] ?? null;
      }
      if (this.scoutTo) {
        this.mode = "scout";
        out.goal = this.scoutTo.pos;
        return out;
      }
    }

    // Hide: go to the claimed spot and stay still there; disguise at prop clusters.
    this.mode = "hide";
    if (!this.spot) this.spot = this.claim(p, ctx, this.seekerSeen && p.now - this.seekerSeen.at < 10_000 ? this.seekerSeen.pos : undefined);
    if (!this.spot) return out;
    const at = flat(me, this.spot.pos) < 0.3 && Math.abs(me[1] - this.spot.pos[1]) < 0.2;
    if (!at) {
      out.goal = this.spot.pos;
      return out;
    }
    if (this.spot.tags?.includes("prop-cluster") && !this.noDisguise.has(this.spot.id) && !p.self.disguised && p.self.charges > 0 && p.self.posture !== Posture.airborne) out.actions.push({ t: "disguise" });
    return out;
  }

  /** The driver could not reach the goal: pick another spot, piece or flight target. */
  onUnreachable(goal: Vec3): void {
    if (this.spot && flat(this.spot.pos, goal) < 0.5) {
      this.noGo.add(this.spot.id);
      this.spot = null;
    }
    if (this.cheeseTarget && flat(this.cheeseTarget.pos, goal) < 0.8) {
      this.knownCheese.delete(this.cheeseTarget.id);
      this.cheeseTarget = null;
    }
    if (this.scoutTo && flat(this.scoutTo.pos, goal) < 0.8) this.scouted.add(this.scoutTo.id);
    this.scoutTo = null;
    this.fleeTo = null;
  }

  /** Hiding spots this mouse could not reach. */
  private noGo = new Set<string>();

  /** The server rejected an action (the same error a client would get). */
  onRejected(action: string, _code: string): void {
    if (action === "takeStart" || action === "takeCommit") {
      this.take = null;
      if (this.cheeseTarget) this.knownCheese.delete(this.cheeseTarget.id);
      this.cheeseTarget = null;
    }
    if (action === "disguise" && this.spot) this.noDisguise.add(this.spot.id);
  }
}
