// build-version-refresh: the server tells its build; a reload (same tab, its stored token)
// rejoins the same player and seat, in the lobby and mid-round.
import { describe, expect, it } from "vitest";
import { exports } from "cloudflare:workers";
import { BUILD } from "../../src/shared/build";
import { env, runInDurableObject } from "cloudflare:test";
import { clock, type Room } from "../../src/worker/room";
import { connect, createRoom, join, ORIGIN } from "./helpers";

const inRoom = <R>(code: string, f: (r: Room) => R | Promise<R>) => runInDurableObject(env.ROOMS.get(env.ROOMS.idFromName(code)), f as never) as Promise<R>;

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

  it("mid-round: same id, role and round, and the welcome seeds the position the server last accepted", async () => {
    const { code, hostTicket } = await createRoom();
    const a = await join(code, "Host", 0, hostTicket);
    const b = await join(code, "Friend", 1);
    a.c.send({ t: "start" });
    await b.c.wait("phase");
    // The active view as the server holds it, and a hider who moves to a known spot.
    const active = await inRoom(code, (r) => {
      const s = r.engine.state!;
      const hider = s.round!.hiderOrder[0]!;
      return { hider, roundId: s.round!.id, phase: s.phase, pos: [...r.engine.vol.pos[hider]!.pos] as [number, number, number] };
    });
    expect(active.phase).toBe("hiding");
    const mover = active.hider === a.id ? a : b;
    const target: [number, number, number] = [active.pos[0] + 0.25, active.pos[1], active.pos[2]];
    clock.now = () => Date.now() + 1_000; // a credit window that allows the step
    mover.c.send({ t: "move", p: target, yaw: 0.5, pitch: 0, posture: 0 });
    for (let i = 0; i < 100; i++) {
      const at = await inRoom(code, (r) => r.engine.vol.pos[active.hider]!.pos);
      if (Math.abs(at[0] - target[0]) < 1e-6) break;
      await new Promise((res) => setTimeout(res, 5));
    }
    const accepted = await inRoom(code, (r) => [...r.engine.vol.pos[active.hider]!.pos] as [number, number, number]);
    expect(accepted[0]).toBeCloseTo(target[0], 6);
    mover.c.ws.close();
    const { c, w } = await reload(code, mover.token);
    expect(w.you.id).toBe(active.hider);
    expect(w.room.roundId).toBe(active.roundId);
    expect(w.room.phase).toBe("hiding");
    expect(w.room.self.role).toBe("hider");
    expect(w.room.players.filter((p) => p.id === active.hider)).toHaveLength(1);
    expect(w.seed!.p[0]).toBeCloseTo(accepted[0], 2);
    expect(w.seed!.p[1]).toBeCloseTo(accepted[1], 2);
    expect(w.seed!.p[2]).toBeCloseTo(accepted[2], 2);
    c.ws.close();
    (mover === a ? b : a).c.ws.close();
    clock.now = () => Date.now();
  });
});
