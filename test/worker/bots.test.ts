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
