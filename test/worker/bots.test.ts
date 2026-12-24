import { env, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cageExits } from "../../src/shared/cage";
import { CAGE, NET, ROUND } from "../../src/shared/constants";
import type { Player, RoomEngine } from "../../src/worker/engine";
import type { Room } from "../../src/worker/room";
import type { SoloSettings } from "../../src/shared/protocol";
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

/** Mice caught or freed in a round: when, ms after the seeking began, and which ones (and who opened the cage), by their number among the mice. */
interface Deed {
  at: number;
  who: number[];
  by?: number;
}

/** So far ahead that no alarm of the room goes off by itself. */
const CLOCK = Date.UTC(2100, 0, 1);

/** A room of this code in which every run is the same: its clock stands until the test moves it on, and its luck comes from the code. */
async function sameRoom(code: string, solo: SoloSettings | null = null) {
  vi.useFakeTimers({ toFake: ["Date"], now: CLOCK });
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  await runInDurableObject(stub, async (room: Room) => {
    expect(await room.create(code, "ticket", solo)).toBe(true);
    let n = 0;
    Object.assign(room, { startLoop: () => undefined });
    Object.assign(room.engine!, { random: () => `${code}-${++n}` });
  });
  return { code, hostTicket: "ticket" };
}

/** Ten people in a room, in a round. */
async function friends(code: string): Promise<string> {
  const { hostTicket } = await sameRoom(code);
  const host = await joinAs(code, "P0", 0, { ticket: hostTicket });
  for (let i = 1; i < 10; i++) await joinAs(code, `P${i}`, i);
  host.c.send({ t: "start" });
  await inRound(host.c);
  return code;
}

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
    // A change of shape and of the cheese, a prank and a call of the echo is saved at once, for bots as for people; the people here make none.
    let changes = 0;
    const shapes = new Map<string, boolean>();
    let cheese = 0;
    let prank: number | null = null;
    let echo: number | null = null;
    const deeds: Deed[] = [];
    const mice = e.hidersInPlay();
    let free = mice.map(() => true);
    let rescues = mice.map(() => 0);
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
      if (e.state.phase === "seeking" || e.state.results?.outcome === "seeker") {
        const at = now - e.state.seekingStartedAt!;
        const left = mice.map((p) => e.state.phase === "seeking" && p.role === "hider");
        const who = (was: boolean) => mice.flatMap((_, i) => (free[i] === was && left[i] !== was ? [i] : []));
        const by = mice.findIndex((p, i) => (p.rescues ?? 0) > rescues[i]!);
        if (who(false).length) deeds.push({ at, who: who(false), by });
        if (who(true).length) deeds.push({ at, who: who(true) });
        free = left;
        rescues = mice.map((p) => p.rescues ?? 0);
      }
      for (const p of e.players) {
        if ((shapes.get(p.id) ?? false) !== !!p.mask) changes++;
        shapes.set(p.id, !!p.mask);
      }
    }
    ticks.sort((a, b) => a - b);
    return { writes, changes, deeds, phase: e.state.phase, players: e.state.results?.lines.length ?? 0, wallMs: performance.now() - started, median: ticks[ticks.length >> 1]!, p99: ticks[Math.floor(ticks.length * 0.99)]! };
  });
}

describe("bot cost in the Durable Object (spec bot-players, bot cost limits)", () => {
  afterEach(() => void vi.useRealTimers());

  it("a round with 1 human and 9 bots writes storage no more than 10 humans doing the same", async () => {
    const solo = await sameRoom("BCDF", { role: "seeker", bots: 9, difficulty: "hard" });
    await inRound((await joinAs(solo.code, "Me", 1, { ticket: solo.hostTicket })).c);
    const bots = await wholeRound(solo.code);

    const humans = await wholeRound(await friends("BCDG"));

    console.log(`9 bots: ${bots.writes} writes (${bots.changes} changes of shape and cheese, and pranks), whole round ${bots.wallMs.toFixed(0)} ms, tick median ${bots.median.toFixed(2)} ms, p99 ${bots.p99.toFixed(2)} ms; 10 humans: ${humans.writes} writes`);
    // Both rounds ran to their end with everyone in them.
    expect([bots.phase, bots.players, humans.phase, humans.players]).toEqual(["results", 10, "results", 10]);
    expect(bots.writes).toBeGreaterThan(0);
    expect(bots.changes).toBeGreaterThan(0);
    expect(bots.writes).toBeLessThanOrEqual(humans.writes + bots.changes);
    expect(bots.median).toBeLessThan(5);
    expect(bots.p99).toBeLessThan(12);
  }, 20_000);

  it("nor does a round with a hunting bot cat, against one where people walk about and the same mice are caught and freed", async () => {
    const solo = await sameRoom("HUNT", { role: "mouse", bots: 9, difficulty: "hard" });
    await inRound((await joinAs(solo.code, "Me", 1, { ticket: solo.hostTicket })).c);
    const bots = await wholeRound(solo.code);
    // The round has both in it.
    expect(bots.deeds.filter((d) => d.by === undefined).length).toBeGreaterThan(2);
    expect(bots.deeds.filter((d) => d.by !== undefined).length).toBeGreaterThan(0);

    const due = [...bots.deeds];
    let mice: Player[] = [];
    const humans = await wholeRound(await friends("HUNS"), (e, since, now) => {
      if (since < 0) return void (mice = e.hidersInPlay());
      // Everybody walks to and fro, reporting ten times a second.
      if (Math.floor(now / 50) % 2 === 0) for (const p of e.hidersInPlay()) e.message(p.id, { t: "move", pos: [p.pos[0], p.pos[1], p.pos[2] + (Math.floor(now / 1000) % 2 ? 0.05 : -0.05)], yaw: 0, air: false }, now);
      const next = due[0];
      const cat = e.seeker()!;
      if (!next || cat.swing) return;
      if (next.by !== undefined) {
        // This one has held on at the cage for long enough now.
        if (since < next.at) return;
        const friend = mice[next.by]!;
        friend.pos = [...cageExits(e.map)[0]!.pos];
        friend.opening = { from: [...friend.pos], at: now - CAGE.openMs, conn: friend.conn };
      } else {
        // These stand in the cat's way when the bot cat had them.
        if (since < next.at - NET.windUpMs) return;
        for (const i of next.who) mice[i]!.pos = [cat.pos[0] + Math.sin(cat.yaw), cat.pos[1], cat.pos[2] + Math.cos(cat.yaw)];
        cat.nextSwingAt = 0;
        e.startSwing(cat, cat.yaw, now);
      }
      due.shift();
    });
    console.log(`hunting bot cat: ${bots.writes} writes (${bots.changes} changes of shape), ${bots.deeds.map((d) => `${d.by === undefined ? "caught" : "freed"} ${d.who.length}`).join(", ")}, p99 ${bots.p99.toFixed(2)} ms; people: ${humans.writes} writes`);
    expect([bots.phase, humans.phase]).toEqual(["results", "results"]);
    expect(humans.deeds.map(({ who, by }) => ({ who, by }))).toEqual(bots.deeds.map(({ who, by }) => ({ who, by })));
    expect(bots.writes).toBeLessThanOrEqual(humans.writes + bots.changes);
    expect(bots.p99).toBeLessThan(12);
  }, 30_000);
});
