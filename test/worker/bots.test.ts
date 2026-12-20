import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { LEVELS } from "../../src/shared/level/levels";
import worker, { checkBotLevel, resetBotLevelCheck } from "../../src/worker/index";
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
    expect(await res.json()).toEqual({ bots: true });
  });

  it("creates a kitchen room, and the creator's join adds the bots and starts the round with one state write", async () => {
    const { code, c, writesBefore } = await soloRoom("seeker", 4);
    await c.wait("phase");
    const st = await inRoom(code, (r) => ({ level: r.engine.state!.level, phase: r.engine.state!.phase, bots: r.engine.state!.players.filter((p) => p.bot).length, writes: { ...r.writes } }));
    expect(st).toMatchObject({ level: "kitchen-pilot", phase: "hiding", bots: 4 });
    expect((st.writes.state ?? 0) - (writesBefore.state ?? 0)).toBe(1);
    const rs = c.last("roomState") ?? (await c.wait("roomState"));
    expect(rs.room.level).toBe("kitchen-pilot");
    expect(rs.room.players.filter((p) => p.bot).map((p) => p.bot)).toEqual(["bot.name.1", "bot.name.2", "bot.name.3", "bot.name.4"]);
  });

  it("starts a solo room on another shipped level when asked (the ground floor east slice), and on the bot level otherwise", async () => {
    const res = await createSolo({ solo: { role: "seeker", bots: 3, difficulty: "normal" }, level: "ground-east" });
    expect(res.status).toBe(200);
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const c = await connect(code);
    c.send({ t: "join", name: "Me", color: 0, ticket: hostTicket });
    await c.wait("welcome");
    await c.wait("phase");
    const st = await inRoom(code, (r) => ({ level: r.engine.state!.level, phase: r.engine.state!.phase, spawn: r.engine.map.seekerSpawn.pos }));
    expect(st).toMatchObject({ level: "ground-east", phase: "hiding", spawn: [-4.6, 0, 3] });
    const bad = await createSolo({ solo: { role: "seeker", bots: 1, difficulty: "normal" }, level: "no-such-level" });
    const code2 = ((await bad.json()) as { code: string }).code;
    expect(await inRoom(code2, (r) => r.engine.state!.level)).toBe("kitchen-pilot");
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
    const level = LEVELS["kitchen-pilot"]!;
    const saved = level.stamp;
    try {
      resetBotLevelCheck();
      (level as { stamp: typeof saved }).stamp = { ...saved, physics: "0".repeat(64) };
      expect(await checkBotLevel()).toEqual({ ok: false, reason: "physics hash differs from the stamp" });
      const res = await worker.fetch(new Request(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "mouse", bots: 3 } }) }), env as unknown as Env);
      expect(res.status).toBe(503);
      const f = await worker.fetch(new Request(`${ORIGIN}/api/features`), env as unknown as Env);
      expect(await f.json()).toEqual({ bots: false });
      resetBotLevelCheck();
      (level as { stamp: typeof saved }).stamp = { ...saved, level: "0".repeat(64) };
      expect((await checkBotLevel()).reason).toBe("level hash differs from the stamp");
    } finally {
      (level as { stamp: typeof saved }).stamp = saved;
      resetBotLevelCheck();
    }
    expect(await checkBotLevel()).toEqual({ ok: true });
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
