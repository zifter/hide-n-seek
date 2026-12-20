// `npm run bots:sim`: plays seeded solo rounds with bots in Node and reports how they play, per
// level, tier and difficulty (add-solo-bots 4.x tuning, not a CI test):
// - "bot seeker": the human is an idle mouse at its spawn; a bot seeker hunts the bot mice;
// - "bot mice": the human is an idle seeker at its spawn; the bot mice hide and run cheese.
// Prints catches, deliveries, outcomes, rejected moves and stuck time.
// Usage: tsx scripts/bot-sim.ts [--level kitchen-pilot] [--seeds 10] [--bots 5] [--json out.json]
import { writeFileSync } from "node:fs";
import { nextAlarmAt } from "../src/shared/advance";
import { LEVELS } from "../src/shared/level/levels";
import { mulberry32 } from "../src/shared/rng";
import type { BotDifficulty } from "../src/shared/state";
import { RoomEngine } from "../src/worker/engine";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const levels = arg("level", Object.keys(LEVELS).join(",")).split(",");
const seeds = Number(arg("seeds", "10"));
const botCounts = arg("bots", "5").split(",").map(Number);
const out = arg("json", "");

interface Result {
  level: string;
  tier: string;
  mode: "bot seeker" | "bot mice";
  difficulty: BotDifficulty;
  bots: number;
  seed: number;
  outcome: string;
  caught: number;
  hiders: number;
  firstCatchS: number | null;
  delivered: number;
  swings: number;
  rejectedMoves: number;
  moves: number;
  pranks: number;
}

function play(level: string, mode: Result["mode"], difficulty: BotDifficulty, bots: number, seed: number): Result {
  const e = new RoomEngine({ random: mulberry32(seed) });
  let t = 1_000_000;
  e.create("SIMU", t, "th", { level, setup: { bots, difficulty, role: mode === "bot seeker" ? "mouse" : "seeker", start: true } });
  const j = e.join(t, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
  if (!j.ok) throw new Error("join failed");
  e.drain();
  e.bots.trace = [];
  const r0 = e.state!.round!;
  const tier = r0.tier ?? "?";
  const hiders = r0.hiderOrder.filter((id) => id !== j.playerId).length;
  const seekingAt = r0.seekingAt;
  let firstCatch: number | null = null;
  for (let i = 0; i < 4000 && e.state!.phase !== "results" && e.state!.phase !== "lobby"; i++) {
    t += 100;
    // The idle human: a tiny legal shuffle keeps it connected and in play.
    const ps = e.vol.pos[j.playerId];
    if (ps && e.state!.phase === "seeking") e.handle(t - 30, j.playerId, { v: 2, t: "move", p: [...ps.pos], yaw: ps.yaw, pitch: 0, posture: ps.posture });
    for (let n = 0; n < 10; n++) {
      const due = e.nextTimerAt();
      if (due === null || due > t) break;
      e.runTimers(due);
    }
    const alarm = e.state ? nextAlarmAt(e.state) : null;
    if (alarm !== null && alarm <= t) e.alarm(alarm);
    e.tick(t);
    e.drain();
    const r = e.state!.round;
    if (r && firstCatch === null && r.catches.some((c) => c.id !== j.playerId)) firstCatch = (r.catches.find((c) => c.id !== j.playerId)!.at - seekingAt) / 1000;
  }
  const res = e.state!.results;
  const trace = e.bots.trace!;
  const moves = trace.filter((x) => x.msg.t === "move");
  const caught = res ? res.entries.filter((x) => x.role === "hider" && x.status === "caught" && x.id !== j.playerId).length : 0;
  return {
    level,
    tier,
    mode,
    difficulty,
    bots,
    seed,
    outcome: res?.outcome ?? "?",
    caught,
    hiders,
    firstCatchS: firstCatch,
    delivered: res?.delivered ?? 0,
    swings: trace.filter((x) => x.msg.t === "swingStart" && x.result === "ok").length,
    rejectedMoves: moves.filter((x) => x.result !== "ok").length,
    moves: moves.length,
    pranks: trace.filter((x) => x.msg.t === "prank" && x.result === "ok").length,
  };
}

const results: Result[] = [];
for (const level of levels) {
  for (const bots of botCounts) {
    for (const mode of ["bot seeker", "bot mice"] as const) {
      for (const difficulty of ["easy", "normal", "hard"] as const) {
        const rs: Result[] = [];
        for (let s = 1; s <= seeds; s++) rs.push(play(level, mode, difficulty, bots, s));
        results.push(...rs);
        const avg = (f: (r: Result) => number) => (rs.reduce((a, r) => a + f(r), 0) / rs.length).toFixed(2);
        const outcomes: Record<string, number> = {};
        for (const r of rs) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
        const fc = rs.filter((r) => r.firstCatchS !== null).map((r) => r.firstCatchS!);
        console.log(
          `${level} tier ${rs[0]!.tier} ${bots} bots | ${mode.padEnd(10)} ${difficulty.padEnd(6)} | caught ${avg((r) => r.caught)}/${rs[0]!.hiders} | first catch ${fc.length ? (fc.reduce((a, b) => a + b, 0) / fc.length).toFixed(0) + " s" : "-"} | cheese ${avg((r) => r.delivered)} | swings ${avg((r) => r.swings)} | pranks ${avg((r) => r.pranks)} | rejected moves ${avg((r) => r.rejectedMoves)}/${avg((r) => r.moves)} | ${JSON.stringify(outcomes)}`,
        );
      }
    }
  }
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2));

// Brain test 4.1 scenario: a bot seeker against 5 scripted still mice (6 players), easy vs hard.
import("../test/engine/bot-scenarios").then(({ seekerVsStillMice }) => {
  for (const level of levels) {
    for (const d of ["easy", "normal", "hard"] as const) {
      const n = Math.max(seeds, 10);
      let sum = 0;
      for (let s = 1; s <= n; s++) sum += seekerVsStillMice(level, d, 5, s).caught;
      console.log(`${level} | bot seeker vs 5 still mice | ${d.padEnd(6)} | caught ${(sum / n).toFixed(2)}/5 over ${n} seeds`);
    }
  }
});
