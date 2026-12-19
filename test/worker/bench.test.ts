// Full-loop DO benchmark (add-solo-bots 1.8, D7): a real Room Durable Object with one WebSocket
// client and 9 bots plays a full round on the kitchen pilot level through the real tick. It reports
// the whole-tick median and p99, the per-stage split, the DO wall time per round and the storage
// writes. The Workers test runtime clock has about 1 ms resolution, so the per-tick numbers here
// are coarse; `npm run bench:bots` measures the same engine loop with a fine clock in Node.
import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { clock, type Room } from "../../src/worker/room";
import { connect, ORIGIN } from "./helpers";

let T = Date.now();
clock.now = () => T;

describe("full-loop DO benchmark (add-solo-bots 1.8)", () => {
  for (const role of ["mouse", "seeker"] as const) {
  it(`1 WebSocket client and 9 bots play a full kitchen round (human ${role})`, async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/rooms`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role, bots: 9, difficulty: "normal" } }) });
    const { code, hostTicket } = (await res.json()) as { code: string; hostTicket: string };
    const c = await connect(code);
    c.send({ t: "join", name: "Bench", color: 0, ticket: hostTicket });
    await c.wait("welcome");
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    const out = await runInDurableObject(stub, async (r: Room) => {
      r.stopLoop(); // the test drives the ticks
      r.engine.resetTimings();
      const writes0 = { ...r.writes };
      const wall0 = Date.now();
      let ticks = 0;
      while (r.engine.state && (r.engine.state.phase === "hiding" || r.engine.state.phase === "seeking") && ticks < 3000) {
        T += 100;
        const next = r.engine.nextTimerAt();
        if (next !== null && next <= T) await r.onTimer();
        await r.onTick();
        ticks++;
      }
      const wallMs = Date.now() - wall0;
      const t = await r.timings();
      const writes = Object.fromEntries(Object.entries(r.writes).map(([k, v]) => [k, v - (writes0[k] ?? 0)]));
      return { ticks, wallMs, t, writes, outcome: r.engine.state?.results?.outcome, players: r.engine.state?.players.length };
    });
    const stages = Object.entries(out.t.stages)
      .map(([k, v]) => `${k} ${v.avgMs.toFixed(3)} ms avg (max ${v.maxMs.toFixed(1)})`)
      .join("; ");
    console.log(
      `DO benchmark, kitchen pilot, 1 client (${role}) + 9 bots: ${out.ticks} ticks (${(out.ticks / 10).toFixed(0)} s of round), outcome ${out.outcome}; ` +
        `whole tick median ${out.t.tickMedianMs.toFixed(2)} ms, p99 ${out.t.tickP99Ms.toFixed(2)} ms (1 ms clock); DO wall time for the round ${out.wallMs} ms; ` +
        `stages: ${stages}; storage writes ${JSON.stringify(out.writes)}; planner ${JSON.stringify(out.t.planner)}`,
    );
    expect(out.ticks).toBeGreaterThan(300);
    expect(out.outcome).toBeDefined();
    expect(out.t.tickP99Ms).toBeLessThan(12);
    // Bots add no writes of their own: state writes only at phase changes, catches and the end.
    expect(out.writes.state ?? 0).toBeLessThanOrEqual(2 + 10 + 2);
    c.ws.close();
  }, 120_000);
  }
});
