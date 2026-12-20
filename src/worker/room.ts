import { DurableObject } from "cloudflare:workers";
import { nextAlarmAt } from "../shared/advance";
import { LIMITS, ROUND, type Posture } from "../shared/constants";
import type { Vec3 } from "../shared/map";
import { DEFAULT_LEVEL, LEVELS } from "../shared/level/levels";
import { checkBotLevel } from "./bot-level";
import { CLOSE, parseClientMsg, type ServerMsg } from "../shared/protocol";
import { isActive, type RoomState } from "../shared/state";
import type { Checkpoint } from "../shared/volatile";
import { RoomEngine, type CreateOptions, type Out } from "./engine";
import type { Env } from "./env";

/** Per-socket data that survives hibernation (design D4). */
export interface Attachment {
  playerId: string | null;
  epoch: number;
  pos?: Vec3;
  at?: number;
  yaw?: number;
  posture?: Posture;
}

export interface RoomTimings {
  ticks: number;
  tickMedianMs: number;
  tickP99Ms: number;
  /** Whole onTick (engine + commit + sends) and socket message handling. */
  onTick: { count: number; medianMs: number; p99Ms: number; totalMs: number };
  messages: { count: number; medianMs: number; p99Ms: number; totalMs: number };
  stages: Record<string, { totalMs: number; count: number; maxMs: number; avgMs: number }>;
  bots: number;
  writes: Record<string, number>;
  planner: { solved: number; expansions: number };
}

/** Clock used by every Room; DO tests replace `clock.now` to drive deadlines. */
export const clock = { now: (): number => Date.now() };

const STATE_KEY = "state";
const CKPT_KEY = "ckpt";

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(bytes = 18): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Room Durable Object: one per room code. The RoomEngine owns the game logic; this class owns
 * storage (write only on change), the single guarded alarm (D2), the snapshot loop (D3),
 * in-memory timers, checkpoints, hibernation and restart (D4), and sockets.
 */
export class Room extends DurableObject<Env> {
  engine = new RoomEngine({ defaultLevel: DEFAULT_LEVEL, devLevels: false, levelReady: () => false });
  now(): number {
    return clock.now();
  }
  armedAt: number | null = null;
  private lastWritten = "";
  private lastCkptAt = -Infinity;
  private loop: ReturnType<typeof setInterval> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private timerAt: number | null = null;
  private rate = new Map<WebSocket, { start: number; count: number }>();
  private lastAttach = new Map<string, number>();
  /** Storage write counter by key (tests and diagnostics). */
  writes: Record<string, number> = {};

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Bot messages and the solo setup work only with the flag on (add-solo-bots 6.1) and on a level
    // that passed the bot contract; until that check has run for this room's level, bots are off.
    this.engine.botsEnabled = false;
    void ctx.blockConcurrencyWhile(() => this.load());
  }

  private async load(): Promise<void> {
    const now = this.now();
    this.armedAt = await this.ctx.storage.getAlarm();
    const state = await this.ctx.storage.get<RoomState>(STATE_KEY);
    if (!state) return;
    const ckpt = (await this.ctx.storage.get<Checkpoint>(CKPT_KEY)) ?? null;
    this.lastWritten = JSON.stringify(state);
    const live = new Map<string, { epoch: number; pos?: Vec3; at?: number; yaw?: number; posture?: Posture }>();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (a?.playerId) live.set(a.playerId, { epoch: a.epoch, ...(a.pos ? { pos: a.pos, at: a.at ?? 0, yaw: a.yaw ?? 0, posture: a.posture ?? 0 } : {}) });
    }
    // The bot gate first: wake may end a round (a cold abort, a deadline crossed while the object
    // slept), and a round end removes every bot while bots are off. A room stored without a level
    // adopts the default house (at the round end wake may cause, or just below); the gate covers
    // every level the room may play (add-map-choice D2).
    await this.gateBots();
    this.engine.wake(structuredClone(state), ckpt, live, now);
    // A room stored before default-grandma-house has no level: it adopts the house now (a running
    // round ends as interrupted first), written at the commit below.
    this.engine.adoptDefaultLevel(now);
    if (ckpt && this.engine.state?.round && ckpt.roundId === this.engine.state.round.id) this.lastCkptAt = ckpt.at;
    await this.commit(now);
  }

  /**
   * Bots run only when the Worker allows them (BOTS_ENABLED), and only on levels that pass the bot
   * contract (stamp, source binding and structural checks), checked at creation and at every load
   * for every level the room may choose (D4; add-map-choice D2: a round with bots resolves only to
   * a ready map). A development Worker (DEV) may also choose private levels.
   */
  private async gateBots(): Promise<void> {
    const dev = this.env.DEV === "1" || this.env.DEV === "true";
    const ids = Object.keys(LEVELS).filter((id) => LEVELS[id]!.public || dev);
    const on = this.env.BOTS_ENABLED === "1";
    const ready = new Set<string>();
    if (on) for (const id of ids) if ((await checkBotLevel(id)).ok) ready.add(id);
    this.engine.devLevels = dev;
    this.engine.levelReady = (id) => ready.has(id);
    this.engine.botsEnabled = on && ready.size > 0;
  }

  // ---- RPC (called by the Worker) ---------------------------------------------------------------

  async create(code: string, ticket: string, opts: CreateOptions = {}): Promise<boolean> {
    const now = this.now();
    const ok = this.engine.create(code, now, await sha256(ticket), opts);
    if (ok) await this.gateBots();
    await this.commit(now);
    return ok;
  }

  /** Tick timings (dev endpoint and tests; add-solo-bots 1.5). */
  async timings(): Promise<RoomTimings> {
    const e = this.engine;
    const pct = (a: number[], f: number) => {
      const s2 = [...a].sort((x, y) => x - y);
      return s2.length ? s2[Math.min(s2.length - 1, Math.floor(s2.length * f))]! : 0;
    };
    const sorted = [...e.tickMs].sort((a, b) => a - b);
    const q = (f: number) => pct(sorted, f);
    return {
      ticks: sorted.length,
      tickMedianMs: q(0.5),
      tickP99Ms: q(0.99),
      // Counts and totals are cumulative; percentiles come from the last 10,000 samples.
      onTick: { count: this.onTickStats.count, totalMs: this.onTickStats.totalMs, medianMs: pct(this.onTickMs, 0.5), p99Ms: pct(this.onTickMs, 0.99) },
      messages: { count: this.messageStats.count, totalMs: this.messageStats.totalMs, medianMs: pct(this.messageMs, 0.5), p99Ms: pct(this.messageMs, 0.99) },
      stages: Object.fromEntries([...e.timings].map(([k, v]) => [k, { ...v, avgMs: v.count ? v.totalMs / v.count : 0 }])),
      bots: e.state?.players.filter((p) => p.bot).length ?? 0,
      writes: { ...this.writes },
      planner: e.bots.planned,
    };
  }

  /** Per-bot state for the dev debug overlay (paths, percepts, brain state; DEV_TOOLS only). */
  async botDebug(): Promise<{ at: number; bots: { id: string; name: string; role: string; mode: string; pos: Vec3; goal: Vec3 | null; path: Vec3[]; seen: { kind: string; pos: Vec3 }[] }[] }> {
    const e = this.engine;
    const s = e.state;
    const nodes = new Map<string, Vec3>();
    const out = [];
    for (const p of s?.players.filter((x) => x.bot) ?? []) {
      const d = e.bots.debug(p.id);
      if (!d) continue;
      for (const m of d.moves) if (!nodes.has(m.to)) nodes.set(m.to, e.bots.nodePos(m.to) ?? [0, 0, 0]);
      out.push({ id: p.id, name: p.name, role: d.role, mode: d.mode, pos: d.pos, goal: d.goal, path: d.moves.map((m) => nodes.get(m.to)!), seen: d.seen.map((o) => ({ kind: o.kind, pos: o.pos })) });
    }
    return { at: this.now(), bots: out };
  }

  async lookup(): Promise<{ exists: boolean; phase: string | null; playerCount: number; takenColors: number[]; level?: string }> {
    const now = this.now();
    const r = this.engine.lookup(now);
    await this.commit(now);
    return r;
  }

  // ---- WebSocket ---------------------------------------------------------------------------------

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, epoch: 0 } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const t0 = performance.now();
    try {
      await this.onMessage(ws, data);
    } finally {
      const ms = performance.now() - t0;
      this.messageStats.count++;
      this.messageStats.totalMs += ms;
      this.messageMs.push(ms);
      if (this.messageMs.length > 10_000) this.messageMs.splice(0, this.messageMs.length - 10_000);
    }
  }

  private async onMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const now = this.now();
    if (!this.allowRate(ws, now)) {
      ws.close(CLOSE.rateLimit, "rate limit");
      this.rate.delete(ws);
      return;
    }
    const parsed = parseClientMsg(typeof data === "string" ? data : null);
    if (!parsed.ok) {
      if (parsed.error === "version") ws.close(CLOSE.badVersion, "reload");
      return;
    }
    const msg = parsed.msg;
    const att = (ws.deserializeAttachment() as Attachment | null) ?? { playerId: null, epoch: 0 };

    if (!att.playerId) {
      if (msg.t === "join") {
        const token = randomToken();
        const [tokenHash, ticketHash] = await Promise.all([sha256(token), msg.ticket ? sha256(msg.ticket) : Promise.resolve(null)]);
        const res = this.engine.join(this.now(), msg, tokenHash, ticketHash);
        if (!res.ok) {
          this.sendRaw(ws, { v: 2, t: "error", code: res.code, ...(res.params ? { params: res.params } : {}) });
        } else {
          ws.serializeAttachment({ playerId: res.playerId, epoch: res.epoch } satisfies Attachment);
          for (const o of this.engine.out) if ("to" in o && o.to === res.playerId && o.msg.t === "welcome") o.msg.you.token = token;
        }
      } else if (msg.t === "rejoin") {
        const res = this.engine.rejoin(this.now(), await sha256(msg.token), msg.features);
        if (!res.ok) this.sendRaw(ws, { v: 2, t: "error", code: res.code, ...(res.params ? { params: res.params } : {}) });
        else ws.serializeAttachment({ playerId: res.playerId, epoch: res.epoch } satisfies Attachment);
      }
      await this.commit(this.now());
      return;
    }

    const player = this.engine.state?.players.find((p) => p.id === att.playerId);
    if (!player || player.epoch !== att.epoch) return; // fenced: stale socket
    if (msg.t === "join" || msg.t === "rejoin") return;
    this.engine.handle(now, att.playerId, msg);
    if (msg.t === "move") this.maybeAttach(ws, att, now);
    await this.commit(now);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.onSocketGone(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.onSocketGone(ws);
  }

  private async onSocketGone(ws: WebSocket): Promise<void> {
    this.rate.delete(ws);
    const att = ws.deserializeAttachment() as Attachment | null;
    const now = this.now();
    if (att?.playerId) this.engine.disconnect(now, att.playerId, att.epoch);
    else this.engine.advance(now);
    await this.commit(now);
  }

  override async alarm(): Promise<void> {
    this.armedAt = null; // a fired alarm is consumed by the platform
    const now = this.now();
    this.engine.alarm(now);
    await this.commit(now);
  }

  // ---- Loop and timers ---------------------------------------------------------------------------------

  /** One snapshot loop at most (design D3). */
  ensureLoop(): void {
    if (this.loop) return;
    this.loop = setInterval(() => void this.onTick(), ROUND.snapshotIntervalMs);
  }

  stopLoop(): void {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  get loopRunning(): boolean {
    return this.loop !== null;
  }

  async onTick(): Promise<void> {
    const t0 = performance.now();
    const now = this.now();
    this.engine.tick(now);
    await this.commit(now);
    // The whole tick as the platform runs it: engine, storage, alarm and every socket send.
    const ms = performance.now() - t0;
    this.onTickStats.count++;
    this.onTickStats.totalMs += ms;
    this.onTickMs.push(ms);
    if (this.onTickMs.length > 10_000) this.onTickMs.splice(0, this.onTickMs.length - 10_000);
  }

  /** Whole onTick durations (ms) and socket message handling durations (instrumentation). */
  onTickMs: number[] = [];
  messageMs: number[] = [];
  /** Cumulative counters (never truncated). */
  onTickStats = { count: 0, totalMs: 0 };
  messageStats = { count: 0, totalMs: 0 };

  /** Clears the instrumentation (benchmarks). */
  resetInstrumentation(): void {
    this.onTickMs = [];
    this.messageMs = [];
    this.onTickStats = { count: 0, totalMs: 0 };
    this.messageStats = { count: 0, totalMs: 0 };
  }

  private armTimer(now: number): void {
    const at = this.engine.nextTimerAt();
    if (at === null) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.timerAt = null;
      return;
    }
    if (this.timer && this.timerAt === at) return;
    if (this.timer) clearTimeout(this.timer);
    this.timerAt = at;
    this.timer = setTimeout(() => void this.onTimer(), Math.max(0, at - now));
  }

  async onTimer(): Promise<void> {
    this.timer = null;
    this.timerAt = null;
    const now = this.now();
    this.engine.runTimers(now);
    await this.commit(now);
  }

  // ---- Commit: persist on change, guard the alarm, flush messages ------------------------------------------

  async commit(now: number): Promise<void> {
    const s = this.engine.state;
    if (!s) {
      this.flush(this.engine.drain());
      return;
    }
    if (s.deleted) {
      this.stopLoop();
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.flush(this.engine.drain());
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE.roomGone, "room gone");
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.armedAt = null;
      this.lastWritten = "";
      this.engine.state = null;
      return;
    }
    const json = JSON.stringify(s);
    if (json !== this.lastWritten) {
      await this.put(STATE_KEY, s);
      this.lastWritten = json;
      this.engine.broadcastRoom(now);
    }
    // The 10 Hz loop and checkpoints run only while a human is connected. In the last human's
    // grace nothing moves (bots freeze, nobody receives snapshots); the alarm still applies the
    // deadlines, and a pending phase-change checkpoint is written when a human is back.
    const humanConnected = s.players.some((p) => p.connected && !p.bot);
    if (isActive(s.phase) && s.round && humanConnected) {
      if (this.engine.checkpointNow || now - this.lastCkptAt >= ROUND.checkpointMs) {
        this.engine.checkpointNow = false;
        this.lastCkptAt = now;
        await this.put(CKPT_KEY, this.engine.checkpoint(now));
      }
      this.ensureLoop();
    } else {
      this.stopLoop();
    }
    const next = nextAlarmAt(s);
    if (next !== this.armedAt) {
      if (next === null) await this.ctx.storage.deleteAlarm();
      else await this.ctx.storage.setAlarm(next);
      this.writes.alarm = (this.writes.alarm ?? 0) + 1;
      this.armedAt = next;
    }
    this.armTimer(now);
    this.flush(this.engine.drain());
  }

  private async put(key: string, value: unknown): Promise<void> {
    this.writes[key] = (this.writes[key] ?? 0) + 1;
    await this.ctx.storage.put(key, value);
  }

  private flush(out: Out[]): void {
    if (!out.length) return;
    const sockets = new Map<string, WebSocket>();
    const all = this.ctx.getWebSockets();
    const cur = this.engine.state;
    for (const ws of all) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (!a?.playerId) continue;
      const p = cur?.players.find((x) => x.id === a.playerId);
      if (p && p.epoch === a.epoch) sockets.set(a.playerId, ws);
    }
    for (const o of out) {
      if ("close" in o) {
        for (const ws of all) {
          const a = ws.deserializeAttachment() as Attachment | null;
          if (a?.playerId === o.close && a.epoch === o.epoch) {
            try {
              ws.close(o.code, o.reason);
            } catch {
              // already closed
            }
          }
        }
        continue;
      }
      const ws = sockets.get(o.to);
      if (ws) this.sendRaw(ws, o.msg);
    }
  }

  private sendRaw(ws: WebSocket, msg: ServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // socket closing
    }
  }

  private allowRate(ws: WebSocket, now: number): boolean {
    const r = this.rate.get(ws);
    if (!r || now - r.start >= 1000) {
      this.rate.set(ws, { start: now, count: 1 });
      return true;
    }
    r.count++;
    return r.count <= LIMITS.messagesPerSecond;
  }

  /** Attachment position updates at most once per second per player (memory only, D4). */
  private maybeAttach(ws: WebSocket, att: Attachment, now: number): void {
    const id = att.playerId!;
    const last = this.lastAttach.get(id) ?? 0;
    if (now - last < ROUND.attachmentIntervalMs) return;
    const ps = this.engine.vol.pos[id];
    if (!ps || ps.at !== now) return;
    this.lastAttach.set(id, now);
    ws.serializeAttachment({ ...att, pos: ps.pos, at: ps.at, yaw: ps.yaw, posture: ps.posture } satisfies Attachment);
  }
}
