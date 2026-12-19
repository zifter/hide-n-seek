// Mouse brain (add-solo-bots D6): claims a distinct hiding spot (room blackboard), crouches or
// disguises there, stays still, flees from a seeker it sees within its flee distance, and makes
// cheese runs when it has been calm long enough, dropping the cheese on danger.
import { CHEESE, Posture } from "../../../shared/constants";
import type { LevelAdapter } from "../../../shared/level/adapter";
import type { SpotDef } from "../../../shared/level/types";
import type { Vec3 } from "../../../shared/map";
import type { BrainContext, BrainOutput, Percept } from "../types";

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

type Mode = "hide" | "flee" | "cheese" | "carry";

export class MouseBrain {
  readonly kind = "mouse";
  private spot: SpotDef | null = null;
  private calmSince = 0;
  private fleeTo: Vec3 | null = null;
  private fleeUntil = 0;
  private take: { piece: string; startedAt: number } | null = null;
  private cheeseTarget: { id: string; pos: Vec3 } | null = null;
  private knownCheese = new Map<string, Vec3>();
  mode: Mode = "hide";

  constructor(private readonly level: LevelAdapter) {}

  /** Claims one place of a hiding spot (capacity places per spot) on the room blackboard. */
  private claim(p: Percept, ctx: BrainContext, exclude?: SpotDef): SpotDef | null {
    const me = p.self.pos;
    const mine = (id: string) => [...ctx.claims].some(([k, v]) => v === ctx.botId && k.startsWith(`${id}#`));
    const freePlace = (s: SpotDef) => {
      for (let i = 0; i < (s.capacity ?? 1); i++) if (!ctx.claims.has(`${s.id}#${i}`)) return `${s.id}#${i}`;
      return null;
    };
    const spots = this.level.spotsOf("hide").filter((s) => s !== exclude);
    let free = spots
      .filter((s) => mine(s.id) || freePlace(s))
      .map((s) => ({ s, d: flat(s.pos, me) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 16);
    // More mice than places: share the least crowded spots.
    if (!free.length) free = spots.map((s) => ({ s, d: flat(s.pos, me) })).sort((a, b) => a.d - b.d).slice(0, 16);
    if (!free.length) return null;
    // Normal: weighted by exposure (less exposed spots more likely), any quality.
    const w = free.map((f) => (1.1 - (f.s.exposure ?? 0.5)) / (1 + f.d / 6));
    let r = ctx.rng() * w.reduce((a, b) => a + b, 0);
    let pick = free[0]!.s;
    for (let i = 0; i < free.length; i++) {
      r -= w[i]!;
      if (r <= 0) {
        pick = free[i]!.s;
        break;
      }
    }
    if (mine(pick.id)) return pick;
    for (const [k, v] of [...ctx.claims]) if (v === ctx.botId) ctx.claims.delete(k);
    const place = freePlace(pick);
    if (place) ctx.claims.set(place, ctx.botId);
    return pick;
  }

  think(p: Percept, ctx: BrainContext): BrainOutput {
    const out: BrainOutput = { goal: null, crouch: false, actions: [] };
    const me = p.self.pos;
    for (const c of p.cheese) this.knownCheese.set(c.id, c.pos);
    if (p.self.role !== "hider") return out;
    if (!this.spot) this.spot = this.claim(p, ctx);
    const seeker = p.observations.find((o) => o.kind === "seeker" && p.now - o.lastSeenAt < 1_000);
    const danger = !!seeker && p.phase === "seeking" && flat(seeker.pos, me) < ctx.difficulty.fleeDistance;
    // Calm: no seeker seen within twice the flee distance.
    if (!this.calmSince || (seeker && flat(seeker.pos, me) < ctx.difficulty.fleeDistance * 2)) this.calmSince = p.now;

    if (danger) {
      if (p.self.carrying) out.actions.push({ t: "dropCheese" });
      if (this.take) {
        out.actions.push({ t: "takeCancel" });
        this.take = null;
      }
      // A disguised mouse trusts its disguise until the seeker is very close.
      if (p.self.disguised && flat(seeker.pos, me) > 1.6) {
        this.mode = "hide";
        return out;
      }
      if (p.self.disguised) out.actions.push({ t: "undisguise" });
      if (!this.fleeTo || p.now > this.fleeUntil) {
        // Flee to the hiding spot that is farthest from the seeker relative to how far it is from us.
        const best = this.level
          .spotsOf("hide")
          .map((s) => ({ s, score: flat(s.pos, seeker.pos) - 0.6 * flat(s.pos, me) }))
          .sort((a, b) => b.score - a.score)[0];
        this.fleeTo = best ? best.s.pos : null;
        this.fleeUntil = p.now + 3_000;
        // Hide again afterwards in a place away from where the seeker was.
        this.spot = null;
      }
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

    // Cheese run when calm long enough (seeking only).
    if (p.phase === "seeking" && p.now - this.calmSince >= ctx.difficulty.calmBeforeCheeseMs && !p.self.disguised) {
      if (!this.cheeseTarget || !p.cheese.some((c) => c.id === this.cheeseTarget!.id)) {
        const c = [...p.cheese].sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0];
        this.cheeseTarget = c ? { id: c.id, pos: c.pos } : null;
      }
      if (this.cheeseTarget) {
        this.mode = "cheese";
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
    }

    // Hide: go to the claimed spot, crouch there; disguise at prop clusters.
    this.mode = "hide";
    if (!this.spot) this.spot = this.claim(p, ctx);
    if (!this.spot) return out;
    const at = flat(me, this.spot.pos) < 0.3 && Math.abs(me[1] - this.spot.pos[1]) < 0.2;
    if (!at) {
      out.goal = this.spot.pos;
      return out;
    }
    out.crouch = !this.spot.tags?.includes("prop-cluster");
    if (this.spot.tags?.includes("prop-cluster") && !this.noDisguise.has(this.spot.id) && !p.self.disguised && p.self.charges > 0 && p.self.posture !== Posture.airborne) out.actions.push({ t: "disguise" });
    return out;
  }

  private noDisguise = new Set<string>();

  /** The server rejected an action (the same error a client would get). */
  onRejected(action: string, _code: string): void {
    if (action === "takeStart" || action === "takeCommit") {
      this.take = null;
      this.cheeseTarget = null;
    }
    if (action === "disguise" && this.spot) this.noDisguise.add(this.spot.id);
  }
}
