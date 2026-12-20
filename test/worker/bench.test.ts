// Full-loop DO benchmark (add-solo-bots 1.8, D7). A real Room Durable Object plays a full kitchen
// round through the real entry points: every 100 ms each human socket's `move` goes through
// webSocketMessage (parse, handle, commit) and the snapshot tick runs as the platform runs it,
// `onTick` = engine tick + commit + every socket send. The same round is run with 1 human and 9
// bots and with 10 humans, and the whole-tick percentiles, DO wall time and writes are compared.
// The Workers test runtime clock has about 1 ms resolution, so per-tick values are quantized;
// totals over thousands of ticks are not. `npm run bench:bots` gives fine-clock numbers in Node.
import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Attachment, Room, RoomTimings } from "../../src/worker/room";
import { clock } from "../../src/worker/room";
import { connect, ORIGIN } from "./helpers";

let T = Date.now();
clock.now = () => T;

interface Result {
  label: string;
  /** Socket messages sent by the test, and how many reached the engine's handler. */
  sent: number;
  handled: number;
  /** Server-side sockets still open at the end of the round. */
  openAtEnd: number;
  ticks: number;
  outcome: string | undefined;
  wallMs: number;
  t: RoomTimings;
  writes: Record<string, number>;
}

/** What a bot room did, so a room of humans can replay it action for action. */
interface Script {
  /** Start time, state and volatile data when the round loop began. */
  t0: number;
  state: unknown;
  vol: unknown;
  /** Player ids in join order (the human first). */
  ids: string[];
  /** Per tick: every bot intent (as the client message it is). */
  intents: { bot: string; msg: object }[][];
}

/**
 * Plays the round. Every 100 ms each human socket sends a move through webSocketMessage, and with
 * `replay` the bot room's intents of that tick are sent by the matching human sockets; then the
 * timer fires if due and the full onTick runs. With `record` the round's bot intents are kept.
 */
async function play(code: string, label: string, opts: { record?: Script; replay?: Script } = {}): Promise<Result> {
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  return runInDurableObject(stub, async (r: Room, state: DurableObjectState) => {
    r.stopLoop();
    const sockets = state.getWebSockets();
    const socketOf = new Map(sockets.map((ws) => [(ws.deserializeAttachment() as Attachment).playerId!, ws]));
    if (opts.replay) {
      // Start from the bot room's state with ids mapped to these humans (same seats, spawns and seed).
      const mine = [...r.engine.state!.players].sort((x, y) => x.joinSeq - y.joinSeq);
      let sj = JSON.stringify(opts.replay.state);
      let vj = JSON.stringify(opts.replay.vol);
      opts.replay.ids.forEach((id, i) => {
        sj = sj.split(id).join(mine[i]!.id);
        vj = vj.split(id).join(mine[i]!.id);
      });
      const s2 = JSON.parse(sj) as NonNullable<Room["engine"]["state"]>;
      s2.code = r.engine.state!.code;
      for (const p of s2.players) {
        const me = mine.find((x) => x.id === p.id)!;
        p.tokenHash = me.tokenHash;
        p.epoch = me.epoch;
        p.connected = true;
        delete p.bot;
      }
      r.engine.state = s2;
      r.engine.vol = JSON.parse(vj);
      T = opts.replay.t0;
      // Checkpoint at the start, as the bot room did when its round started.
      r.engine.checkpointNow = true;
      await r.commit(T);
    }
    if (opts.record) {
      opts.record.t0 = T;
      opts.record.state = structuredClone(r.engine.state);
      opts.record.vol = structuredClone(r.engine.vol);
      opts.record.ids = [...r.engine.state!.players].sort((x, y) => x.joinSeq - y.joinSeq).map((p) => p.id);
      r.engine.bots.trace = [];
    }
    r.engine.resetTimings();
    r.resetInstrumentation();
    // Count the messages that reach the engine: a rate-limited or closed socket drops them.
    let handled = 0;
    let sent = 0;
    const handle = r.engine.handle.bind(r.engine);
    r.engine.handle = (now, id, msg) => {
      if (!r.engine.bots.inside) handled++; // socket messages only, not the bots' own intents
      handle(now, id, msg);
    };
    const send = async (ws: WebSocket, msg: object) => {
      sent++;
      await r.webSocketMessage(ws, JSON.stringify(msg));
    };
    const writes0 = { ...r.writes };
    const wall0 = performance.now();
    let ticks = 0;
    while (r.engine.state && (r.engine.state.phase === "hiding" || r.engine.state.phase === "seeking") && ticks < 3000) {
      T += 100;
      for (const [id, ws] of socketOf) {
        // When replaying, only the room's first human plays its own scripted moves; the others
        // send exactly what the bots sent.
        if (opts.replay && id !== [...r.engine.state.players].sort((x, y) => x.joinSeq - y.joinSeq)[0]!.id) continue;
        const ps = r.engine.vol.pos[id];
        if (!ps) continue;
        const dx = ticks % 2 ? 0.05 : -0.05;
        await send(ws, { v: 2, t: "move", p: [ps.pos[0] + dx, ps.pos[1], ps.pos[2]], yaw: ps.yaw, pitch: 0, posture: ps.posture });
      }
      if (opts.replay) {
        const mine = [...r.engine.state.players].sort((x, y) => x.joinSeq - y.joinSeq);
        for (const it of opts.replay.intents[ticks] ?? []) {
          const i = opts.replay.ids.indexOf(it.bot);
          await send(socketOf.get(mine[i]!.id)!, it.msg);
        }
      }
      const next = r.engine.nextTimerAt();
      if (next !== null && next <= T) await r.onTimer();
      await r.onTick();
      if (opts.record) opts.record.intents.push(r.engine.bots.trace!.splice(0).map((x) => ({ bot: x.bot, msg: x.msg })));
      ticks++;
    }
    const wallMs = performance.now() - wall0;
    const t = await r.timings();
    const writes = Object.fromEntries(Object.entries(r.writes).map(([k, v]) => [k, v - (writes0[k] ?? 0)]));
    r.engine.bots.trace = null;
    r.engine.handle = handle;
    const openAtEnd = sockets.filter((ws) => ws.readyState === 1).length;
    return { label, sent, handled, openAtEnd, ticks, outcome: r.engine.state?.results?.outcome, wallMs, t, writes };
  });
}

function report(r: Result): void {
  console.log(
    `DO benchmark ${r.label}: ${r.ticks} ticks, outcome ${r.outcome}, messages sent ${r.sent} handled ${r.handled}, sockets open ${r.openAtEnd}; whole onTick (engine + commit + sends) median ${r.t.onTick.medianMs.toFixed(2)} ms, p99 ${r.t.onTick.p99Ms.toFixed(2)} ms, total ${r.t.onTick.totalMs.toFixed(0)} ms; ` +
      `socket messages ${r.t.messages.count} total ${r.t.messages.totalMs.toFixed(0)} ms; DO wall time for the round ${r.wallMs.toFixed(0)} ms; storage writes ${JSON.stringify(r.writes)}; ` +
      `stages ${Object.entries(r.t.stages).map(([k, v]) => `${k} ${v.avgMs.toFixed(3)}`).join(", ")}`,
  );
}

async function soloRoom(role: "mouse" | "seeker", extra: { level?: string; tier?: string; features?: string[] } = {}): Promise<{ code: string; close: () => void }> {
  const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role, bots: 9, difficulty: "normal" }, ...extra }) });
  const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
  const c = await connect(code);
  c.send({ t: "join", name: "Bench", color: 0, ticket: hostTicket, ...(extra.features ? { features: extra.features } : {}) });
  await c.wait("welcome");
  return { code, close: () => c.ws.close() };
}

async function humanRoom(): Promise<{ code: string; close: () => void; clients: Awaited<ReturnType<typeof connect>>[] }> {
  const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN } });
  const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
  const clients: Awaited<ReturnType<typeof connect>>[] = [];
  for (let i = 0; i < 10; i++) {
    const c = await connect(code);
    c.send({ t: "join", name: `h${i}`, color: i, ...(i === 0 ? { ticket: hostTicket } : {}) });
    await c.wait("welcome");
    clients.push(c);
  }
  // The same kitchen level as the bot rooms.
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  await runInDurableObject(stub, (r: Room) => {
    r.engine.state!.level = "kitchen-pilot";
  });
  clients[0]!.send({ t: "start" });
  await clients[0]!.wait("phase");
  return { code, clients, close: () => clients.forEach((c) => c.ws.close()) };
}

describe("full-loop DO benchmark (add-solo-bots 1.8, review findings 7 and 4)", () => {
  it("1 human + 9 bots vs 10 humans doing exactly the same actions, full kitchen rounds, whole onTick timed", async () => {
    const results: Result[] = [];
    const mouseRoom = await soloRoom("mouse");
    results.push(await play(mouseRoom.code, "1 human (mouse) + 9 bots"));
    mouseRoom.close();
    const script: Script = { t0: 0, state: null, vol: null, ids: [], intents: [] };
    const seekerRoom = await soloRoom("seeker");
    results.push(await play(seekerRoom.code, "1 human (seeker) + 9 bots", { record: script }));
    seekerRoom.close();
    // The humans join at the replay's start time: every socket's rate window starts there, as
    // the bot room's did (joining 240 s later and rewinding the clock would leave future windows
    // and the room would close the sockets for rate limiting).
    T = script.t0;
    const humans = await humanRoom();
    results.push(await play(humans.code, "10 humans replaying the bots' actions", { replay: script }));
    const closedEarly = humans.clients.filter((c) => c.closed).map((c) => c.closed);
    humans.close();
    for (const r of results) report(r);
    const [, bots, people] = results as [Result, Result, Result];
    for (const r of results) {
      expect(r.ticks).toBeGreaterThan(300);
      expect(r.t.onTick.count).toBe(r.ticks);
      expect(r.t.onTick.p99Ms).toBeLessThan(12);
    }
    // Every socket stays open and every message reaches the engine: nothing is dropped.
    expect(closedEarly).toEqual([]);
    for (const r of results) {
      expect(r.openAtEnd).toBe(r === people ? 10 : 1);
      expect(r.handled).toBe(r.sent);
    }
    // The same actions by humans: the same round and outcome, and no more storage writes with bots
    // (D7). Bot actions of one tick commit together, while each human message commits on its own,
    // so two state changes in one tick are one write with bots and two with humans.
    expect(script.intents.flat().length).toBeGreaterThan(1000);
    expect(people.ticks).toBe(bots.ticks);
    expect(people.outcome).toBe(bots.outcome);
    for (const k of new Set([...Object.keys(bots.writes), ...Object.keys(people.writes)])) expect(bots.writes[k] ?? 0, k).toBeLessThanOrEqual(people.writes[k] ?? 0);
    expect(bots.writes.ckpt).toBe(people.writes.ckpt);
  }, 240_000);

  it("the halt's tier S with 10 players (add-halt-s-tier 3.3): the stress harness room, whole onTick timed", async () => {
    const room = await soloRoom("mouse", { level: "halt", tier: "S", features: ["belt"] });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(room.code));
    const played = await runInDurableObject(stub, (r: Room) => ({ level: r.engine.state!.level, tier: r.engine.state!.round?.tier, players: r.engine.state!.players.length }));
    expect(played).toEqual({ level: "halt", tier: "S", players: 10 });
    const r = await play(room.code, "halt S: 1 human (mouse) + 9 bots");
    room.close();
    report(r);
    expect(r.ticks).toBeGreaterThan(300);
    expect(r.t.onTick.count).toBe(r.ticks);
    expect(r.t.onTick.p99Ms).toBeLessThan(12);
    expect(r.handled).toBe(r.sent);
  }, 240_000);
});
