// Ghost brain (add-solo-bots D6, bot-players "Ghost bots"): a caught bot floats near the seeker it
// last saw and pranks objects there within the normal cooldowns (the server enforces them; the
// brain also waits for its own `prankReadyAt`). It never lingers next to a hiding mouse: it keeps
// more than 1 m from every mouse it sees and from props it cannot tell from a disguise.
import { BOTS, PRANK } from "../../../shared/constants";
import type { LevelAdapter } from "../../../shared/level/adapter";
import type { Vec3 } from "../../../shared/map";
import type { BrainContext, BrainOutput, Percept } from "../types";

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Ghosts float at about head height of a standing seeker, above the mice. */
const HOVER_M = 1.6;

export class GhostBrain {
  readonly kind = "ghost";
  private seeker: { pos: Vec3; at: number } | null = null;
  private target: Vec3 | null = null;
  private retargetAt = 0;
  private triedAt = 0;
  mode: "drift" | "haunt" = "drift";

  constructor(private readonly level: LevelAdapter) {}

  onRejected(_action: string, _code: string): void {}

  onUnreachable(_goal: Vec3): void {
    this.target = null;
  }

  think(p: Percept, ctx: BrainContext): BrainOutput {
    const out: BrainOutput = { goal: null, actions: [] };
    if (p.self.role !== "ghost") return out;
    const me = p.self.pos;
    const s = p.observations.find((o) => o.kind === "seeker");
    if (s) this.seeker = { pos: s.pos, at: p.now };
    // Pick a prank object near the seeker (map knowledge), refreshed every few seconds.
    if (!this.target || p.now >= this.retargetAt) {
      const around = this.seeker?.pos ?? this.level.spotsOf("seekerSpawn")[0]?.pos ?? me;
      const near = p.prankTargets.filter((o) => flat(o, around) < BOTS.ghostSeekerDistM + 2).sort((a, b) => flat(a, around) - flat(b, around));
      const pick = near.length ? near[Math.floor(ctx.rng() * Math.min(4, near.length))]! : around;
      this.target = [pick[0], pick[1] + HOVER_M * 0.6, pick[2]];
      this.retargetAt = p.now + 4_000 + ctx.rng() * 3_000;
    }
    let goal: Vec3 = [...this.target];
    // Keep clear of mice (and of props, which may be disguised mice): push the goal away.
    for (const o of p.observations) {
      if (o.kind !== "mouse" && o.kind !== "prop") continue;
      const lim = BOTS.ghostHiderClearM + 0.35;
      if (dist3(goal, o.pos) < lim) {
        const dx = goal[0] - o.pos[0];
        const dz = goal[2] - o.pos[2];
        const l = Math.hypot(dx, dz) || 1;
        goal = [o.pos[0] + (dx / l) * lim, Math.max(goal[1], o.pos[1] + lim), o.pos[2] + (dz / l) * lim];
      }
    }
    // Never at mouse height (stay above), and never up in the ceiling where nobody sees the ghost.
    const floor = this.level.nearestNode(goal, "mouse")?.pos[1] ?? 0;
    goal[1] = Math.min(Math.max(goal[1], floor + HOVER_M), floor + HOVER_M + 0.5);
    out.goal = goal;
    const close = flat(me, this.target) < PRANK.range - 0.3;
    this.mode = close ? "haunt" : "drift";
    if (close && p.phase === "seeking" && p.now >= p.self.prankReadyAt && p.now - this.triedAt >= 1_000) {
      this.triedAt = p.now;
      out.actions.push({ t: "prank" });
      this.retargetAt = Math.min(this.retargetAt, p.now + 2_000);
    }
    return out;
  }
}
