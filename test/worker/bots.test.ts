import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUND } from "../../src/shared/constants";
import type { Room } from "../../src/worker/room";
import { createRoom, joinAs } from "./helpers";

describe("bots in the Room Durable Object (spec bot-players)", () => {
  it("plays a solo round with bots to the end", async () => {
    const { code, hostTicket } = await createRoom({ role: "seeker", bots: 4, difficulty: "normal" });
    const me = await joinAs(code, "Me", 1, { ticket: hostTicket });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    const moved = await runInDurableObject(stub, async (room: Room) => {
      const e = room.engine!;
      const start = e.bots().map((b) => [...b.pos]);
      const t0 = Date.now();
      const end = t0 + ROUND.hidingMs + e.state.seekingMs + 200;
      for (let now = t0; now <= end && e.state.phase !== "results"; now += 50) await room.tick(now);
      return e.bots().filter((b, i) => b.pos.some((v, k) => Math.abs(v - start[i]![k]!) > 0.5)).length;
    });
    expect(moved).toBeGreaterThanOrEqual(3);
    const res = await me.c.waitFor((m) => m.t === "room" && m.room.phase === "results");
    expect(res.t === "room" && res.room.results!.outcome).toBe("hiders");
    expect(res.t === "room" && res.room.results!.autoNextAt).not.toBeNull();
  });
});

/** Runs a whole round in the room, counting every storage write, alarms included, and each tick. */
async function wholeRound(code: string) {
  return runInDurableObject(env.ROOMS.get(env.ROOMS.idFromName(code)), async (room: Room) => {
    let writes = 0;
    const storage = (room as unknown as { ctx: DurableObjectState }).ctx.storage as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ["put", "setAlarm", "deleteAlarm", "delete"]) {
      const real = storage[name]!.bind(storage);
      storage[name] = (...a) => (writes++, real(...a));
    }
    const e = room.engine!;
    const t0 = Date.now();
    const ticks: number[] = [];
    // A change of shape is saved at once, for bots as for people; the people here make none.
    let changes = 0;
    const shapes = new Map<string, boolean>();
    const started = performance.now();
    for (let now = t0; now <= t0 + ROUND.hidingMs + e.state.seekingMs + 200 && e.state.phase !== "results"; now += 50) {
      const a = performance.now();
      await room.tick(now);
      ticks.push(performance.now() - a);
      for (const p of e.players) {
        if ((shapes.get(p.id) ?? false) !== !!p.mask) changes++;
        shapes.set(p.id, !!p.mask);
      }
    }
    ticks.sort((a, b) => a - b);
    return { writes, changes, phase: e.state.phase, players: e.state.results?.lines.length ?? 0, wallMs: performance.now() - started, median: ticks[ticks.length >> 1]!, p99: ticks[Math.floor(ticks.length * 0.99)]! };
  });
}

describe("bot cost in the Durable Object (spec bot-players, bot cost limits)", () => {
  it("a round with 1 human and 9 bots writes storage no more than 10 humans doing the same", async () => {
    const solo = await createRoom({ role: "seeker", bots: 9, difficulty: "hard" });
    await joinAs(solo.code, "Me", 1, { ticket: solo.hostTicket });
    const bots = await wholeRound(solo.code);

    const friends = await createRoom();
    const host = await joinAs(friends.code, "P0", 0, { ticket: friends.hostTicket });
    for (let i = 1; i < 10; i++) await joinAs(friends.code, `P${i}`, i);
    host.c.send({ t: "start" });
    await host.c.waitFor((m) => m.t === "room" && m.room.phase === "hiding");
    const humans = await wholeRound(friends.code);

    console.log(`9 bots: ${bots.writes} writes (${bots.changes} changes of shape), whole round ${bots.wallMs.toFixed(0)} ms, tick median ${bots.median.toFixed(2)} ms, p99 ${bots.p99.toFixed(2)} ms; 10 humans: ${humans.writes} writes`);
    // Both rounds ran to their end with everyone in them.
    expect([bots.phase, bots.players, humans.phase, humans.players]).toEqual(["results", 10, "results", 10]);
    expect(bots.writes).toBeGreaterThan(0);
    expect(bots.changes).toBeGreaterThan(0);
    expect(bots.writes).toBeLessThanOrEqual(humans.writes + bots.changes);
    expect(bots.median).toBeLessThan(5);
    expect(bots.p99).toBeLessThan(12);
  });
});
