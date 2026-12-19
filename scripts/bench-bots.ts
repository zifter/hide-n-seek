// `npm run bench:bots`: the full engine loop (advance, settling, bots, snapshot building) with 1
// human and 9 bots on the kitchen pilot, timed with a fine clock in Node (the Workers test runtime
// clock has about 1 ms resolution). Several seeds per human role; prints the whole-tick median and
// p99, the bot share and the per-stage split. `--json <file>` writes the numbers.
import { writeFileSync } from "node:fs";
import { mulberry32 } from "../src/shared/rng";
import { RoomEngine } from "../src/worker/engine";

const q = (a: number[], f: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))]! : 0;
};

interface Run {
  role: string;
  seed: number;
  ticks: number;
  outcome: string | undefined;
  tickMs: number[];
  botMs: number[];
  stages: Record<string, number>;
}

function runOnce(role: "mouse" | "seeker", seed: number): Run {
  const e = new RoomEngine({ random: mulberry32(seed) });
  let t = 1_000_000;
  e.create("BNCH", t, "th", { level: "kitchen-pilot", setup: { bots: 9, difficulty: "normal", role, start: true } });
  e.join(t, { v: 1, t: "join", name: "Human", color: 0 }, "tok", "th");
  e.drain();
  e.resetTimings();
  const botMs: number[] = [];
  let ticks = 0;
  while (e.state && (e.state.phase === "hiding" || e.state.phase === "seeking") && ticks < 3000) {
    t += 100;
    e.runTimers(t);
    const before = ["percepts", "planning", "brains", "intents"].reduce((a, k) => a + (e.timings.get(k as never)?.totalMs ?? 0), 0);
    e.tick(t);
    const after = ["percepts", "planning", "brains", "intents"].reduce((a, k) => a + (e.timings.get(k as never)?.totalMs ?? 0), 0);
    botMs.push(after - before);
    e.drain();
    ticks++;
  }
  const stages = Object.fromEntries([...e.timings].map(([k, v]) => [k, v.totalMs / Math.max(1, ticks)]));
  return { role, seed, ticks, outcome: e.state?.results?.outcome, tickMs: [...e.tickMs], botMs, stages };
}

const runs: Run[] = [];
for (const role of ["mouse", "seeker"] as const) for (const seed of [1, 2, 3, 4, 5]) runs.push(runOnce(role, seed));
const all = runs.flatMap((r) => r.tickMs);
const bots = runs.flatMap((r) => r.botMs);
console.log("role | seed | ticks | outcome | tick median ms | tick p99 ms | bots median ms");
for (const r of runs) console.log(`${r.role} | ${r.seed} | ${r.ticks} | ${r.outcome} | ${q(r.tickMs, 0.5).toFixed(3)} | ${q(r.tickMs, 0.99).toFixed(3)} | ${q(r.botMs, 0.5).toFixed(3)}`);
const stageNames = Object.keys(runs[0]!.stages);
const stageAvg = Object.fromEntries(stageNames.map((k) => [k, runs.reduce((a, r) => a + (r.stages[k] ?? 0) * r.ticks, 0) / runs.reduce((a, r) => a + r.ticks, 0)]));
console.log(`all ticks: ${all.length}; whole tick median ${q(all, 0.5).toFixed(3)} ms, p99 ${q(all, 0.99).toFixed(3)} ms, max ${Math.max(...all).toFixed(3)} ms; bots median ${q(bots, 0.5).toFixed(3)} ms, p99 ${q(bots, 0.99).toFixed(3)} ms`);
console.log(`per-tick stage averages (ms): ${Object.entries(stageAvg).map(([k, v]) => `${k} ${v.toFixed(4)}`).join(", ")}`);
const budget = { tickMedian: 5, tickP99: 12, botsMedian: 3 };
const ok = q(all, 0.5) <= budget.tickMedian && q(all, 0.99) <= budget.tickP99 && q(bots, 0.5) <= budget.botsMedian;
console.log(`budget (D7: tick <= 5 ms median, <= 12 ms p99, bots <= 3 ms median): ${ok ? "met" : "NOT met"}`);
const at = process.argv.indexOf("--json");
if (at > 0) writeFileSync(process.argv[at + 1]!, JSON.stringify({ tickMedian: q(all, 0.5), tickP99: q(all, 0.99), botsMedian: q(bots, 0.5), botsP99: q(bots, 0.99), stageAvg, runs: runs.map(({ tickMs: _t, botMs: _b, ...r }) => r) }, null, 2));
if (!ok) process.exit(1);
