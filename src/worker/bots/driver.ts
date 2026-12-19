// Bot driver (add-solo-bots D2): each tick, for every bot in the round, build its percept, run its
// brain, plan and walk with the shared physics, and submit the result as the same client messages
// a human would send (`move`, `swingStart`, `disguise`, `takeStart`, ...) through the engine's
// handlers. A rejected intent is rejected exactly as a human message would be.
import { BOTS, Posture, type BotDifficultyRow } from "../../shared/constants";
import { DISGUISED_DIMS } from "../../shared/disguise";
import { wobbleWindows } from "../../shared/flaw";
import { LevelAdapter } from "../../shared/level/adapter";
import { LEVELS } from "../../shared/level/levels";
import type { Body, Move, NavMove, TierId } from "../../shared/level/types";
import { arrived, dimsOf, newSteerMemory, steerStep, STEP_DT, type SteerMemory } from "../../shared/level/walk";
import type { GameMap, Vec3 } from "../../shared/map";
import type { WalkerState } from "../../shared/physics";
import type { ClientMsg, ServerMsg } from "../../shared/protocol";
import { hashString, mulberry32 } from "../../shared/rng";
import { roleOf, type RoomState } from "../../shared/state";
import { roomView, viewCheese, viewPlayers } from "../../shared/view";
import type { Volatile } from "../../shared/volatile";
import { MouseBrain } from "./brains/mouse";
import { SeekerBrain } from "./brains/seeker";
import { LosBudget, PerceptBuilder, type WindowCache } from "./perceive";
import { moveKey, Planner } from "./planner";
import type { BotAction, BrainContext, Percept, SelfRole } from "./types";

/** What the driver needs from the engine. */
export interface BotHost {
  readonly state: RoomState | null;
  readonly vol: Volatile;
  readonly map: GameMap;
  handle(now: number, playerId: string, msg: ClientMsg): void;
  /** Stage timer (instrumentation, design D13). */
  time<T>(stage: TimingStage, fn: () => T): T;
}

export type TimingStage = "advance" | "settle" | "percepts" | "planning" | "brains" | "intents" | "snapshotBuild" | "snapshotSend";

export interface IntentRecord {
  at: number;
  bot: string;
  msg: ClientMsg;
  /** "ok", or the error code / correction reason the engine answered with. */
  result: string;
}

interface Runtime {
  id: string;
  index: number;
  roundId: number;
  rng: () => number;
  role: SelfRole;
  brain: SeekerBrain | MouseBrain | null;
  percept: PerceptBuilder;
  walker: WalkerState;
  mem: SteerMemory;
  yaw: number;
  path: NavMove[];
  goal: Vec3 | null;
  goalNode: string | null;
  carrier: boolean;
  progress: { target: string; best: number; at: number } | null;
  lastTarget: { pos: Vec3; move: Move } | null;
  failures: Map<string, number>;
  blocked: Map<string, number>;
  inbox: ServerMsg[];
}

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

export class BotDriver {
  private rt = new Map<string, Runtime>();
  readonly claims = new Map<string, string>();
  readonly budget = new LosBudget();
  readonly windows: WindowCache = new Map();
  private adapters = new Map<string, LevelAdapter>();
  private planner: Planner | null = null;
  /** Intent trace (replay harness); null = not recording. */
  trace: IntentRecord[] | null = null;
  ticks = 0;

  constructor(private readonly host: BotHost) {}

  /** Messages the engine addressed to a bot (errors and corrections it reacts to). */
  deliver(botId: string, msg: ServerMsg): void {
    const r = this.rt.get(botId);
    if (r && (msg.t === "error" || msg.t === "correction")) r.inbox.push(msg);
  }

  /** Forget all brain state (cold restart resets brains, design D8). */
  reset(): void {
    this.rt.clear();
    this.claims.clear();
    this.planner?.reset();
  }

  private adapter(s: RoomState): LevelAdapter | null {
    const level = s.level ? LEVELS[s.level] : undefined;
    if (!level) return null;
    const tier = (s.round?.tier ?? "S") as TierId;
    const key = `${s.level}|${tier}`;
    let a = this.adapters.get(key);
    if (!a) this.adapters.set(key, (a = new LevelAdapter(level.def, tier)));
    return a;
  }

  private runtime(s: RoomState, id: string, index: number): Runtime {
    const roundId = s.round?.id ?? 0;
    let r = this.rt.get(id);
    if (!r || r.roundId !== roundId) {
      const ps = this.host.vol.pos[id];
      r = {
        id,
        index,
        roundId,
        rng: mulberry32(hashString(`${s.code}:${s.roundCounter}:${id}`)),
        role: "none",
        brain: null,
        percept: new PerceptBuilder(((index % 3) * 100) as number),
        walker: { pos: ps ? ([...ps.pos] as Vec3) : [0, 0, 0], vy: 0, posture: ps?.posture ?? Posture.standing, onGround: true },
        mem: newSteerMemory(),
        yaw: ps?.yaw ?? 0,
        path: [],
        goal: null,
        goalNode: null,
        carrier: false,
        progress: null,
        lastTarget: null,
        failures: new Map(),
        blocked: new Map(),
        inbox: [],
      };
      this.rt.set(id, r);
      if (index === 0) this.claims.clear();
    }
    return r;
  }

  /** One bot step for the tick at `now` (called from RoomEngine.tick after advance and settling). */
  step(now: number): void {
    const s = this.host.state;
    if (!s || s.deleted || !s.round || (s.phase !== "hiding" && s.phase !== "seeking")) return;
    // Freeze without humans (D8): bots stay where they are.
    if (!s.players.some((p) => p.connected && !p.bot)) return;
    const level = this.adapter(s);
    if (!level) return;
    this.ticks++;
    if (!this.planner) this.planner = new Planner(level);
    this.planner.setLevel(level);
    const host = this.host;
    const r = s.round;
    // Room-level wobble window cache, once per tick (D3).
    host.time("percepts", () => {
      this.windows.clear();
      for (const id of r.hiderOrder) {
        const d = r.hiders[id]!.disguise;
        if (d?.flaw && r.hiders[id]!.status === "in") this.windows.set(d.flaw, wobbleWindows(d.flaw, now - BOTS.wobbleCacheBeforeMs, now + BOTS.wobbleCacheAfterMs));
      }
    });
    this.budget.reset();
    host.time("planning", () => this.planner!.step(now));
    const order = [r.seekerId, ...r.hiderOrder].filter((id) => s.players.find((p) => p.id === id)?.bot);
    order.forEach((id, index) => this.stepBot(s, level, id, index, now));
  }

  /** True while the driver submits bot intents (they are outputs, not recorded inputs). */
  inside = false;

  private record(at: number, bot: string, msg: ClientMsg, rt: Runtime): string {
    rt.inbox = [];
    this.inside = true;
    try {
      this.host.handle(at, bot, msg);
    } finally {
      this.inside = false;
    }
    const answer = rt.inbox.find((m) => m.t === "error" || m.t === "correction");
    const result = !answer ? "ok" : answer.t === "error" ? answer.code : `correction:${answer.reason}`;
    this.trace?.push({ at, bot, msg, result });
    return result;
  }

  private stepBot(s: RoomState, level: LevelAdapter, id: string, index: number, now: number): void {
    const host = this.host;
    const rt = this.runtime(s, id, index);
    const role = roleOf(s, id) as SelfRole;
    if (role !== "seeker" && role !== "hider") return;
    const bot = s.players.find((p) => p.id === id)!.bot!;
    const diff: BotDifficultyRow = BOTS.difficulty[bot.difficulty];
    if (rt.role !== role || !rt.brain) {
      rt.role = role;
      rt.brain = role === "seeker" ? new SeekerBrain(level) : new MouseBrain(level);
      rt.path = [];
      rt.goal = null;
    }
    const ps = host.vol.pos[id];
    if (!ps) return;
    // The server's accepted position is the truth (after a correction, a spawn or a catch).
    if (flat(ps.pos, rt.walker.pos) > 0.05 || Math.abs(ps.pos[1] - rt.walker.pos[1]) > 0.05) {
      rt.walker = { pos: [...ps.pos] as Vec3, vy: 0, posture: ps.posture, onGround: true };
      rt.path = [];
    }
    const view = roomView(s, host.vol, id, now);
    const h = s.round!.hiders[id];
    const carrying = host.vol.pieces.some((p) => p.state === "carried" && p.carrier === id);
    const self = {
      role,
      pos: [...rt.walker.pos] as Vec3,
      yaw: rt.yaw,
      posture: rt.walker.posture,
      carrying,
      disguised: h?.disguise?.prop ?? null,
      charges: view.self.charges?.charges ?? 0,
      swingReadyAt: view.self.swingReadyAt,
      heldUntil: view.self.heldUntil,
    };
    // Percept from the bot's own view only.
    const percept = host.time("percepts", (): Percept => {
      rt.percept.setSeekerId(view.seekerId);
      rt.percept.update({
        now,
        self,
        players: viewPlayers(s, host.vol, id, now),
        cheese: viewCheese(s, host.vol, id),
        selfId: id,
        map: host.map,
        level,
        budget: this.budget,
        windows: this.windows,
        difficulty: diff,
      });
      const obs = rt.percept.observations(now, diff.reactionMs);
      return {
        now,
        phase: s.phase,
        phaseEndsAt: s.phaseEndsAt,
        hidersLeft: view.hidersLeft,
        delivered: view.delivered,
        self,
        observations: obs.filter((o) => o.kind !== "cheese"),
        events: rt.percept.takeEvents(),
        cheese: obs.filter((o) => o.kind === "cheese").map((o) => {
          const c = viewCheese(s, host.vol, id).find((x) => x.pos && flat(x.pos, o.pos) < 0.05 && Math.abs(x.pos[1] - o.pos[1]) < 0.05);
          return { id: c?.id ?? "", pos: o.pos };
        }).filter((c) => c.id),
      };
    });
    const ctx: BrainContext = { difficulty: diff, rng: rt.rng, claims: this.claims, botId: id };
    const out = host.time("brains", () => rt.brain!.think(percept, ctx));

    host.time("intents", () => {
      // Movement (not while frozen or held).
      const frozen = role === "seeker" && s.phase === "hiding";
      const held = (host.vol.heldUntil[id] ?? 0) > now;
      if (!frozen && !held) this.walk(level, rt, out.goal, out.crouch, !!out.carrier || carrying, !!self.disguised, role === "seeker" ? "seeker" : "mouse", now);
      if (out.face !== undefined && (!out.goal || flat(out.goal, rt.walker.pos) < 0.3)) rt.yaw = out.face;
      const moveMsg: ClientMsg = { v: 1, t: "move", p: [rt.walker.pos[0], rt.walker.pos[1], rt.walker.pos[2]], yaw: rt.yaw, pitch: 0, posture: rt.walker.posture };
      const res = this.record(now, id, moveMsg, rt);
      if (res.startsWith("correction")) {
        const p2 = host.vol.pos[id]!;
        rt.walker = { pos: [...p2.pos] as Vec3, vy: 0, posture: p2.posture, onGround: true };
        rt.path = [];
      }
      for (const a of out.actions) {
        const msg = { v: 1, ...a } as ClientMsg & BotAction;
        const result = this.record(now, id, msg, rt);
        if (result !== "ok") rt.brain!.onRejected(a.t, result);
      }
    });
  }

  /** Path following with the shared controller, three 1/30 s substeps per 100 ms tick. */
  private walk(level: LevelAdapter, rt: Runtime, goal: Vec3 | null, crouchAtGoal: boolean, carrier: boolean, disguised: boolean, body: Body, now: number): void {
    const map = this.host.map;
    const dims = disguised ? DISGUISED_DIMS : dimsOf(body);
    for (const [k, until] of rt.blocked) if (now >= until) rt.blocked.delete(k);
    // (Re)plan when the goal moved to another node.
    if (goal) {
      const goalNode = level.nearestNode(goal, body)?.id ?? null;
      if (goalNode !== rt.goalNode || carrier !== rt.carrier || (!rt.path.length && rt.goal && flat(rt.goal, goal) > 0.3)) {
        rt.goalNode = goalNode;
        rt.carrier = carrier;
        rt.path = [];
        const start = level.nearestNode(rt.walker.pos, body)?.id;
        if (start && goalNode && start !== goalNode) this.planner!.request({ bot: rt.id, start, goal: goalNode, body, carrier, blocked: new Set(rt.blocked.keys()) });
      }
      rt.goal = goal;
    } else {
      rt.goal = null;
      rt.goalNode = null;
      rt.path = [];
    }
    const solved = this.planner!.take(rt.id);
    if (solved && solved.req.goal === rt.goalNode) {
      rt.path = solved.result.ok ? [...solved.result.moves] : [];
      // Skip a first move back to a node we are already past (we start near the start node).
      rt.progress = null;
    }
    const waiting = this.planner!.pending(rt.id);
    for (let i = 0; i < 3; i++) {
      let target: Vec3 | null = null;
      let move: Move = "walk";
      let key = "goal";
      const next = rt.path[0];
      if (next) {
        target = level.nodes.get(next.to)!.pos;
        move = next.move;
        key = moveKey(next);
        if (arrived(rt.walker, target)) {
          rt.path.shift();
          rt.failures.delete(key);
          rt.progress = null;
          continue;
        }
      } else if (rt.goal && !waiting) {
        target = rt.goal;
        move = rt.goal[1] > rt.walker.pos[1] + 0.28 ? "jump" : "walk";
      }
      // In the air, keep steering at the last target (never crouch or stop mid-jump).
      if (!rt.walker.onGround && rt.lastTarget && (!target || waiting)) {
        target = rt.lastTarget.pos;
        move = rt.lastTarget.move;
      }
      if (target) rt.lastTarget = { pos: target, move };
      const atGoal = !target || (rt.walker.onGround && rt.goal && !next && flat(rt.goal, rt.walker.pos) < 0.12 && Math.abs(rt.goal[1] - rt.walker.pos[1]) < 0.2);
      if (atGoal) {
        // Stand (or crouch) still.
        const r = steerStep(map, dims, rt.walker, rt.walker.pos, { move: crouchAtGoal ? "crouch" : "walk" }, rt.mem, STEP_DT);
        rt.walker = r.state;
        continue;
      }
      // Crouch for the last metre only on the level of the goal (a crouched body cannot jump).
      const effMove: Move = crouchAtGoal && !next && flat(target!, rt.walker.pos) < 1 && target![1] <= rt.walker.pos[1] + 0.1 ? "crouch" : move;
      const r = steerStep(map, dims, rt.walker, target!, { move: effMove, carrier, ...(disguised ? { speedFactor: 0.4 / 1 } : {}) }, rt.mem, STEP_DT);
      const dx = r.state.pos[0] - rt.walker.pos[0];
      const dz = r.state.pos[2] - rt.walker.pos[2];
      if (Math.hypot(dx, dz) > 0.005) rt.yaw = Math.atan2(-dx, -dz);
      rt.walker = r.state;
      // Stuck handling: no progress for 1.5 s, replan; 3 failures on a move block it for 10 s.
      const d = flat(target!, rt.walker.pos) + Math.abs(target![1] - rt.walker.pos[1]);
      if (!rt.walker.onGround) continue; // a jump in progress is progress
      if (!rt.progress || rt.progress.target !== key) rt.progress = { target: key, best: d, at: now };
      else if (d < rt.progress.best - 0.1) rt.progress = { target: key, best: d, at: now };
      else if (now - rt.progress.at > BOTS.stuckMs) {
        const n = (rt.failures.get(key) ?? 0) + 1;
        rt.failures.set(key, n);
        if (n >= BOTS.stuckFailures && next) rt.blocked.set(key, now + BOTS.blockedMoveMs);
        rt.progress = null;
        rt.path = [];
        rt.goalNode = null; // forces a replan from the nearest node next tick
        break;
      }
    }
  }

  /** Debug view of a bot (tests and the dev endpoint). */
  debug(id: string): { role: SelfRole; mode: string; path: string[]; pos: Vec3 } | null {
    const r = this.rt.get(id);
    if (!r) return null;
    const mode = r.brain instanceof MouseBrain ? r.brain.mode : r.brain instanceof SeekerBrain ? r.brain.state : "none";
    return { role: r.role, mode, path: r.path.map((m) => m.to), pos: r.walker.pos };
  }

  get planned(): { solved: number; expansions: number } {
    return { solved: this.planner?.solved ?? 0, expansions: this.planner?.expansions ?? 0 };
  }
}
