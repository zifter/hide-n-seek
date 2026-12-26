// One room = one Durable Object (rebuild-on-babylon D7, specs game-rooms and realtime-sync). It owns
// the WebSockets (Hibernation API), the clock and storage; the rules live in RoomEngine. During a
// round a 50 ms loop applies deadlines, runs bots and sends 10 snapshots a second; between rounds
// the object sleeps and an alarm wakes it for the next deadline.
import { DurableObject } from "cloudflare:workers";
import { MESSAGE_RATE_LIMIT, PROTOCOL_VERSION, ROUND } from "../shared/constants";
import { MAPS } from "../shared/maps/active";
import { CLOSE, parseClientMsg, type RoomChoice, type ServerMsg, type SoloSettings } from "../shared/protocol";
import { BotDriver } from "./bots/driver";
import { RoomEngine, type EngineOptions } from "./engine";
import type { Env } from "./env";

interface Attachment {
  conn: string;
  /** The player this socket joined as; a socket joins once. */
  pid?: string;
  /** The protocol version it joined with. */
  v?: number;
}

const STATE_KEY = "state";
const LOOP_MS = 50;

export function randomToken(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export class Room extends DurableObject<Env> {
  engine: RoomEngine | null = null;
  readonly bots = new BotDriver();
  private loop: ReturnType<typeof setInterval> | null = null;
  private lastSnapAt = 0;
  private rate = new Map<string, { second: number; count: number }>();
  /** The alarm as last set (undefined: not known yet). Avoids storage calls when it does not change. */
  private alarmAt: number | null | undefined = undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const json = await ctx.storage.get<string>(STATE_KEY);
      if (!json) return;
      const live = new Set(ctx.getWebSockets().map((ws) => (ws.deserializeAttachment() as Attachment | null)?.conn ?? ""));
      this.engine = RoomEngine.restore(json, MAPS, Date.now(), live, this.opts());
      await this.flush(Date.now());
    });
  }

  private opts(): EngineOptions {
    return { botsEnabled: this.env.BOTS_ENABLED === "1", loadWaitMs: ROUND.loadWaitMs };
  }

  // ---- RPC from the Worker -------------------------------------------------------------------

  /** Creates the room if the code is free. Returns false if a live room already has it. */
  async create(code: string, ticket: string, solo: SoloSettings | null, choice: RoomChoice = {}): Promise<boolean> {
    if (this.engine && !this.engine.expired) return false;
    this.engine = RoomEngine.create(code, ticket, Date.now(), MAPS, solo, this.opts());
    this.engine.choose(choice);
    this.engine.dirty = true;
    await this.flush(Date.now());
    return true;
  }

  async lookup(): Promise<{ exists: boolean; phase: string | null; playerCount: number; takenColors: number[] }> {
    const now = Date.now();
    if (this.engine) {
      this.engine.advance(now);
      await this.flush(now);
    }
    if (!this.engine || this.engine.expired) return { exists: false, phase: null, playerCount: 0, takenColors: [] };
    return this.engine.lookup();
  }

  // ---- WebSockets ----------------------------------------------------------------------------

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const pair = new WebSocketPair();
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ conn: randomToken() } satisfies Attachment);
    if (!this.engine || this.engine.expired) server.close(CLOSE.roomGone, "room_gone");
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const att = ws.deserializeAttachment() as Attachment;
    const now = Date.now();
    if (!this.allow(att.conn, now)) {
      ws.close(CLOSE.rateLimited, "rate_limited");
      return;
    }
    const engine = this.engine;
    if (!engine || engine.expired) {
      ws.close(CLOSE.roomGone, "room_gone");
      return;
    }
    const msg = typeof data === "string" ? parseClientMsg(data) : null;
    if (!msg) return;
    if (att.pid && att.v !== PROTOCOL_VERSION) {
      // Joined with an older client (also across a restart): reload before anything is applied.
      ws.close(CLOSE.reload, "reload");
      return;
    }
    if (msg.t === "join") {
      // A socket joins once; after a refused join it may try again.
      if (att.pid) return;
      const res = engine.join(att.conn, msg, now);
      if (res.ok) ws.serializeAttachment({ conn: att.conn, pid: res.playerId, v: msg.v } satisfies Attachment);
    } else {
      // Only the player's current connection counts (spec realtime-sync, stale connections fenced).
      const p = att.pid ? engine.player(att.pid) : undefined;
      if (!p || p.conn !== att.conn) return;
      engine.message(p.id, msg, now);
    }
    await this.flush(now);
  }

  override async webSocketClose(ws: WebSocket, code?: number): Promise<void> {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (!att || !this.engine) return;
    const now = Date.now();
    this.rate.delete(att.conn);
    this.engine.disconnect(att.conn, now, code === CLOSE.left);
    await this.flush(now);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    this.alarmAt = null;
    if (!this.engine) return;
    this.engine.advance(now);
    await this.flush(now);
  }

  /** One step of the round loop (also called by tests with their own clock). */
  async tick(now = Date.now()): Promise<void> {
    const e = this.engine;
    if (!e) return;
    e.advance(now);
    this.bots.tick(e, now);
    if (e.inRound() && now - this.lastSnapAt >= ROUND.snapshotIntervalMs) {
      this.lastSnapAt = now;
      e.shown.note(e.hidersInPlay(), now);
      for (const p of e.players) {
        if (p.bot || !p.conn) continue;
        e.out.push({ to: [p.conn], msg: { t: "snap", now, states: e.statesFor(p) } });
      }
    }
    if (e.inRound() && now - e.state.checkpointAt >= ROUND.checkpointMs) {
      e.state.checkpointAt = now;
      e.dirty = true;
    }
    await this.flush(now);
  }

  // ---- Plumbing ------------------------------------------------------------------------------

  private allow(conn: string, now: number): boolean {
    const second = Math.floor(now / 1000);
    const r = this.rate.get(conn);
    if (!r || r.second !== second) {
      this.rate.set(conn, { second, count: 1 });
      return true;
    }
    r.count++;
    return r.count <= MESSAGE_RATE_LIMIT;
  }

  private sockets(): Map<string, WebSocket> {
    const map = new Map<string, WebSocket>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att) map.set(att.conn, ws);
    }
    return map;
  }

  /** Sends the outbox, persists, schedules the alarm and runs the round loop while a round is on. */
  private async flush(_now: number): Promise<void> {
    const e = this.engine;
    if (!e) return;
    const out = e.out;
    e.out = [];
    if (out.length) {
      const socks = this.sockets();
      const encoded = new Map<ServerMsg, string>();
      const send = (conn: string, msg: ServerMsg) => {
        const ws = socks.get(conn);
        if (!ws) return;
        let s = encoded.get(msg);
        if (!s) encoded.set(msg, (s = JSON.stringify(msg)));
        try {
          ws.send(s);
        } catch {
          // closed meanwhile
        }
      };
      const humans = () => e.players.filter((p) => !p.bot && p.conn).map((p) => p.conn!);
      for (const o of out) {
        if ("close" in o) {
          try {
            socks.get(o.close)?.close(o.code, o.reason);
          } catch {
            // already closed
          }
          continue;
        }
        for (const conn of o.to === "all" ? humans() : o.to) send(conn, o.msg);
      }
    }
    if (e.expired) {
      this.stopLoop();
      this.engine = null;
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE.roomGone, "room_gone");
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.alarmAt = null;
      return;
    }
    if (e.dirty) {
      e.dirty = false;
      await this.ctx.storage.put(STATE_KEY, e.serialize());
    }
    const next = e.nextDeadline();
    if (this.alarmAt === undefined) this.alarmAt = await this.ctx.storage.getAlarm();
    if (next !== this.alarmAt) {
      if (next === null) await this.ctx.storage.deleteAlarm();
      else await this.ctx.storage.setAlarm(next);
      this.alarmAt = next;
    }
    if (e.inRound()) this.startLoop();
    else this.stopLoop();
  }

  private startLoop(): void {
    if (this.loop) return;
    this.loop = setInterval(() => void this.tick(), LOOP_MS);
  }

  private stopLoop(): void {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }
}
