// Seeker brain (add-solo-bots D6): searches hiding spots by priority and memory, reacts only to
// what it observes (mice in view, noticed wobbles, misplaced props), chases and swings with aim
// error. Small state machine; all randomness from the bot's seeded RNG.
import { NET, Posture } from "../../../shared/constants";
import type { LevelAdapter } from "../../../shared/level/adapter";
import type { SpotDef } from "../../../shared/level/types";
import type { Vec3 } from "../../../shared/map";
import type { BrainContext, BrainOutput, Observation, Percept } from "../types";

const yawTo = (from: Vec3, to: Vec3) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

export class SeekerBrain {
  readonly kind = "seeker";
  private checked = new Map<string, number>();
  private spot: { def: SpotDef; stand: Vec3; arrivedAt: number | null; swung: boolean } | null = null;
  private suspicious = new Map<number, number>();
  private lastThink = 0;
  private scanYaw = 0;
  state: "wait" | "search" | "check" | "chase" = "wait";

  constructor(private readonly level: LevelAdapter) {}

  /** The server rejected an action (the seeker only swings; a rejected swing just waits). */
  onRejected(_action: string, _code: string): void {}

  private standFor(s: SpotDef): Vec3 {
    const n = this.level.nearestNode(s.pos, "seeker");
    return n ? n.pos : s.pos;
  }

  /** A prop observation with no original prop within 0.3 m (map knowledge). */
  private misplaced(o: Observation): boolean {
    return !this.level.def.props.some((p) => p.kind === o.propKind && Math.hypot(p.pos[0] - o.pos[0], p.pos[1] - o.pos[1], p.pos[2] - o.pos[2]) <= 0.3);
  }

  think(p: Percept, ctx: BrainContext): BrainOutput {
    const dt = Math.max(0, Math.min(1, (p.now - (this.lastThink || p.now)) / 1000));
    this.lastThink = p.now;
    const out: BrainOutput = { goal: null, crouch: false, actions: [] };
    if (p.phase !== "seeking") {
      this.state = "wait";
      this.scanYaw += dt * 0.8;
      out.face = this.scanYaw;
      return out;
    }
    const me = p.self.pos;
    // Clues: wobbles noticed with the difficulty's chance; misplaced props per second in view.
    for (const e of p.events) if (ctx.rng() < ctx.difficulty.wobbleNotice) this.suspicious.set(e.track, p.now);
    for (const o of p.observations) {
      if (o.kind === "prop" && o.visible && !this.suspicious.has(o.track) && this.misplaced(o) && ctx.rng() < ctx.difficulty.misplacedNoticePerS * dt) this.suspicious.set(o.track, p.now);
    }
    for (const [t, at] of this.suspicious) if (p.now - at > 8_000 || !p.observations.some((o) => o.track === t)) this.suspicious.delete(t);
    const targets = p.observations.filter((o) => (o.kind === "mouse" && p.now - o.lastSeenAt < 1_500) || (o.kind === "prop" && this.suspicious.has(o.track)));
    targets.sort((a, b) => flat(a.pos, me) - flat(b.pos, me));
    const target = targets[0];
    if (target) {
      this.state = "chase";
      this.spot = null;
      const d = flat(target.pos, me);
      const low = target.pos[1] <= me[1] + 0.15;
      out.goal = target.pos;
      out.crouch = low && d < 2.5;
      out.face = yawTo(me, target.pos);
      const crouchedOk = !out.crouch || p.self.posture === Posture.crouching;
      if (d <= NET.reach - 0.1 && p.now >= p.self.swingReadyAt && crouchedOk) {
        const err = ((ctx.rng() * 2 - 1) * ctx.difficulty.aimErrorDeg * Math.PI) / 180;
        out.actions.push({ t: "swingStart", yaw: yawTo(me, target.pos) + err });
        out.goal = null;
      }
      return out;
    }
    // Search: next spot by priority (not checked within memory), nearest first among the best 16.
    if (!this.spot) {
      const cands = this.level
        .spotsOf("hide")
        .filter((s) => p.now - (this.checked.get(s.id) ?? -Infinity) > ctx.difficulty.checkedSpotMemoryMs)
        .map((s) => ({ s, d: flat(s.pos, me) + (s.quality === "obvious" ? 0 : 1.5) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 16);
      const pick = cands[0];
      if (!pick) {
        this.checked.clear();
        this.scanYaw += dt * 1.2;
        out.face = this.scanYaw;
        return out;
      }
      this.spot = { def: pick.s, stand: this.standFor(pick.s), arrivedAt: null, swung: false };
    }
    this.state = this.spot.arrivedAt === null ? "search" : "check";
    const s = this.spot;
    if (s.arrivedAt === null && flat(me, s.stand) < 0.35 && Math.abs(me[1] - s.stand[1]) < 0.3) s.arrivedAt = p.now;
    if (s.arrivedAt === null) {
      out.goal = s.stand;
      return out;
    }
    // Check the spot: face it, crouch for low spots, sweep the net once, then move on.
    out.face = yawTo(me, s.def.pos);
    out.crouch = s.def.pos[1] <= me[1] + 0.1;
    if (!s.swung && p.now - s.arrivedAt > 300 && p.now >= p.self.swingReadyAt && flat(me, s.def.pos) <= NET.reach + 0.3) {
      out.actions.push({ t: "swingStart", yaw: out.face });
      s.swung = true;
    }
    if (p.now - s.arrivedAt > 1_400 || (s.swung && p.now - s.arrivedAt > 900)) {
      this.checked.set(s.def.id, p.now);
      if (this.checked.size > 64) this.checked.delete(this.checked.keys().next().value!);
      this.spot = null;
    }
    return out;
  }
}
