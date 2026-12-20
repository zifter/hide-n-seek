import { describe, expect, it } from "vitest";
import type { ServerMsg } from "../../src/shared/protocol";
import { ClockSync } from "../../src/client/net/clock";
import { memoryKV, Session } from "../../src/client/net/session";
import { BACKOFF_MS, GameSocket, type ConnState, type SocketLike } from "../../src/client/net/socket";
import { moveKey, Uploader } from "../../src/client/net/upload";

class MockSocket implements SocketLike {
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  send(d: string) {
    this.sent.push(JSON.parse(d));
  }
  close() {}
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  recv(m: ServerMsg) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code, reason: "" });
  }
}

function setup(token?: string) {
  let now = 1000;
  const sockets: MockSocket[] = [];
  const timers: { at: number; f: () => void }[] = [];
  const kv = memoryKV();
  const session = new Session(kv);
  if (token) session.setToken("ABCD", token);
  const states: ConnState[] = [];
  const msgs: ServerMsg[] = [];
  const gs = new GameSocket("ws://x/ws/ABCD", "ABCD", session, {
    create: () => {
      const s = new MockSocket();
      sockets.push(s);
      return s;
    },
    now: () => now,
    setTimeout: (f, ms) => timers.push({ at: now + ms, f }),
    clearTimeout: () => {},
  }, { message: (m) => msgs.push(m), state: (s) => states.push(s) });
  const advance = (ms: number) => {
    now += ms;
    for (const t of timers.splice(0).sort((a, b) => a.at - b.at)) {
      if (t.at <= now) t.f();
      else timers.push(t);
    }
  };
  return { gs, sockets, session, states, msgs, advance, setNow: (n: number) => (now = n), getNow: () => now };
}

const welcome = (token = "tok", now = 5000) => ({ v: 2, t: "welcome", you: { id: "p1", token }, now, room: {} as never, seed: null, objects: [], cheese: [], traps: [] }) as unknown as ServerMsg;

describe("GameSocket", () => {
  it("joins fresh without a token, stores the token and drops the ticket", () => {
    const { gs, sockets, session, states } = setup();
    session.setTicket("ABCD", "tkt");
    gs.start({ name: "Masha", color: 2 });
    sockets[0]!.open();
    expect(sockets[0]!.sent[0]).toEqual({ v: 2, t: "join", name: "Masha", color: 2, ticket: "tkt", build: "dev", features: ["belt"] });
    sockets[0]!.recv(welcome("secret"));
    expect(session.token("ABCD")).toBe("secret");
    expect(session.ticket("ABCD")).toBeNull();
    expect(states).toEqual(["open"]);
  });

  it("rejoins with the stored token after a reload", () => {
    const { gs, sockets } = setup("tok");
    gs.start({ name: "Masha", color: 2 });
    sockets[0]!.open();
    expect(sockets[0]!.sent[0]).toEqual({ v: 2, t: "rejoin", token: "tok", build: "dev", features: ["belt"] });
  });

  it("reconnects with backoff using the token, shows reconnecting, hides it after the welcome", () => {
    const { gs, sockets, states, advance } = setup();
    gs.start({ name: "M", color: 0 });
    sockets[0]!.open();
    sockets[0]!.recv(welcome("tok"));
    sockets[0]!.drop();
    expect(gs.state).toBe("reconnecting");
    advance(BACKOFF_MS[0]!);
    expect(sockets).toHaveLength(2);
    sockets[1]!.open();
    expect(sockets[1]!.sent[0]).toEqual({ v: 2, t: "rejoin", token: "tok", build: "dev", features: ["belt"] });
    sockets[1]!.recv(welcome(""));
    expect(states).toEqual(["open", "reconnecting", "open"]);
  });

  it("gives up after 30 s", () => {
    const { gs, sockets, advance } = setup();
    gs.start({ name: "M", color: 0 });
    sockets[0]!.open();
    sockets[0]!.recv(welcome("tok"));
    sockets[0]!.drop();
    for (let i = 0; i < 20 && gs.state === "reconnecting"; i++) {
      advance(8000);
      sockets[sockets.length - 1]!.drop();
    }
    expect(gs.state).toBe("failed");
  });

  it("does not reconnect after 4001; Play here sends an explicit rejoin", () => {
    const { gs, sockets, advance } = setup();
    gs.start({ name: "M", color: 0 });
    sockets[0]!.open();
    sockets[0]!.recv(welcome("tok"));
    sockets[0]!.drop(4001);
    expect(gs.state).toBe("replaced");
    advance(60_000);
    expect(sockets).toHaveLength(1);
    gs.playHere();
    sockets[1]!.open();
    expect(sockets[1]!.sent[0]).toEqual({ v: 2, t: "rejoin", token: "tok", build: "dev", features: ["belt"] });
  });

  it("4002 asks for a reload; an expired slot forgets the token", () => {
    const a = setup();
    a.gs.start({ name: "M", color: 0 });
    a.sockets[0]!.open();
    a.sockets[0]!.drop(4002);
    expect(a.gs.state).toBe("reload");
    const b = setup("old");
    b.gs.start(null);
    b.sockets[0]!.open();
    b.sockets[0]!.recv({ v: 2, t: "error", code: "bad_token" });
    expect(b.gs.state).toBe("expired");
    expect(b.session.token("ABCD")).toBeNull();
  });

  it("estimates the server clock offset", () => {
    const { gs, sockets, setNow } = setup();
    gs.start({ name: "M", color: 0 });
    sockets[0]!.open();
    setNow(1000);
    sockets[0]!.recv(welcome("tok", 61_000)); // server ahead by ~60 s
    setNow(1100);
    sockets[0]!.recv({ v: 2, t: "snapshot", at: 61_090, players: [], cheese: [] }); // 10 ms latency
    expect(gs.clock.offset).toBe(60_000);
    expect(gs.clock.serverNow(2000)).toBe(62_000);
  });
});

describe("clock and upload throttle", () => {
  it("uses the least delayed sample", () => {
    const c = new ClockSync();
    c.sample(1000, 900);
    c.sample(1100, 1080);
    expect(c.offset).toBe(100);
  });

  it("sends at most every 100 ms and only on change; a resync forces an immediate send while stationary", () => {
    const u = new Uploader();
    const k = moveKey([1, 0, 1], 0, 0, 0);
    expect(u.shouldSend(0, k)).toBe(true);
    expect(u.shouldSend(50, moveKey([1.1, 0, 1], 0, 0, 0))).toBe(false);
    expect(u.shouldSend(100, moveKey([1.1, 0, 1], 0, 0, 0))).toBe(true);
    expect(u.shouldSend(500, moveKey([1.1, 0, 1], 0, 0, 0))).toBe(false); // standing still: nothing
    u.force();
    expect(u.shouldSend(510, moveKey([1.1, 0, 1], 0, 0, 0))).toBe(true);
    let sent = 0;
    for (let t = 1000; t < 2000; t += 16) if (u.shouldSend(t, moveKey([t / 1000, 0, 0], 0, 0, 0))) sent++;
    expect(sent).toBeLessThanOrEqual(10);
  });
});

describe("join retry carries the build (build-version-refresh)", () => {
  it("a retried join on the still-open socket (after color_taken) sends the same payload with the build", () => {
    const { gs, sockets, session } = setup();
    session.setTicket("ABCD", "tkt");
    gs.start({ name: "Masha", color: 2 });
    sockets[0]!.open();
    sockets[0]!.recv({ v: 2, t: "error", code: "color_taken" } as ServerMsg);
    gs.retryJoin({ name: "Masha", color: 4 });
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.sent.at(-1)).toEqual({ v: 2, t: "join", name: "Masha", color: 4, ticket: "tkt", build: "dev", features: ["belt"] });
  });
});

describe("a round that needs a map feature this client lacks (add-map-choice, review of PR #23)", () => {
  const refused = { v: 2, t: "error", code: "client_update", params: { level: "halt" } } as unknown as ServerMsg;

  it("a rejoin refused with client_update stops retrying, keeps the seat token and asks for a reload", () => {
    const { gs, sockets, session, states, advance } = setup("tok");
    gs.start({ name: "Masha", color: 2 });
    sockets[0]!.open();
    sockets[0]!.recv(refused);
    expect(states).toEqual(["update"]);
    expect(session.token("ABCD")).toBe("tok");
    sockets[0]!.drop(1000); // the close after the refusal
    advance(60_000);
    expect(sockets).toHaveLength(1);
    expect(gs.state).toBe("update");
  });

  it("a fresh join refused with client_update ends in the update state too, with no retry", () => {
    const { gs, sockets, states, advance } = setup();
    gs.start({ name: "Masha", color: 2 });
    sockets[0]!.open();
    sockets[0]!.recv(refused);
    advance(60_000);
    expect(states).toEqual(["update"]);
    expect(sockets).toHaveLength(1);
  });
});
