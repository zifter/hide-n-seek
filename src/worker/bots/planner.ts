// Bounded path planning (add-solo-bots D5): A* on the nav graph with a node-expansion cap, at most
// 3 requests per tick for all bots together (round-robin queue), results cached per (start, goal,
// body, carrier) for 2 s.
import { BOTS } from "../../shared/constants";
import type { LevelAdapter } from "../../shared/level/adapter";
import type { Body, NavMove } from "../../shared/level/types";

export interface PathRequest {
  bot: string;
  start: string;
  goal: string;
  body: Body;
  carrier: boolean;
  /** Moves this bot has blocked (stuck handling), as "from>to". */
  blocked: ReadonlySet<string>;
}

export type PathResult = { ok: true; moves: NavMove[]; expansions: number } | { ok: false; expansions: number };

export const moveKey = (m: Pick<NavMove, "from" | "to">) => `${m.from}>${m.to}`;

export function astar(level: LevelAdapter, req: Omit<PathRequest, "bot">, cap: number = BOTS.astarExpansions): PathResult {
  const goal = level.nodes.get(req.goal);
  if (!goal || !level.nodes.has(req.start)) return { ok: false, expansions: 0 };
  const h = (id: string) => {
    const n = level.nodes.get(id)!;
    return Math.hypot(n.pos[0] - goal.pos[0], n.pos[1] - goal.pos[1], n.pos[2] - goal.pos[2]) / 3;
  };
  const g = new Map<string, number>([[req.start, 0]]);
  const came = new Map<string, NavMove>();
  const open: { id: string; f: number }[] = [{ id: req.start, f: h(req.start) }];
  const closed = new Set<string>();
  let expansions = 0;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[bi]!.f || (open[i]!.f === open[bi]!.f && open[i]!.id < open[bi]!.id)) bi = i;
    const { id } = open.splice(bi, 1)[0]!;
    if (closed.has(id)) continue;
    if (id === req.goal) {
      const moves: NavMove[] = [];
      for (let cur = id; cur !== req.start; ) {
        const m = came.get(cur)!;
        moves.unshift(m);
        cur = m.from;
      }
      return { ok: true, moves, expansions };
    }
    closed.add(id);
    if (++expansions > cap) return { ok: false, expansions };
    const from = level.nodes.get(id)!;
    for (const m of level.movesFrom(id, req.body, req.carrier)) {
      if (req.blocked.has(moveKey(m)) || closed.has(m.to)) continue;
      const to = level.nodes.get(m.to)!;
      // Seconds, roughly: walking 3 m/s, crouching and jumps cost more.
      const len = Math.hypot(to.pos[0] - from.pos[0], to.pos[2] - from.pos[2]) + Math.abs(to.pos[1] - from.pos[1]);
      const cost = len / (m.move === "crouch" ? 1.6 : 3) + (m.move === "jump" ? 0.4 : 0);
      const ng = g.get(id)! + cost;
      if (ng < (g.get(m.to) ?? Infinity)) {
        g.set(m.to, ng);
        came.set(m.to, m);
        open.push({ id: m.to, f: ng + h(m.to) });
      }
    }
  }
  return { ok: false, expansions };
}

export class Planner {
  private queue: PathRequest[] = [];
  private cache = new Map<string, { at: number; result: PathResult }>();
  private results = new Map<string, { req: PathRequest; result: PathResult }>();
  expansions = 0;
  solved = 0;

  constructor(private level: LevelAdapter) {}

  setLevel(level: LevelAdapter): void {
    if (level !== this.level) {
      this.level = level;
      this.cache.clear();
    }
  }

  /** Queues a request (one per bot; a newer request replaces the bot's older one). */
  request(req: PathRequest): void {
    this.queue = this.queue.filter((q) => q.bot !== req.bot);
    this.queue.push(req);
  }

  pending(bot: string): boolean {
    return this.queue.some((q) => q.bot === bot);
  }

  /** Solves up to 3 queued requests (FIFO = round-robin over bots). */
  step(now: number): void {
    for (let i = 0; i < BOTS.pathRequestsPerTick && this.queue.length; i++) {
      const req = this.queue.shift()!;
      const key = `${req.start}|${req.goal}|${req.body}|${req.carrier}`;
      const cached = req.blocked.size === 0 ? this.cache.get(key) : undefined;
      let result: PathResult;
      if (cached && now - cached.at < BOTS.pathCacheMs) result = cached.result;
      else {
        result = astar(this.level, req);
        this.expansions += result.expansions;
        this.solved++;
        if (req.blocked.size === 0) this.cache.set(key, { at: now, result });
      }
      this.results.set(req.bot, { req, result });
    }
    for (const [k, v] of this.cache) if (now - v.at >= BOTS.pathCacheMs) this.cache.delete(k);
  }

  /** The bot's solved request, if any (consumed). */
  take(bot: string): { req: PathRequest; result: PathResult } | null {
    const r = this.results.get(bot) ?? null;
    this.results.delete(bot);
    return r;
  }

  reset(): void {
    this.queue = [];
    this.results.clear();
    this.cache.clear();
  }
}
