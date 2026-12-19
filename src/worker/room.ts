import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";
import { encodePlayer, parseSliceClientMsg, type Posture, type SliceServerMsg } from "../shared/slice";

interface Attachment {
  id: string;
  name: string;
}

interface Live {
  p: [number, number, number];
  yaw: number;
  posture: Posture;
}

/**
 * Room Durable Object. Early vertical slice: accepts sockets via the Hibernation API and relays
 * 10 Hz snapshots while anyone is connected.
 */
export class Room extends DurableObject<Env> {
  private live = new Map<string, Live>();
  private loop: ReturnType<typeof setInterval> | null = null;

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const msg = parseSliceClientMsg(typeof data === "string" ? data : null);
    if (!msg) return;
    if (msg.t === "join") {
      const id = crypto.randomUUID().slice(0, 8);
      ws.serializeAttachment({ id, name: msg.name || "?" } satisfies Attachment);
      this.live.set(id, { p: [0, 0, 0], yaw: 0, posture: 0 });
      this.send(ws, { v: 1, t: "welcome", id, names: this.names() });
      this.broadcast({ v: 1, t: "names", names: this.names() });
      this.ensureLoop();
      return;
    }
    const att = ws.deserializeAttachment() as Attachment | null;
    if (!att) return;
    if (msg.t === "move") {
      this.live.set(att.id, { p: msg.p, yaw: msg.yaw, posture: msg.posture });
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (att) this.live.delete(att.id);
    this.broadcast({ v: 1, t: "names", names: this.names() });
    if (this.ctx.getWebSockets().length <= 1) this.stopLoop();
  }

  private names(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att) out[att.id] = att.name;
    }
    return out;
  }

  private ensureLoop() {
    if (this.loop) return;
    this.loop = setInterval(() => this.tick(), 100);
  }

  private stopLoop() {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  private tick() {
    const players = [...this.live.entries()].map(([id, s]) => encodePlayer(id, s.p, s.yaw, s.posture));
    this.broadcast({ v: 1, t: "snapshot", at: Date.now(), players });
  }

  private send(ws: WebSocket, msg: SliceServerMsg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket already closing.
    }
  }

  private broadcast(msg: SliceServerMsg) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        // Ignore closing sockets.
      }
    }
  }
}
