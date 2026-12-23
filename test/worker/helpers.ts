import { SELF } from "cloudflare:test";
import { PROTOCOL_VERSION } from "../../src/shared/constants";
import type { ServerMsg, SoloSettings } from "../../src/shared/protocol";

export const ORIGIN = "http://localhost:5173";
const BASE = "https://nooks.zifter.dev";

export async function createRoom(solo?: SoloSettings): Promise<{ code: string; hostTicket: string }> {
  const res = await SELF.fetch(`${BASE}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify(solo ? { solo } : {}) });
  if (res.status !== 200) throw new Error(`create ${res.status}`);
  return res.json();
}

export async function lookup(code: string): Promise<{ exists: boolean; phase: string | null; playerCount: number; takenColors: number[] }> {
  const res = await SELF.fetch(`${BASE}/api/rooms/lookup`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
  return res.json();
}

export interface Client {
  ws: WebSocket;
  msgs: ServerMsg[];
  closed: { code: number } | null;
  send(m: unknown): void;
  waitFor<T extends ServerMsg>(pred: (m: ServerMsg) => m is T, ms?: number): Promise<T>;
  waitFor(pred: (m: ServerMsg) => boolean, ms?: number): Promise<ServerMsg>;
}

export async function connect(code: string): Promise<Client> {
  const res = await SELF.fetch(`${BASE}/ws/${code}`, { headers: { Upgrade: "websocket", Origin: ORIGIN } });
  const ws = res.webSocket;
  if (!ws) throw new Error(`no socket: ${res.status}`);
  ws.accept();
  const c: Client = {
    ws,
    msgs: [],
    closed: null,
    send: (m) => ws.send(JSON.stringify(m)),
    waitFor: async (pred: (m: ServerMsg) => boolean, ms = 2000) => {
      const start = Date.now();
      let seen = 0;
      for (;;) {
        for (; seen < c.msgs.length; seen++) if (pred(c.msgs[seen]!)) return c.msgs[seen]!;
        if (Date.now() - start > ms) throw new Error(`timeout; got ${c.msgs.map((m) => m.t).join(",")}`);
        await new Promise((r) => setTimeout(r, 5));
      }
    },
  } as Client;
  let ready = "";
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data as string) as ServerMsg;
    c.msgs.push(m);
    // Like a client that loads in no time, so that rounds start at once.
    if (m.t === "room" && m.room.nextMap !== ready) c.send({ t: "ready", map: (ready = m.room.nextMap) });
  });
  ws.addEventListener("close", (e) => (c.closed = { code: e.code }));
  return c;
}

/** Joins as a player. */
export async function joinAs(code: string, name: string, color: number, extra: { ticket?: string; token?: string } = {}): Promise<{ c: Client; id: string }> {
  const c = await connect(code);
  c.send({ t: "join", v: PROTOCOL_VERSION, name, color, ...extra });
  const w = await c.waitFor((m) => m.t === "welcome" || m.t === "error");
  if (w.t !== "welcome") throw new Error(`join refused: ${JSON.stringify(w)}`);
  return { c, id: w.you };
}
