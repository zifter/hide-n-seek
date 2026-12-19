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
  /** Accepted bot intents that change persisted state as the same human message would (disguise, undisguise, cheese delivery). */
  stateActions: number;
  ticks: number;
  outcome: string | undefined;
  wallMs: number;
  t: RoomTimings;
  writes: Record<string, number>;
}

/** Plays the round: humans' moves through the socket handler, then the full onTick. */
async function play(code: string, label: string): Promise<Result> {
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  return runInDurableObject(stub, async (r: Room, state: DurableObjectState) => {
    r.stopLoop();
    r.engine.resetTimings();
    r.onTickMs = [];
    r.messageMs = [];
    r.engine.bots.trace = [];
    const writes0 = { ...r.writes };
    const sockets = state.getWebSockets();
    const wall0 = performance.now();
    let ticks = 0;
    while (r.engine.state && (r.engine.state.phase === "hiding" || r.engine.state.phase === "seeking") && ticks < 3000) {
      T += 100;
      for (const ws of sockets) {
        const a = ws.deserializeAttachment() as Attachment | null;
        const ps = a?.playerId ? r.engine.vol.pos[a.playerId] : undefined;
        if (!ps) continue;
        const dx = ticks % 2 ? 0.05 : -0.05;
        await r.webSocketMessage(ws, JSON.stringify({ v: 1, t: "move", p: [ps.pos[0] + dx, ps.pos[1], ps.pos[2]], yaw: ps.yaw, pitch: 0, posture: ps.posture }));
      }
      const next = r.engine.nextTimerAt();
      if (next !== null && next <= T) await r.onTimer();
      await r.onTick();
      ticks++;
    }
    const wallMs = performance.now() - wall0;
    const t = await r.timings();
    const writes = Object.fromEntries(Object.entries(r.writes).map(([k, v]) => [k, v - (writes0[k] ?? 0)]));
    const stateActions = r.engine.bots.trace.filter((x) => x.result === "ok" && (x.msg.t === "disguise" || x.msg.t === "undisguise" || x.msg.t === "takeCommit")).length;
    r.engine.bots.trace = null;
    return { label, stateActions, ticks, outcome: r.engine.state?.results?.outcome, wallMs, t, writes };
  });
}

function report(r: Result): void {
  console.log(
    `DO benchmark ${r.label}: ${r.ticks} ticks, outcome ${r.outcome}, state-changing bot actions ${r.stateActions}; whole onTick (engine + commit + sends) median ${r.t.onTick.medianMs.toFixed(2)} ms, p99 ${r.t.onTick.p99Ms.toFixed(2)} ms, total ${r.t.onTick.totalMs.toFixed(0)} ms; ` +
      `socket messages ${r.t.messages.count} total ${r.t.messages.totalMs.toFixed(0)} ms; DO wall time for the round ${r.wallMs.toFixed(0)} ms; storage writes ${JSON.stringify(r.writes)}; ` +
      `stages ${Object.entries(r.t.stages).map(([k, v]) => `${k} ${v.avgMs.toFixed(3)}`).join(", ")}`,
  );
}

async function soloRoom(role: "mouse" | "seeker"): Promise<{ code: string; close: () => void }> {
  const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role, bots: 9, difficulty: "normal" } }) });
  const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
  const c = await connect(code);
  c.send({ t: "join", name: "Bench", color: 0, ticket: hostTicket });
  await c.wait("welcome");
  return { code, close: () => c.ws.close() };
}

async function humanRoom(): Promise<{ code: string; close: () => void }> {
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
  return { code, close: () => clients.forEach((c) => c.ws.close()) };
}

describe("full-loop DO benchmark (add-solo-bots 1.8, review finding 7)", () => {
  it("1 human + 9 bots vs 10 humans, full kitchen rounds, whole onTick timed", async () => {
    const results: Result[] = [];
    for (const role of ["mouse", "seeker"] as const) {
      const room = await soloRoom(role);
      results.push(await play(room.code, `1 human (${role}) + 9 bots`));
      room.close();
    }
    const humans = await humanRoom();
    results.push(await play(humans.code, "10 humans"));
    humans.close();
    for (const r of results) report(r);
    const [, botsFull, people] = results as [Result, Result, Result];
    for (const r of results) {
      expect(r.ticks).toBeGreaterThan(300);
      expect(r.t.onTick.count).toBe(r.ticks);
      expect(r.t.onTick.p99Ms).toBeLessThan(12);
    }
    // Same round length: bots cost no more storage writes than ten humans doing the same actions.
    // An accepted disguise costs a human the same three state writes: the disguise, its end at
    // 45 s and the charge returning at 60 s (the twin-engine test shows identical state for
    // identical messages).
    expect(botsFull.ticks).toBe(people.ticks);
    expect(botsFull.writes.state ?? 0).toBeLessThanOrEqual((people.writes.state ?? 0) + 3 * botsFull.stateActions);
    expect(botsFull.writes.ckpt ?? 0).toBeLessThanOrEqual(people.writes.ckpt ?? 0);
    expect(botsFull.writes.alarm ?? 0).toBeLessThanOrEqual(people.writes.alarm ?? 0);
  }, 180_000);
});
