// `npm run bench:bots`: the full room loop in Node with a fine clock (the Workers test runtime
// clock has about 1 ms resolution). Each 100 ms tick is timed end to end as the Room runs it: the
// humans' `move` messages through handle(), timer fires, the engine tick (advance, settling, bots,
// snapshot building) and the serialization of every outgoing message (the send). Runs 1 human + 9
// bots (5 seeds per human role) and 10 humans on a bot level (the kitchen pilot by default), and
// prints both. `--level <id>` picks the level; `--tier <S|M|L|LG>` forces the tier of every round;
// `--json <file>` writes the numbers.
import { writeFileSync } from "node:fs";
import { mulberry32 } from "../src/shared/rng";
import { RoomEngine } from "../src/worker/engine";
// The simulated humans declare what the real client supports (the halt needs "belt"), or map
// choice would quietly play the default house instead.
import { CLIENT_FEATURES } from "../src/client/net/client-features";

const q = (a: number[], f: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))]! : 0;
};

interface Run {
  label: string;
  seed: number;
  ticks: number;
  outcome: string | undefined;
  tickMs: number[];
  botMs: number[];
  sendBytes: number;
}

const LEVEL = (() => {
  const i = process.argv.indexOf("--level");
  return i > 0 ? process.argv[i + 1]! : "kitchen-pilot";
})();

/** `--tier S`: every round plays that tier (the stress harness of add-halt-s-tier 3.2). */
const TIER = (() => {
  const i = process.argv.indexOf("--tier");
  const t = i > 0 ? process.argv[i + 1] : undefined;
  return t === "S" || t === "M" || t === "L" || t === "LG" ? t : undefined;
})();

const played = new Set<string>();

const BOT_STAGES = ["percepts", "planning", "brains", "intents"] as const;

function runOnce(kind: "mouse" | "seeker" | "humans", seed: number): Run {
  const e = new RoomEngine({ random: mulberry32(seed), ...(TIER ? { forceTier: TIER } : {}) });
  let t = 1_000_000;
  const humans: string[] = [];
  if (kind === "humans") {
    e.create("BNCH", t, "th", { level: LEVEL });
    for (let i = 0; i < 10; i++) {
      const j = e.join(t, { v: 2, t: "join", name: `h${i}`, color: i, features: [...CLIENT_FEATURES] }, `tok${i}`, i === 0 ? "th" : null);
      if (j.ok) humans.push(j.playerId);
    }
    e.handle(t, humans[0]!, { v: 2, t: "start" });
  } else {
    e.create("BNCH", t, "th", { level: LEVEL, setup: { bots: 9, difficulty: "normal", role: kind, start: true } });
    const j = e.join(t, { v: 2, t: "join", name: "Human", color: 0, features: [...CLIENT_FEATURES] }, "tok", "th");
    if (j.ok) humans.push(j.playerId);
  }
  e.drain();
  // The level and tier actually played (a map the clients cannot play falls back to the default).
  played.add(`${e.state?.level} ${e.state?.round?.tier}`);
  e.resetTimings();
  const tickMs: number[] = [];
  const botMs: number[] = [];
  let sendBytes = 0;
  let ticks = 0;
  const botTotal = () => BOT_STAGES.reduce((a, k) => a + (e.timings.get(k)?.totalMs ?? 0), 0);
  while (e.state && (e.state.phase === "hiding" || e.state.phase === "seeking") && ticks < 3000) {
    t += 100;
    const t0 = performance.now();
    for (const id of humans) {
      const ps = e.vol.pos[id];
      if (ps) e.handle(t - 30, id, { v: 2, t: "move", p: [ps.pos[0] + (ticks % 2 ? 0.05 : -0.05), ps.pos[1], ps.pos[2]], yaw: ps.yaw, pitch: 0, posture: ps.posture });
    }
    const due = e.nextTimerAt();
    if (due !== null && due <= t) e.runTimers(due);
    const b0 = botTotal();
    e.tick(t);
    const b1 = botTotal();
    for (const o of e.drain()) if ("msg" in o) sendBytes += JSON.stringify(o.msg).length;
    tickMs.push(performance.now() - t0);
    botMs.push(b1 - b0);
    ticks++;
  }
  return { label: kind === "humans" ? "10 humans" : `1 human (${kind}) + 9 bots`, seed, ticks, outcome: e.state?.results?.outcome, tickMs, botMs, sendBytes };
}

const runs: Run[] = [];
for (const kind of ["mouse", "seeker", "humans"] as const) for (const seed of [1, 2, 3, 4, 5]) runs.push(runOnce(kind, seed));
console.log(`level ${LEVEL}${TIER ? ` (forced tier ${TIER})` : ""}; played: ${[...played].join(", ")}`);
console.log("run | seed | ticks | outcome | tick median ms | tick p99 ms | bots median ms | sent KB per tick");
for (const r of runs) console.log(`${r.label} | ${r.seed} | ${r.ticks} | ${r.outcome} | ${q(r.tickMs, 0.5).toFixed(3)} | ${q(r.tickMs, 0.99).toFixed(3)} | ${q(r.botMs, 0.5).toFixed(3)} | ${(r.sendBytes / r.ticks / 1024).toFixed(1)}`);
const summary: Record<string, { ticks: number; tickMedian: number; tickP99: number; tickMax: number; botsMedian: number; botsP99: number; cpuPer240s: number }> = {};
for (const label of [...new Set(runs.map((r) => r.label))]) {
  const rs = runs.filter((r) => r.label === label);
  const all = rs.flatMap((r) => r.tickMs);
  const bots = rs.flatMap((r) => r.botMs);
  summary[label] = { ticks: all.length, tickMedian: q(all, 0.5), tickP99: q(all, 0.99), tickMax: Math.max(...all), botsMedian: q(bots, 0.5), botsP99: q(bots, 0.99), cpuPer240s: (all.reduce((a, b) => a + b, 0) / all.length) * 2400 };
  const s = summary[label]!;
  console.log(`${label}: ${s.ticks} ticks; whole tick median ${s.tickMedian.toFixed(3)} ms, p99 ${s.tickP99.toFixed(3)} ms, max ${s.tickMax.toFixed(2)} ms; bots median ${s.botsMedian.toFixed(3)} ms, p99 ${s.botsP99.toFixed(3)} ms; CPU per 240 s round ${s.cpuPer240s.toFixed(0)} ms`);
}
const botRuns = runs.filter((r) => r.label !== "10 humans");
const all = botRuns.flatMap((r) => r.tickMs);
const bots = botRuns.flatMap((r) => r.botMs);
const ok = q(all, 0.5) <= 5 && q(all, 0.99) <= 12 && q(bots, 0.5) <= 3;
console.log(`budget with bots (D7: tick <= 5 ms median, <= 12 ms p99, bots <= 3 ms median): ${ok ? "met" : "NOT met"}`);
const at = process.argv.indexOf("--json");
if (at > 0) writeFileSync(process.argv[at + 1]!, JSON.stringify({ summary, runs: runs.map(({ tickMs: _t, botMs: _b, ...r }) => r) }, null, 2));
if (!ok) process.exit(1);
