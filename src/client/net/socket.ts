// One WebSocket to the room (spec realtime-sync): joins, rejoins with the stored token after a drop,
// and stops for good when the server says the tab was replaced, the client is too old, or the room
// is gone.
import { PROTOCOL_VERSION } from "../../shared/constants";
import { CLOSE, type ClientMsg, type ServerMsg } from "../../shared/protocol";

export type ConnState = "connecting" | "open" | "reconnecting" | "replaced" | "reload" | "gone" | "failed";

const TOKEN_KEY = (code: string) => `nooks:token:${code}`;

export function storedToken(code: string): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY(code));
  } catch {
    return null;
  }
}

function storeToken(code: string, token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY(code), token);
    else sessionStorage.removeItem(TOKEN_KEY(code));
  } catch {
    // private mode
  }
}

export interface JoinInfo {
  name: string;
  color: number;
  /** The player has not picked the colour: another one will do if it is taken. */
  anyColor?: boolean;
  ticket?: string;
  /** The map this client has loaded before joining: a practice round then starts at once. */
  ready?: string;
}

const RETRY_MS = [500, 1000, 2000, 3000, 5000, 5000, 5000, 5000];

export class RoomSocket {
  state: ConnState = "connecting";
  private ws: WebSocket | null = null;
  private tries = 0;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    readonly code: string,
    private join: JoinInfo,
    private readonly onMessage: (m: ServerMsg) => void,
    private readonly onState: (s: ConnState) => void,
  ) {
    this.open();
  }

  send(msg: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** "Play here" after being replaced: take the slot back with the token (once; repeated taps wait). */
  takeOver(): void {
    if (this.ws || this.state !== "replaced") return;
    this.stopped = false;
    this.tries = 0;
    this.set("connecting");
    this.open();
  }

  close(): void {
    this.end(1000, "bye");
  }

  /** The player leaves the room for good: the server gives the seat away at once. Without a connection it cannot know, and the seat waits. */
  leave(): void {
    if (this.ws?.readyState === WebSocket.OPEN) storeToken(this.code, null);
    this.end(CLOSE.left, "left");
  }

  private end(code: number, reason: string): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close(code, reason);
    this.ws = null;
  }

  private set(s: ConnState): void {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }

  private open(): void {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws/${this.code}`);
    this.ws = ws;
    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      const token = storedToken(this.code);
      // A ticket is used once; a rejoin uses the token.
      ws.send(JSON.stringify({ t: "join", v: PROTOCOL_VERSION, name: this.join.name, color: this.join.color, ...(this.join.anyColor ? { anyColor: true as const } : {}), ...(token ? { token } : this.join.ticket ? { ticket: this.join.ticket } : {}), ...(this.join.ready ? { ready: this.join.ready } : {}) } satisfies ClientMsg));
    });
    ws.addEventListener("message", (e) => {
      // Messages from a socket that is no longer the current one are ignored.
      if (this.ws !== ws || this.stopped) return;
      let m: ServerMsg;
      try {
        m = JSON.parse(e.data as string) as ServerMsg;
      } catch {
        return;
      }
      if (m.t === "error" && this.state !== "open" && (m.code === "full" || m.code === "color_taken" || m.code === "bad_name" || m.code === "bad_color" || m.code === "expired")) {
        // A refused join: stop here; the app reopens the form.
        if (m.code === "expired") storeToken(this.code, null);
        this.stopped = true;
        this.ws = null;
        ws.close(1000, "refused");
      }
      if (m.t === "welcome") {
        storeToken(this.code, m.token);
        this.join = { ...this.join, ticket: undefined, ready: undefined };
        this.tries = 0;
        this.set("open");
      }
      this.onMessage(m);
    });
    ws.addEventListener("close", (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.stopped) return;
      if (e.code === CLOSE.replaced) return this.set("replaced");
      if (e.code === CLOSE.reload) return this.set("reload");
      if (e.code === CLOSE.roomGone) {
        storeToken(this.code, null);
        return this.set("gone");
      }
      const delay = RETRY_MS[this.tries++];
      if (delay === undefined) return this.set("failed");
      this.set("reconnecting");
      this.timer = setTimeout(() => this.open(), delay);
    });
  }
}
