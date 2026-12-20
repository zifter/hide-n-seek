// Room session socket: fresh join vs rejoin with the stored token, backoff reconnect for up to
// 30 s, no auto-reconnect after close 4001 ("replaced"), and the server clock offset.
import { CLIENT_FEATURES } from "./client-features";
import { BUILD } from "../../shared/build";
import { CLIENT, PROTOCOL_VERSION } from "../../shared/constants";
import { CLOSE, type ClientMsg, type ServerMsg } from "../../shared/protocol";
import { ClockSync } from "./clock";
import type { Session } from "./session";

/** `update`: the round in play needs a map feature this client lacks (add-map-choice): reload, the seat token stays. */
export type ConnState = "connecting" | "open" | "reconnecting" | "replaced" | "reload" | "update" | "gone" | "expired" | "failed";

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface SocketDeps {
  create(url: string): SocketLike;
  now(): number;
  setTimeout(f: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
}

export interface JoinRequest {
  name: string;
  color: number;
}

export const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];

/** The join message, with the page's build (build-version-refresh); the first join and its retries alike. */
export function joinMessage(join: JoinRequest, ticket: string | null): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, t: "join", ...join, ...(ticket ? { ticket } : {}), build: BUILD, features: [...CLIENT_FEATURES] } satisfies ClientMsg);
}
const OPEN = 1;

export class GameSocket {
  state: ConnState = "connecting";
  readonly clock = new ClockSync();
  private ws: SocketLike | null = null;
  private droppedAt: number | null = null;
  private attempt = 0;
  private retry: unknown = null;
  private pendingJoin: JoinRequest | null = null;
  private stopped = false;

  constructor(
    private readonly url: string,
    private readonly code: string,
    private readonly session: Session,
    private readonly deps: SocketDeps,
    private readonly handlers: { message(msg: ServerMsg): void; state(s: ConnState): void },
  ) {}

  /** Joins fresh, or rejoins if this tab already holds a token for the room. */
  start(join: JoinRequest | null): void {
    this.pendingJoin = this.session.token(this.code) ? null : join;
    this.open();
  }

  get hasToken(): boolean {
    return this.session.token(this.code) !== null;
  }

  send(msg: ClientMsg): boolean {
    if (!this.ws || this.ws.readyState !== OPEN || this.state !== "open") return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  /** Re-sends a fresh join on the open socket (after color_taken), or reconnects to do so. */
  retryJoin(join: JoinRequest): void {
    this.pendingJoin = join;
    this.stopped = false;
    if (this.ws && this.ws.readyState === OPEN && !this.session.token(this.code)) {
      this.ws.send(joinMessage(join, this.session.ticket(this.code)));
    } else if (!this.ws) {
      this.open();
    }
  }

  /** "Play here" after being replaced: an explicit takeover with the stored token. */
  playHere(): void {
    this.stopped = false;
    this.open();
  }

  /** Leaves for good: closes the socket and forgets the token. */
  leave(): void {
    this.stopped = true;
    this.session.clearToken(this.code);
    if (this.retry) this.deps.clearTimeout(this.retry);
    this.ws?.close(1000, "leave");
    this.ws = null;
  }

  private setState(s: ConnState): void {
    if (this.state === s) return;
    this.state = s;
    this.handlers.state(s);
  }

  private open(): void {
    const ws = this.deps.create(this.url);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      const token = this.session.token(this.code);
      // The page's build goes with every join and rejoin (build-version-refresh).
      if (token) ws.send(JSON.stringify({ v: PROTOCOL_VERSION, t: "rejoin", token, build: BUILD, features: [...CLIENT_FEATURES] } satisfies ClientMsg));
      else if (this.pendingJoin) ws.send(joinMessage(this.pendingJoin, this.session.ticket(this.code)));
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws || typeof ev.data !== "string") return;
      let msg: ServerMsg;
      try {
        msg = JSON.parse(ev.data) as ServerMsg;
      } catch {
        return;
      }
      const local = this.deps.now();
      if (msg.t === "welcome") {
        this.clock.sample(msg.now, local);
        if (msg.you.token) this.session.setToken(this.code, msg.you.token);
        this.session.clearTicket(this.code);
        this.pendingJoin = null;
        this.droppedAt = null;
        this.attempt = 0;
        this.setState("open");
      } else if (msg.t === "snapshot") {
        this.clock.sample(msg.at, local);
      } else if (msg.t === "roomState" || msg.t === "phase") {
        this.clock.sample(msg.now, local);
      } else if (msg.t === "error" && msg.code === "bad_token") {
        // Our slot is gone (grace expired): forget the token; the UI offers a fresh join.
        this.session.clearToken(this.code);
        this.stopped = true;
        this.setState("expired");
      } else if (msg.t === "error" && msg.code === "client_update") {
        // The round in play needs a map feature this build lacks: no retries (each would be refused
        // the same way); keep the seat token so the reloaded page rejoins it.
        this.stopped = true;
        this.ws = null;
        ws.close(1000, "update");
        this.setState("update");
      }
      this.handlers.message(msg);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.onClosed(ev.code);
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private onClosed(code: number): void {
    if (this.stopped) return;
    if (code === CLOSE.replaced) return this.setState("replaced");
    if (code === CLOSE.badVersion) return this.setState("reload");
    if (code === CLOSE.roomGone) {
      this.session.clearToken(this.code);
      return this.setState("gone");
    }
    if (!this.session.token(this.code) && this.state !== "open") {
      // Never joined: nothing to reconnect to.
      return this.setState("failed");
    }
    const now = this.deps.now();
    this.droppedAt ??= now;
    if (now - this.droppedAt >= CLIENT.reconnectMaxMs) return this.setState("failed");
    this.setState("reconnecting");
    const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)]!;
    this.attempt++;
    this.retry = this.deps.setTimeout(() => {
      this.retry = null;
      if (!this.stopped) this.open();
    }, Math.min(delay, Math.max(0, CLIENT.reconnectMaxMs - (now - this.droppedAt))));
  }
}
