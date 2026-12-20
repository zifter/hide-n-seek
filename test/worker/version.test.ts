// build-version-refresh: the server tells its build; a reload (same tab, its stored token)
// rejoins the same player and seat, in the lobby and mid-round.
import { describe, expect, it } from "vitest";
import { exports } from "cloudflare:workers";
import { BUILD } from "../../src/shared/build";
import { connect, createRoom, join, ORIGIN } from "./helpers";

describe("build id (build-version-refresh)", () => {
  it("/api/features and the welcome carry the server's build", async () => {
    const f = (await (await exports.default.fetch(`${ORIGIN}/api/features`)).json()) as { build?: string };
    expect(f.build).toBe(BUILD);
    const { code, hostTicket } = await createRoom();
    const c = await connect(code);
    c.send({ t: "join", name: "A", color: 0, ticket: hostTicket, build: "0000000" });
    const w = await c.wait("welcome");
    expect(w.build).toBe(BUILD);
    c.ws.close();
  });

  it("a join with a malformed build is dropped like any malformed message", async () => {
    const { code } = await createRoom();
    const c = await connect(code);
    c.send({ t: "join", name: "A", color: 0, build: 42 });
    await new Promise((r) => setTimeout(r, 100));
    expect(c.of("welcome")).toHaveLength(0);
    c.ws.close();
  });
});

describe("a reload rejoins the same player and seat (build-version-refresh)", () => {
  /** What a reloaded tab does: a new socket that rejoins with the token it kept. */
  async function reload(code: string, token: string) {
    const c = await connect(code);
    c.send({ t: "rejoin", token, build: "1111111" });
    return { c, w: await c.wait("welcome") };
  }

  it("in the lobby: same id, name, color and host, and no extra player", async () => {
    const { code, hostTicket } = await createRoom();
    const a = await join(code, "Host", 3, hostTicket);
    const b = await join(code, "Friend", 5);
    a.c.ws.close();
    const { c, w } = await reload(code, a.token);
    expect(w.you.id).toBe(a.id);
    const me = w.room.players.find((p) => p.id === a.id)!;
    expect(me).toMatchObject({ name: "Host", color: 3, host: true, connected: true });
    expect(w.room.players).toHaveLength(2);
    c.ws.close();
    b.c.ws.close();
  });

  it("mid-round: same id and role, the round goes on, and the welcome seeds the last position", async () => {
    const { code, hostTicket } = await createRoom();
    const a = await join(code, "Host", 0, hostTicket);
    const b = await join(code, "Friend", 1);
    a.c.send({ t: "start" });
    const ph = await b.c.wait("phase");
    expect(ph.phase).toBe("hiding");
    const before = (b.c.last("roomState") ?? (await b.c.wait("roomState"))).room;
    const roleBefore = before.seekerId === b.id ? "seeker" : "hider";
    b.c.ws.close();
    const { c, w } = await reload(code, b.token);
    expect(w.you.id).toBe(b.id);
    expect(w.room.phase).toBe("hiding");
    expect(w.room.self.role).toBe(roleBefore);
    expect(w.room.players.filter((p) => p.id === b.id)).toHaveLength(1);
    expect(w.seed).not.toBeNull();
    c.ws.close();
    a.c.ws.close();
  });
});
