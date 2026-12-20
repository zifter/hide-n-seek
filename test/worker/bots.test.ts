import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LEVEL, LEVELS } from "../../src/shared/level/levels";
import worker from "../../src/worker/index";
import { checkBotLevel, resetBotLevelCheck } from "../../src/worker/bot-level";
import { clock, type Room } from "../../src/worker/room";
import type { Env } from "../../src/worker/env";
import { connect, ORIGIN } from "./helpers";

let T = Date.now();
clock.now = () => T;
afterEach(() => {
  T = Date.now();
});

const stubFor = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));
const inRoom = <R>(code: string, f: (r: Room, s: DurableObjectState) => R | Promise<R>) => runInDurableObject(stubFor(code), f as never) as Promise<R>;

async function createSolo(body: object) {
  return exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function soloRoom(role: "seeker" | "mouse", bots: number) {
  const res = await createSolo({ solo: { role, bots, difficulty: "normal" } });
  expect(res.status).toBe(200);
  const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
  const writesBefore = await inRoom(code, (r) => ({ ...r.writes }));
  const c = await connect(code);
  c.send({ t: "join", name: "Me", color: 0, ticket: hostTicket });
  const w = await c.wait("welcome");
  return { code, c, me: w.you.id, writesBefore };
}

describe("solo and dev bot rooms (add-solo-bots 1.3, D12)", () => {
  it("reports bots as available when the flag is on and the level stamp matches", async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/features`);
    // The test bindings set DEV=1: the private kitchen pilot is offered too.
    expect(await res.json()).toEqual({ bots: true, botMaps: ["grandma-house", "halt", "kitchen-pilot"], build: "dev" });
    const prod = await worker.fetch(new Request(`${ORIGIN}/api/features`), { ...env, DEV: undefined } as unknown as Env);
    expect(await prod.json()).toEqual({ bots: true, botMaps: ["grandma-house"], build: "dev" });
  });

  it("creates a room on the default house, and the creator's join adds the bots and starts the round with one state write", async () => {
    const { code, c, writesBefore } = await soloRoom("seeker", 4);
    await c.wait("phase");
    const st = await inRoom(code, (r) => ({ level: r.engine.state!.level, phase: r.engine.state!.phase, bots: r.engine.state!.players.filter((p) => p.bot).length, writes: { ...r.writes } }));
    expect(st).toMatchObject({ level: "grandma-house", phase: "hiding", bots: 4 });
    expect((st.writes.state ?? 0) - (writesBefore.state ?? 0)).toBe(1);
    const rs = c.last("roomState") ?? (await c.wait("roomState"));
    expect(rs.room.level).toBe("grandma-house");
    expect(rs.room.players.filter((p) => p.bot).map((p) => p.bot)).toEqual(["bot.name.1", "bot.name.2", "bot.name.3", "bot.name.4"]);
  });

  it("the dev stress harness forces a solo room's tier (?tier=S, add-halt-s-tier 3.2); production ignores it", async () => {
    const res = await createSolo({ solo: { role: "mouse", bots: 9, difficulty: "normal" }, level: "halt", tier: "S", features: ["belt"] });
    expect(res.status).toBe(200);
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const c = await connect(code);
    c.send({ t: "join", name: "Me", color: 0, ticket: hostTicket, features: ["belt"] });
    await c.wait("welcome");
    await c.wait("phase");
    const st = await inRoom(code, (r) => ({ level: r.engine.state!.level, devTier: r.engine.state!.devTier, tier: r.engine.state!.round?.tier, players: r.engine.state!.players.length }));
    expect(st).toEqual({ level: "halt", devTier: "S", tier: "S", players: 10 });
    c.ws.close();
    // Production: the field is ignored (and the private halt is not offered at all).
    const prodEnv = { ...env, DEV: undefined } as unknown as Env;
    const p = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 9, difficulty: "normal" }, tier: "S" }) }), prodEnv);
    expect(p.status).toBe(200);
    const code2 = ((await p.json()) as { code: string }).code;
    expect(await inRoom(code2, (r) => r.engine.state!.devTier)).toBeUndefined();
  });

  it("a development Worker starts a room on another shipped level when asked, refuses an unknown one, and plays the default house without one", async () => {
    // The test bindings set DEV=1: the dev `?level=` override is honoured (kitchen pilot here).
    const res = await createSolo({ solo: { role: "seeker", bots: 3, difficulty: "normal" }, level: "kitchen-pilot" });
    expect(res.status).toBe(200);
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const c = await connect(code);
    c.send({ t: "join", name: "Me", color: 0, ticket: hostTicket });
    await c.wait("welcome");
    await c.wait("phase");
    const st = await inRoom(code, (r) => ({ level: r.engine.state!.level, phase: r.engine.state!.phase, spawn: r.engine.map.seekerSpawn.pos }));
    expect(st).toMatchObject({ level: "kitchen-pilot", phase: "hiding", spawn: [-4.9, 0, -1.6] });
    // An unknown level is refused with its id (add-map-choice, review of PR #23); none = the house.
    const bad = await createSolo({ solo: { role: "seeker", bots: 1, difficulty: "normal" }, level: "no-such-level" });
    expect(bad.status).toBe(404);
    expect(await bad.json()).toEqual({ error: "unknown_level", level: "no-such-level" });
    const plain = await createSolo({ solo: { role: "seeker", bots: 1, difficulty: "normal" } });
    const code2 = ((await plain.json()) as { code: string }).code;
    expect(await inRoom(code2, (r) => r.engine.state!.level)).toBe("grandma-house");
    c.ws.close();
  });

  it("rejects bad solo bodies and solo rooms when bots are off", async () => {
    expect((await createSolo({ solo: { role: "cat", bots: 3 } })).status).toBe(400);
    expect((await createSolo({ solo: { role: "mouse", bots: 12 } })).status).toBe(400);
    const off = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 3 } }) }), { ...env, BOTS_ENABLED: undefined } as unknown as Env);
    expect(off.status).toBe(403);
    expect(await off.json()).toEqual({ error: "bots_unavailable" });
  });

  it("a level or physics stamp mismatch disables bots (add-solo-bots 1.2)", async () => {
    const level = LEVELS[DEFAULT_LEVEL]!;
    const saved = level.stamp;
    try {
      resetBotLevelCheck();
      (level as { stamp: typeof saved }).stamp = { ...saved, physics: "0".repeat(64) };
      expect(await checkBotLevel()).toEqual({ ok: false, reason: "physics hash differs from the stamp" });
      const res = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 3 } }) }), env as unknown as Env);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "bots_unavailable", level: DEFAULT_LEVEL });
      // A production Worker offers no other map: bots are off everywhere.
      const prodEnv = { ...env, DEV: undefined } as unknown as Env;
      const f = await worker.fetch(new Request(`${ORIGIN}/api/features`), prodEnv);
      expect(await f.json()).toEqual({ bots: false, botMaps: [], build: "dev" });
      // A development Worker still offers the kitchen pilot (add-map-choice D2): bots are on for the
      // maps that passed, and a round with bots never resolves to the failed house.
      const fd = await worker.fetch(new Request(`${ORIGIN}/api/features`), env as unknown as Env);
      expect(await fd.json()).toEqual({ bots: true, botMaps: ["halt", "kitchen-pilot"], build: "dev" });
      const fr = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } });
      const { code: fcode, hostTicket: fticket } = (await fr.json()) as { code: string; hostTicket: string };
      const host = await connect(fcode);
      host.send({ t: "join", name: "Host", color: 0, ticket: fticket });
      const hw = await host.wait("welcome");
      expect(hw.room.level).toBe(DEFAULT_LEVEL);
      expect(hw.room.bots?.available).toBe(true);
      host.send({ t: "setBots", count: 3 });
      await host.waitFor("roomState", (m) => m.room.bots?.count === 3);
      host.send({ t: "start" });
      expect(await host.wait("error")).toMatchObject({ code: "no_map", params: { reason: "no_map_for_bots" } });
      host.send({ t: "setLevel", level: "kitchen-pilot" });
      await host.waitFor("roomState", (m) => m.room.nextLevel === "kitchen-pilot");
      host.send({ t: "start" });
      await host.waitFor("phase", (m) => m.phase === "hiding");
      expect(await inRoom(fcode, (r) => ({ level: r.engine.state!.level, bots: r.engine.state!.players.filter((p) => p.bot).length }))).toEqual({ level: "kitchen-pilot", bots: 3 });
      host.ws.close();
      resetBotLevelCheck();
      (level as { stamp: typeof saved }).stamp = { ...saved, level: "0".repeat(64) };
      expect((await checkBotLevel()).reason).toBe("level hash differs from the stamp");
    } finally {
      (level as { stamp: typeof saved }).stamp = saved;
      resetBotLevelCheck();
    }
    expect(await checkBotLevel()).toEqual({ ok: true });
  });

  it("solo map choice (add-map-choice 2.4): a named public map, «Random», and refusals by bot readiness", async () => {
    const prodEnv = { ...env, DEV: undefined } as unknown as Env;
    const solo = (body: object, e: Env = env as unknown as Env) =>
      worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 2 }, ...body }) }), e);
    const roomOf = async (res: Response) => {
      expect(res.status).toBe(200);
      const { code } = (await res.json()) as { code: string };
      return inRoom(code, (r) => ({ level: r.engine.state!.level, next: r.engine.state!.nextLevel, rng: !!r.engine.state!.mapRng }));
    };
    // A named public map, and «Random» (the room then draws at every round start).
    expect(await roomOf(await solo({ level: "grandma-house" }, prodEnv))).toEqual({ level: "grandma-house", next: "grandma-house", rng: false });
    expect(await roomOf(await solo({ level: "random" }, prodEnv))).toEqual({ level: "grandma-house", next: "random", rng: true });
    // No level: the default house. A private or unknown map on a production Worker is refused with
    // its id, never swapped for another game (review of PR #23).
    expect(await roomOf(await solo({}, prodEnv))).toEqual({ level: "grandma-house", next: "grandma-house", rng: false });
    for (const level of ["kitchen-pilot", "nowhere"]) {
      const r = await solo({ level }, prodEnv);
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: "unknown_level", level });
    }
    // A client that lacks a map's features is told to update.
    const saved = LEVELS["grandma-house"]!.features;
    (LEVELS["grandma-house"] as { features: string[] }).features = ["lift"];
    try {
      const r = await solo({ level: "grandma-house" }, prodEnv);
      expect(r.status).toBe(409);
      expect(await r.json()).toEqual({ error: "client_update", level: "grandma-house" });
      expect((await solo({ level: "grandma-house", features: ["lift"] }, prodEnv)).status).toBe(200);
    } finally {
      (LEVELS["grandma-house"] as { features: string[] }).features = saved;
    }
    // The house fails its bot contract: naming it is refused with the map id; «Random» picks only
    // among ready maps (the pilot on a development Worker) and is unavailable when none is ready.
    const level = LEVELS[DEFAULT_LEVEL]!;
    const stamp = level.stamp;
    try {
      resetBotLevelCheck();
      (level as { stamp: typeof stamp }).stamp = { ...stamp, physics: "0".repeat(64) };
      const named = await solo({ level: "grandma-house" });
      expect(named.status).toBe(503);
      expect(await named.json()).toEqual({ error: "bots_unavailable", level: "grandma-house" });
      expect(await roomOf(await solo({ level: "random" }))).toEqual({ level: "kitchen-pilot", next: "random", rng: true });
      const none = await solo({ level: "random" }, prodEnv);
      expect(none.status).toBe(503);
      expect(await none.json()).toEqual({ error: "bots_unavailable" });
    } finally {
      (level as { stamp: typeof stamp }).stamp = stamp;
      resetBotLevelCheck();
    }
  });

  it("the dev timings endpoint answers with DEV_TOOLS and is absent without it", async () => {
    const { code } = await soloRoom("seeker", 2);
    const on = await exports.default.fetch(`${ORIGIN}/api/dev/timings/${code}`);
    expect(on.status).toBe(200);
    expect(await on.json()).toMatchObject({ bots: 2 });
    const off = await worker.fetch(new Request(`${ORIGIN}/api/dev/timings/${code}`), { ...env, DEV_TOOLS: undefined } as unknown as Env);
    expect(off.status).toBe(404);
  });
});

describe("timing instrumentation in the Workers runtime (add-solo-bots 1.5)", () => {
  it("measures the clock resolution first and uses accumulated or injected timings as needed", async () => {
    const { code } = await soloRoom("seeker", 5);
    const res = await inRoom(code, async (r) => {
      // Clock resolution inside one request: distinct performance.now() values in a busy loop.
      const seen = new Set<number>();
      const t0 = performance.now();
      let x = 0;
      for (let i = 0; i < 200_000; i++) {
        x += Math.sqrt(i);
        if (i % 1000 === 0) seen.add(performance.now());
      }
      const elapsed = performance.now() - t0;
      // Fine enough means a stage of a few microseconds is measurable: under 10 us per step.
      const resolution = seen.size > 1 ? elapsed / (seen.size - 1) : Infinity;
      const fine = resolution < 0.01;
      let method = "runtime clock";
      if (!fine) {
        // Coarse or frozen clock: inject a counting test clock (each reading advances 1 us).
        let c = 0;
        r.engine.perf = () => (c += 0.001);
        method = "injected test clock";
      }
      r.engine.resetTimings();
      for (let i = 0; i < 400; i++) {
        T += 100;
        await r.onTick();
      }
      const t = await r.timings();
      return { resolution, method, distinct: seen.size, elapsed, x, t };
    });
    console.log(`Workers test runtime clock: ${res.distinct} distinct performance.now() values over ${res.elapsed.toFixed(3)} ms of busy loop (resolution ${res.resolution.toFixed(3)} ms); method: ${res.method}`);
    for (const stage of ["advance", "settle", "percepts", "planning", "brains", "intents", "snapshotBuild", "tick"]) {
      expect(res.t.stages[stage]?.count, stage).toBeGreaterThan(0);
      expect(res.t.stages[stage]!.totalMs, stage).toBeGreaterThan(0);
    }
    expect(res.t.ticks).toBe(400);
  });
});

describe("last-human grace (review finding 5)", () => {
  it("stops the 10 Hz loop and checkpoints while the last human is in grace, keeps the alarm, resumes on rejoin", async () => {
    const res = await createSolo({ solo: { role: "mouse", bots: 3, difficulty: "normal" } });
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const c = await connect(code);
    c.send({ t: "join", name: "Me", color: 0, ticket: hostTicket });
    const w = await c.wait("welcome");
    expect(await inRoom(code, (r) => r.loopRunning)).toBe(true);
    c.ws.close();
    // Wait for the close to reach the room.
    for (let i = 0; i < 100 && (await inRoom(code, (r) => r.engine.state!.players.find((p) => p.id === w.you.id)!.connected)); i++) await new Promise((r) => setTimeout(r, 10));
    const st = await inRoom(code, async (r) => {
      const ck0 = r.writes.ckpt ?? 0;
      for (let i = 0; i < 100; i++) {
        T += 100;
        await r.commit(T);
      }
      return { loop: r.loopRunning, ckpt: (r.writes.ckpt ?? 0) - ck0, alarm: r.armedAt, grace: r.engine.state!.players.find((p) => !p.bot)!.graceUntil };
    });
    expect(st.loop).toBe(false);
    expect(st.ckpt).toBe(0);
    expect(st.alarm).not.toBeNull();
    expect(st.alarm).toBeLessThanOrEqual(st.grace!);
    const back = await connect(code);
    back.send({ t: "rejoin", token: w.you.token });
    await back.wait("welcome");
    expect(await inRoom(code, (r) => r.loopRunning)).toBe(true);
    back.ws.close();
  });
});

describe("room instrumentation counters (review finding 3)", () => {
  it("counts every socket message and tick cumulatively, past the 10,000-sample percentile window", async () => {
    const { code } = await soloRoom("seeker", 1);
    const r = await inRoom(code, async (room, st) => {
      room.stopLoop();
      const ws = st.getWebSockets()[0]!;
      const m0 = (await room.timings()).messages.count;
      for (let i = 0; i < 10_050; i++) await room.webSocketMessage(ws, "x");
      for (let i = 0; i < 10_020; i++) {
        T += 1;
        await room.onTick();
      }
      return { t: await room.timings(), m0 };
    });
    expect(r.t.messages.count - r.m0).toBe(10_050);
    expect(r.t.onTick.count).toBeGreaterThanOrEqual(10_020);
  }, 120_000);
});

describe("bots in rooms with friends over sockets (add-solo-bots 3.1, 6.1)", () => {
  async function friendsRoom() {
    const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } });
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const host = await connect(code);
    host.send({ t: "join", name: "Host", color: 0, ticket: hostTicket });
    await host.wait("welcome");
    return { code, host };
  }

  it("the host adds bots, every client sees them with the settings, and a human replaces a bot in a full lobby", async () => {
    const { code, host } = await friendsRoom();
    const friend = await connect(code);
    friend.send({ t: "join", name: "Friend", color: 1 });
    await friend.wait("welcome");
    host.send({ t: "setBots", count: 8, difficulty: "easy" });
    for (let i = 0; i < 200 && (friend.last("roomState")?.room.players.filter((p) => p.bot).length ?? 0) < 8; i++) await new Promise((r) => setTimeout(r, 5));
    const rs = friend.last("roomState")!;
    expect(rs.room.players.filter((p) => p.bot)).toHaveLength(8);
    expect(rs.room.bots).toMatchObject({ available: true, count: 8, max: 8, difficulty: "easy", reservations: 0 });
    // A bot holds a color, yet the lookup offers only human colors as taken.
    const look = await exports.default.fetch(`${ORIGIN}/api/rooms/lookup`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    expect(((await look.json()) as { takenColors: number[] }).takenColors).toEqual([0, 1]);
    const third = await connect(code);
    third.send({ t: "join", name: "Third", color: 2 });
    await third.wait("welcome");
    const st = await inRoom(code, (r) => ({ n: r.engine.state!.players.length, bots: r.engine.state!.players.filter((p) => p.bot).length }));
    expect(st).toEqual({ n: 10, bots: 7 });
    expect(host.of("notice").some((n) => n.code === "left" && typeof n.params?.bot === "string")).toBe(true);
    for (const c of [host, friend, third]) c.ws.close();
  });

  it("rate-limits bot setting spam over the socket", async () => {
    const { code, host } = await friendsRoom();
    for (let i = 0; i < 5; i++) host.send({ t: "setBots", count: i + 1 });
    await host.wait("error");
    for (let i = 0; i < 100 && host.of("error").length < 4; i++) await new Promise((r) => setTimeout(r, 5));
    expect(host.of("error").map((e) => e.code)).toEqual(["rate_limited", "rate_limited", "rate_limited", "rate_limited"]);
    expect(await inRoom(code, (r) => r.engine.state!.players.filter((p) => p.bot).length)).toBe(1);
    host.ws.close();
  });

  it("with BOTS_ENABLED off, rooms show no bots and reject bot messages", async () => {
    const { code, host } = await friendsRoom();
    await inRoom(code, (r) => {
      r.engine.botsEnabled = false;
    });
    host.send({ t: "setBots", count: 3 });
    const err = await host.wait("error");
    expect(err.code).toBe("bots_unavailable");
    expect(await inRoom(code, (r) => ({ bots: r.engine.state!.players.filter((p) => p.bot).length, view: r.engine.view(r.engine.state!.hostId!, T).bots!.available }))).toEqual({ bots: 0, view: false });
    host.ws.close();
  });
});

describe("a fresh Room restart keeps valid bots (review of default-grandma-house at 85c0b89)", () => {
  /** Restarts the room as a new Durable Object instance on the same storage, after `ms` of downtime. */
  async function restart(code: string, ms: number, prep?: (st: DurableObjectState) => Promise<void>) {
    return inRoom(code, async (r, st) => {
      if (prep) await prep(st);
      await st.storage.delete("ckpt"); // no usable checkpoint: a cold restart
      T += ms;
      const Fresh = r.constructor as new (s: DurableObjectState, e: Env) => Room;
      const fresh = new Fresh(st, env as unknown as Env);
      for (let i = 0; i < 200 && !fresh.engine.state; i++) await new Promise((res) => setTimeout(res, 5));
      await (fresh as unknown as { commit(now: number): Promise<void> }).commit(T);
      return fresh;
    });
  }

  it("host + three bots in hiding, no sockets, no checkpoint: the round ends cold, all bots stay, the next round starts", async () => {
    const { code, c, me } = await soloRoom("seeker", 3);
    await c.wait("phase");
    c.ws.close();
    for (let i = 0; i < 100 && (await inRoom(code, (r) => r.engine.state!.players.find((p) => !p.bot)!.connected)); i++) await new Promise((res) => setTimeout(res, 10));
    const after = await restart(code, 5_000).then(() =>
      inRoom(code, async (_r, st) => {
        const s = (await st.storage.get<import("../../src/shared/state").RoomState>("state"))!;
        return { phase: s.phase, outcome: s.results?.outcome, players: s.players.length, bots: s.players.filter((p) => p.bot).length };
      }),
    );
    expect(after).toEqual({ phase: "results", outcome: "cold", players: 4, bots: 3 });
    // The host comes back and starts the next round with the same bots.
    const back = await inRoom(code, async (_r, st) => {
      const Fresh = _r.constructor as new (s: DurableObjectState, e: Env) => Room;
      const fresh = new Fresh(st, env as unknown as Env);
      for (let i = 0; i < 200 && !fresh.engine.state; i++) await new Promise((res) => setTimeout(res, 5));
      const tok = fresh.engine.state!.players.find((p) => p.id === me)!.tokenHash;
      expect(fresh.engine.rejoin(T, tok).ok).toBe(true);
      fresh.engine.handle(T, me, { v: 2, t: "nextRound" });
      return { phase: fresh.engine.state!.phase, bots: fresh.engine.state!.players.filter((p) => p.bot).length, enabled: fresh.engine.botsEnabled };
    });
    expect(back).toEqual({ phase: "hiding", bots: 3, enabled: true });
  });

  it("a reserved bot still leaves at a cold restart, the others stay", async () => {
    const { code, c, me } = await soloRoom("seeker", 9);
    await c.wait("phase");
    const waiter = await connect(code);
    waiter.send({ t: "join", name: "Waiter", color: 1 });
    await waiter.wait("welcome");
    const reserved = await inRoom(code, (r) => r.engine.state!.players.find((p) => p.bot?.reservedBy)!.id);
    c.ws.close();
    waiter.ws.close();
    for (let i = 0; i < 100 && (await inRoom(code, (r) => r.engine.state!.players.some((p) => !p.bot && p.connected))); i++) await new Promise((res) => setTimeout(res, 10));
    await restart(code, 5_000);
    const s = await inRoom(code, async (_r, st) => (await st.storage.get<import("../../src/shared/state").RoomState>("state"))!);
    expect(s.results?.outcome).toBe("cold");
    expect(s.players.some((p) => p.id === reserved)).toBe(false);
    expect(s.players.filter((p) => p.bot)).toHaveLength(8);
    expect(s.players.some((p) => p.id === me)).toBe(true);
  });

  it("a legacy room (no stored level) restarted mid-round adopts the house with bots allowed: the host can add bots", async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } });
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const a = await connect(code);
    a.send({ t: "join", name: "A", color: 0, ticket: hostTicket });
    const wa = await a.wait("welcome");
    const b = await connect(code);
    b.send({ t: "join", name: "B", color: 1 });
    await b.wait("welcome");
    a.send({ t: "start" });
    await a.wait("phase");
    a.ws.close();
    b.ws.close();
    for (let i = 0; i < 100 && (await inRoom(code, (r) => r.engine.state!.players.some((p) => p.connected))); i++) await new Promise((res2) => setTimeout(res2, 10));
    const st = await inRoom(code, async (r, s) => {
      const stored = (await s.storage.get<import("../../src/shared/state").RoomState>("state"))!;
      delete stored.level;
      delete stored.round!.tier;
      await s.storage.put("state", stored);
      await s.storage.delete("ckpt");
      T += 5_000;
      const Fresh = r.constructor as new (x: DurableObjectState, e: Env) => Room;
      const fresh = new Fresh(s, env as unknown as Env);
      for (let i = 0; i < 200 && !fresh.engine.state; i++) await new Promise((res2) => setTimeout(res2, 5));
      const tok = fresh.engine.state!.players.find((p) => p.id === wa.you.id)!.tokenHash;
      expect(fresh.engine.rejoin(T, tok).ok).toBe(true);
      fresh.engine.drain();
      T += 3_000;
      fresh.engine.handle(T, wa.you.id, { v: 2, t: "setBots", count: 2 });
      const errors = fresh.engine.drain().filter((o) => "to" in o && o.msg.t === "error");
      return { level: fresh.engine.state!.level, phase: fresh.engine.state!.phase, enabled: fresh.engine.botsEnabled, bots: fresh.engine.state!.players.filter((p) => p.bot).length, errors: errors.length };
    });
    expect(st).toEqual({ level: "grandma-house", phase: "results", enabled: true, bots: 2, errors: 0 });
  });
});
