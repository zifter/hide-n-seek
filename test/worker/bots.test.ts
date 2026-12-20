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

describe("bot cost in the Durable Object (spec bot-players, bot cost limits)", () => {
  it("a round with 1 human and 9 bots writes storage no more than the round's own events need", async () => {
    const { code, hostTicket } = await createRoom({ role: "seeker", bots: 9, difficulty: "hard" });
    await joinAs(code, "Me", 1, { ticket: hostTicket });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    const { puts, seconds } = await runInDurableObject(stub, async (room: Room) => {
      let puts = 0;
      const storage = (room as unknown as { ctx: DurableObjectState }).ctx.storage;
      const put = storage.put.bind(storage);
      (storage as unknown as { put: typeof put }).put = ((...a: Parameters<typeof put>) => {
        puts++;
        return put(...a);
      }) as typeof put;
      const e = room.engine!;
      const t0 = Date.now();
      let now = t0;
      for (; now <= t0 + ROUND.hidingMs + e.state.seekingMs + 200 && e.state.phase !== "results"; now += 50) await room.tick(now);
      return { puts, seconds: (now - t0) / 1000 };
    });
    // Checkpoints every 5 s, two phase changes, the round end and at most one write per catch:
    // bots add nothing beyond what the same events cost with humans.
    expect(puts).toBeLessThanOrEqual(Math.ceil(seconds / 5) + 3 + 9);
  });
});
