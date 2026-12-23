import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { NET, ROUND } from "../../src/shared/constants";
import type { RoomEngine } from "../../src/worker/engine";
import type { Room } from "../../src/worker/room";
import { createRoom, joinAs, type Client } from "./helpers";

/** The round begins once everybody has said that the map is loaded. */
const inRound = (c: Client) => c.waitFor((m) => m.t === "room" && m.room.phase === "hiding");

describe("bots in the Room Durable Object (spec bot-players)", () => {
  it("plays a solo round with bots to the end", async () => {
    const { code, hostTicket } = await createRoom({ role: "seeker", bots: 4, difficulty: "normal" });
    const me = await joinAs(code, "Me", 1, { ticket: hostTicket });
    await inRound(me.c);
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
    expect(res.t === "room" && res.room.results!.outcome).toMatch(/^(hiders|cheese)$/);
    expect(res.t === "room" && res.room.results!.autoNextAt).not.toBeNull();
  });
});

/** Runs a whole round in the room, counting every storage write, alarms included, and each tick. */
async function wholeRound(code: string, before: (e: RoomEngine, sinceSeeking: number, now: number) => void = () => undefined) {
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
    // A change of shape and of the cheese, a prank, a call of the echo and an opened cage is saved at once, for bots as for people; the people here make none.
    let changes = 0;
    const shapes = new Map<string, boolean>();
    let cheese = 0;
    let prank: number | null = null;
    let echo: number | null = null;
    let rescues = 0;
    const started = performance.now();
    for (let now = t0; now <= t0 + ROUND.hidingMs + e.state.seekingMs + 200 && e.state.phase !== "results"; now += 50) {
      before(e, now - (e.state.seekingStartedAt ?? Infinity), now);
      const a = performance.now();
      await room.tick(now);
      ticks.push(performance.now() - a);
      const pieces = e.state.cheese.reduce((n, c) => n + c.version, 0);
      changes += Math.max(0, pieces - cheese);
      cheese = pieces;
      const last = e.state.pranks?.last ?? null;
      if (last !== prank && last !== null) changes++;
      prank = last;
      const call: number | null = e.state.echo?.wave?.at ?? echo;
      if (call !== echo) changes++;
      echo = call;
      const opened = e.players.reduce((n, p) => n + (p.rescues ?? 0), 0);
      changes += Math.max(0, opened - rescues);
      rescues = opened;
      for (const p of e.players) {
        if ((shapes.get(p.id) ?? false) !== !!p.mask) changes++;
        shapes.set(p.id, !!p.mask);
      }
    }
    ticks.sort((a, b) => a - b);
    const caughtAt = (e.state.results?.lines ?? []).flatMap((l) => (l.caughtAt === null ? [] : [l.caughtAt])).sort((a, b) => a - b);
    return { writes, changes, caughtAt, phase: e.state.phase, players: e.state.results?.lines.length ?? 0, wallMs: performance.now() - started, median: ticks[ticks.length >> 1]!, p99: ticks[Math.floor(ticks.length * 0.99)]! };
  });
}

describe("bot cost in the Durable Object (spec bot-players, bot cost limits)", () => {
  it("a round with 1 human and 9 bots writes storage no more than 10 humans doing the same", async () => {
    const solo = await createRoom({ role: "seeker", bots: 9, difficulty: "hard" });
    await inRound((await joinAs(solo.code, "Me", 1, { ticket: solo.hostTicket })).c);
    const bots = await wholeRound(solo.code);

    const friends = await createRoom();
    const host = await joinAs(friends.code, "P0", 0, { ticket: friends.hostTicket });
    for (let i = 1; i < 10; i++) await joinAs(friends.code, `P${i}`, i);
    host.c.send({ t: "start" });
    await inRound(host.c);
    const humans = await wholeRound(friends.code);

    console.log(`9 bots: ${bots.writes} writes (${bots.changes} changes of shape and cheese, and pranks), whole round ${bots.wallMs.toFixed(0)} ms, tick median ${bots.median.toFixed(2)} ms, p99 ${bots.p99.toFixed(2)} ms; 10 humans: ${humans.writes} writes`);
    // Both rounds ran to their end with everyone in them.
    expect([bots.phase, bots.players, humans.phase, humans.players]).toEqual(["results", 10, "results", 10]);
    expect(bots.writes).toBeGreaterThan(0);
    expect(bots.changes).toBeGreaterThan(0);
    expect(bots.writes).toBeLessThanOrEqual(humans.writes + bots.changes);
    expect(bots.median).toBeLessThan(5);
    expect(bots.p99).toBeLessThan(12);
  }, 20_000);

  it("nor does a round with a hunting bot cat, against one where people walk about and are caught as often", async () => {
    const solo = await createRoom({ role: "mouse", bots: 9, difficulty: "hard" });
    await inRound((await joinAs(solo.code, "Me", 1, { ticket: solo.hostTicket })).c);
    const bots = await wholeRound(solo.code, (e, since, now) => {
      // In some rounds the cat finds nobody before the mice are away with the cheese: one runs into its net.
      const cat = e.seeker()!;
      if (since < 10_000 || e.hidersInPlay().length < 9 || cat.swing || now < cat.nextSwingAt) return;
      e.hidersInPlay()[0]!.pos = [cat.pos[0] + Math.sin(cat.yaw), cat.pos[1], cat.pos[2] + Math.cos(cat.yaw)];
      e.startSwing(cat, cat.yaw, now);
    });
    expect(bots.caughtAt.length).toBeGreaterThan(0);

    const friends = await createRoom();
    const host = await joinAs(friends.code, "P0", 0, { ticket: friends.hostTicket });
    for (let i = 1; i < 10; i++) await joinAs(friends.code, `P${i}`, i);
    host.c.send({ t: "start" });
    await inRound(host.c);
    const due = [...bots.caughtAt];
    const humans = await wholeRound(friends.code, (e, since, now) => {
      // Everybody walks to and fro, reporting ten times a second.
      if (Math.floor(now / 50) % 2 === 0) for (const p of e.hidersInPlay()) e.message(p.id, { t: "move", pos: [p.pos[0], p.pos[1], p.pos[2] + (Math.floor(now / 1000) % 2 ? 0.05 : -0.05)], yaw: 0, air: false }, now);
      if (!due.length || since < due[0]! - NET.windUpMs) return;
      const cat = e.seeker()!;
      if (cat.swing || now < cat.nextSwingAt) return;
      // Mice stand in the cat's way when the bot cat had them.
      const together = due.filter((t) => t === due[0]).length;
      due.splice(0, together);
      for (const p of e.hidersInPlay().slice(0, together)) p.pos = [cat.pos[0] + Math.sin(cat.yaw), cat.pos[1], cat.pos[2] + Math.cos(cat.yaw)];
      e.startSwing(cat, cat.yaw, now);
    });
    console.log(`hunting bot cat: ${bots.writes} writes (${bots.changes} changes of shape), ${bots.caughtAt.length} caught, p99 ${bots.p99.toFixed(2)} ms; people: ${humans.writes} writes, ${humans.caughtAt.length} caught`);
    expect([bots.phase, humans.phase]).toEqual(["results", "results"]);
    expect(humans.caughtAt.length).toBe(bots.caughtAt.length);
    expect(bots.writes).toBeLessThanOrEqual(humans.writes + bots.changes);
    expect(bots.p99).toBeLessThan(12);
  }, 30_000);
});
