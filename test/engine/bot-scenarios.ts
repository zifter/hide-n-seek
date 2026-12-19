// Scripted bot scenarios shared by the brain tests and `scripts/bot-sim.ts` (add-solo-bots 4.x).
import { nextAlarmAt } from "../../src/shared/advance";
import { Posture } from "../../src/shared/constants";
import { LevelAdapter } from "../../src/shared/level/adapter";
import { LEVELS } from "../../src/shared/level/levels";
import type { TierId } from "../../src/shared/level/types";
import type { Vec3 } from "../../src/shared/map";
import { mulberry32, pickDistinct } from "../../src/shared/rng";
import { newHiderRound } from "../../src/shared/rules";
import type { BotDifficulty } from "../../src/shared/state";
import { RoomEngine } from "../../src/worker/engine";

export const T0 = 1_000_000;

/** Runs the engine like the Room: timers at their times, the alarm at deadlines, 10 Hz ticks. */
export function step(e: RoomEngine, t: number): void {
  for (let n = 0; n < 10; n++) {
    const due = e.nextTimerAt();
    if (due === null || due > t) break;
    e.runTimers(due);
  }
  const alarm = e.state ? nextAlarmAt(e.state) : null;
  if (alarm !== null && alarm <= t) e.alarm(alarm);
  e.tick(t);
  e.drain();
}

/**
 * A bot seeker against `mice` scripted human mice that stand still at distinct hiding spots
 * (one per spot), chosen by `seed`. Returns how many were caught within the seeking time.
 */
export function seekerVsStillMice(level: string, difficulty: BotDifficulty, mice: number, seed: number, limitMs = Infinity): { caught: number; seekingMs: number; tier: string } {
  const e = new RoomEngine({ random: mulberry32(seed) });
  let t = T0;
  e.create("SEEK", t, "th", { level });
  const humans: string[] = [];
  for (let i = 0; i < mice; i++) {
    const j = e.join(t, { v: 2, t: "join", name: `m${i}`, color: i }, `tok${i}`, i === 0 ? "th" : null);
    if (!j.ok) throw new Error("join");
    humans.push(j.playerId);
  }
  e.handle(t, humans[0]!, { v: 2, t: "setBots", count: 1, difficulty });
  e.handle(t, humans[0]!, { v: 2, t: "start" });
  const s = e.state!;
  const r = s.round!;
  const bot = s.players.find((p) => p.bot)!;
  // Scripted roles: the bot seeks, the humans hide (the rotation would pick a human first).
  r.seekerId = bot.id;
  r.hiderOrder = [...humans];
  r.hiders = Object.fromEntries(humans.map((id) => [id, newHiderRound()]));
  const adapter = new LevelAdapter(LEVELS[level]!.def, (r.tier ?? "S") as TierId);
  const spots = pickDistinct(adapter.spotsOf("hide"), mice, mulberry32(seed * 7 + 1));
  e.vol.pos = {};
  const sp = e.map.seekerSpawn;
  e.vol.pos[bot.id] = { pos: [...sp.pos] as Vec3, yaw: sp.yaw, pitch: 0, posture: Posture.standing, at: t, prevPosture: Posture.standing };
  humans.forEach((id, i) => {
    const p = spots[i % spots.length]!.pos;
    e.vol.pos[id] = { pos: [...p] as Vec3, yaw: 0, pitch: 0, posture: Posture.standing, at: t, prevPosture: Posture.standing };
  });
  e.drain();
  const end = r.seekingAt + Math.min(r.seekingMs, limitMs);
  while (t < end && e.state!.phase !== "results") {
    t += 100;
    step(e, t);
  }
  const res = e.state!.results;
  const caught = res ? res.entries.filter((x) => x.role === "hider" && x.status === "caught").length : (e.state!.round?.catches.length ?? 0);
  return { caught, seekingMs: r.seekingMs, tier: r.tier ?? "?" };
}
