// default-grandma-house: a production room, created and joined at the plain URL (no `?level=`, no
// dev bindings, bots off), plays the redesigned grandma's house, never the gray-box MVP map, with
// the tier picked by the players in the round.
import { env, runInDurableObject } from "cloudflare:test";
import type { Room } from "../../src/worker/room";
import type { RoomState } from "../../src/shared/state";
import { describe, expect, it } from "vitest";
import worker from "../../src/worker/index";
import type { Env } from "../../src/worker/env";
import { connect, ORIGIN } from "./helpers";

/** The production bindings: only GAME_HOST, the Durable Object, assets and the limiter. */
const prod = { ...env, BOTS_ENABLED: undefined, DEV: undefined, DEV_TOOLS: undefined, DEV_ORIGINS: undefined } as unknown as Env;

async function prodRoom(): Promise<{ code: string; hostTicket: string }> {
  // What the client sends for "Play with friends": a bare POST, no body, no level.
  const res = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } }), prod);
  expect(res.status).toBe(200);
  return res.json();
}

async function players(code: string, ticket: string, n: number) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = await connect(code);
    c.send({ t: "join", name: `P${i}`, color: i, ...(i === 0 ? { ticket } : {}) });
    out.push({ c, w: await c.wait("welcome") });
  }
  return out;
}

describe("production rooms play grandma's house (default-grandma-house)", () => {
  it("a room created without any URL parameters is on grandma-house in the lookup, the lobby and the round (tier S at 2-5)", async () => {
    const { code, hostTicket } = await prodRoom();
    const look = await worker.fetch(new Request(`${ORIGIN}/api/rooms/lookup`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ code }) }), prod);
    expect(((await look.json()) as { level?: string }).level).toBe("grandma-house");
    const ps = await players(code, hostTicket, 3);
    // The lobby preview: the welcome names the house before any round.
    expect(ps[0]!.w.room.level).toBe("grandma-house");
    ps[0]!.c.send({ t: "start" });
    const rs = await ps[1]!.c.wait("phase").then(async () => {
      for (let i = 0; i < 100 && ps[1]!.c.last("roomState")?.room.phase !== "hiding"; i++) await new Promise((r) => setTimeout(r, 5));
      return ps[1]!.c.last("roomState")!;
    });
    expect(rs.room.level).toBe("grandma-house");
    expect(rs.room.tier).toBe("S");
    for (const p of ps) p.c.ws.close();
  });

  it("six players: the lobby previews tier M, the round plays M, and the results keep M (lobby backdrop D5)", async () => {
    const { code, hostTicket } = await prodRoom();
    const ps = await players(code, hostTicket, 6);
    const waitFor = async (pred: () => boolean) => {
      for (let i = 0; i < 300 && !pred(); i++) await new Promise((r) => setTimeout(r, 5));
    };
    await waitFor(() => ps[2]!.c.last("roomState")?.room.players.length === 6);
    expect(ps[2]!.c.last("roomState")!.room).toMatchObject({ phase: "lobby", level: "grandma-house", tier: "M" });
    ps[0]!.c.send({ t: "start" });
    await waitFor(() => ps[2]!.c.last("roomState")?.room.phase === "hiding");
    expect(ps[2]!.c.last("roomState")!.room).toMatchObject({ level: "grandma-house", tier: "M" });
    // End the round at its deadlines (the clock is the test's), then look at the results view.
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    await runInDurableObject(stub, async (r: Room) => {
      for (let i = 0; i < 3 && (r.engine.state!.phase === "hiding" || r.engine.state!.phase === "seeking"); i++) {
        r.engine.alarm(r.engine.state!.phaseEndsAt!);
        await r.commit(r.engine.state!.results?.endedAt ?? r.engine.state!.phaseEndsAt ?? 0);
      }
    });
    await waitFor(() => ps[2]!.c.last("roomState")?.room.phase === "results");
    expect(ps[2]!.c.last("roomState")!.room).toMatchObject({ phase: "results", tier: "M" });
    for (const p of ps) p.c.ws.close();
  });

  it("three players preview tier S in the lobby", async () => {
    const { code, hostTicket } = await prodRoom();
    const ps = await players(code, hostTicket, 3);
    for (let i = 0; i < 300 && ps[0]!.c.last("roomState")?.room.players.length !== 3; i++) await new Promise((r) => setTimeout(r, 5));
    expect(ps[0]!.c.last("roomState")!.room.tier).toBe("S");
    for (const p of ps) p.c.ws.close();
  });

  it("solo is still behind BOTS_ENABLED in production, and plays the house when enabled", async () => {
    const off = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 3 } }) }), prod);
    expect(off.status).toBe(403);
    const on = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 3 } }) }), { ...prod, BOTS_ENABLED: "1" } as unknown as Env);
    const { code } = (await on.json()) as { code: string };
    const look = await worker.fetch(new Request(`${ORIGIN}/api/rooms/lookup`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ code }) }), prod);
    expect(((await look.json()) as { level?: string }).level).toBe("grandma-house");
  });

  it("a room stored before this change (no level) moves to the house when it loads between rounds", async () => {
    const { code } = await prodRoom();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    const level = await runInDurableObject(stub, async (r: Room, st: DurableObjectState) => {
      const s = (await st.storage.get<RoomState>("state"))!;
      delete s.level;
      await st.storage.put("state", s);
      await (r as unknown as { load(): Promise<void> }).load();
      return { mem: r.engine.state!.level, stored: (await st.storage.get<RoomState>("state"))!.level };
    });
    expect(level).toEqual({ mem: "grandma-house", stored: "grandma-house" });
  });

  it("production ignores a level override in the body; only a development Worker honours it", async () => {
    const body = JSON.stringify({ level: "kitchen-pilot" });
    const mk = (e: Env) => worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body }), e);
    const look = async (code: string) =>
      ((await (await worker.fetch(new Request(`${ORIGIN}/api/rooms/lookup`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ code }) }), prod)).json()) as { level?: string }).level;
    const p = (await (await mk(prod)).json()) as { code: string };
    expect(await look(p.code)).toBe("grandma-house");
    const d = (await (await mk({ ...prod, DEV: "1" } as unknown as Env)).json()) as { code: string };
    expect(await look(d.code)).toBe("kitchen-pilot");
  });

  it("a room stored mid-round without a level ends that round as interrupted on load, then plays the house", async () => {
    const { code, hostTicket } = await prodRoom();
    const ps = await players(code, hostTicket, 2);
    ps[0]!.c.send({ t: "start" });
    await ps[0]!.c.wait("phase");
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    const after = await runInDurableObject(stub, async (r: Room, st: DurableObjectState) => {
      const s = (await st.storage.get<RoomState>("state"))!;
      expect(s.phase).toBe("hiding");
      delete s.level;
      delete s.round!.tier;
      await st.storage.put("state", s);
      await (r as unknown as { load(): Promise<void> }).load();
      const stored = (await st.storage.get<RoomState>("state"))!;
      return { phase: r.engine.state!.phase, outcome: r.engine.state!.results?.outcome, level: r.engine.state!.level, stored: stored.level };
    });
    expect(after).toEqual({ phase: "results", outcome: "cold", level: "grandma-house", stored: "grandma-house" });
    for (const p of ps) p.c.ws.close();
  });
});
