import { exports } from "cloudflare:workers";
import type { ServerMsg } from "../../src/shared/protocol";

export const ORIGIN = "https://nooks.zifter.dev";

export async function createRoom(): Promise<{ code: string; hostTicket: string }> {
  const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } });
  if (res.status !== 200) throw new Error(`create ${res.status}`);
  return res.json();
}

export class Client {
  msgs: ServerMsg[] = [];
  closed: { code: number; reason: string } | null = null;
  constructor(public ws: WebSocket) {
    ws.addEventListener("message", (e) => this.msgs.push(JSON.parse(e.data as string)));
    ws.addEventListener("close", (e) => (this.closed = { code: e.code, reason: e.reason }));
  }
  send(m: object) {
    this.ws.send(JSON.stringify({ v: 2, ...m }));
  }
  of<T extends ServerMsg["t"]>(t: T): Extract<ServerMsg, { t: T }>[] {
    return this.msgs.filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
  }
  last<T extends ServerMsg["t"]>(t: T) {
    const a = this.of(t);
    return a[a.length - 1];
  }
  async wait<T extends ServerMsg["t"]>(t: T, n = 1, timeout = 3000): Promise<Extract<ServerMsg, { t: T }>> {
    const end = Date.now() + timeout;
    while (this.of(t).length < n) {
      if (Date.now() > end) throw new Error(`timeout waiting for ${t} (have ${this.msgs.map((m) => m.t).join(",")})`);
      await sleep(5);
    }
    return this.of(t)[n - 1]!;
  }
  /** Waits for a message of type `t` matching `pred` (seen before or after the call). */
  async waitFor<T extends ServerMsg["t"]>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean, timeout = 3000): Promise<Extract<ServerMsg, { t: T }>> {
    const end = Date.now() + timeout;
    for (;;) {
      const m = this.of(t).find(pred);
      if (m) return m;
      if (Date.now() > end) throw new Error(`timeout waiting for a matching ${t} (have ${this.msgs.map((x) => x.t).join(",")})`);
      await sleep(5);
    }
  }
  async waitClosed(timeout = 3000) {
    const end = Date.now() + timeout;
    while (!this.closed) {
      if (Date.now() > end) throw new Error("timeout waiting for close");
      await sleep(5);
    }
    return this.closed;
  }
}

export async function connect(code: string): Promise<Client> {
  const res = await exports.default.fetch(`${ORIGIN}/ws/${code}`, { headers: { Upgrade: "websocket", Origin: ORIGIN } });
  const ws = res.webSocket;
  if (!ws) throw new Error(`no websocket (${res.status})`);
  ws.accept();
  return new Client(ws);
}

/** Joins a fresh player and waits for the welcome. */
export async function join(code: string, name: string, color: number, ticket?: string) {
  const c = await connect(code);
  c.send({ t: "join", name, color, ...(ticket ? { ticket } : {}) });
  const w = await c.wait("welcome");
  return { c, id: w.you.id, token: w.you.token };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
