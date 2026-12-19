// Golden runs (add-solo-bots 4.4): one seeded round per role and difficulty with pinned final state
// hashes, each replayed from its recorded inputs. An intentional behaviour change updates the
// pinned hashes in the same PR (`GOLDEN_PRINT=1 npx vitest run test/engine/golden.test.ts`
// prints the new ones; run it on Node 22 too: `npx -p node@22 ...`). Pinned for the kitchen pilot; levels that ship later replay-check only
// until their hashes are pinned.
import { describe, expect, it } from "vitest";
import { nextAlarmAt } from "../../src/shared/advance";
import { LEVELS } from "../../src/shared/level/levels";
import { mulberry32 } from "../../src/shared/rng";
import type { BotDifficulty } from "../../src/shared/state";
import { Recorder, replay, stateHash } from "../../src/worker/bots/replay";
import { RoomEngine } from "../../src/worker/engine";

const T0 = 1_000_000;

/**
 * The pinned final state hashes on the kitchen pilot: `${role}/${difficulty}` -> hash, per Node
 * major version (V8's Math functions may differ in the last bit between versions, and a chase
 * amplifies it). 22 is the CI runtime (.nvmrc). On other versions the runs are replay-checked only.
 */
const PINNED: Record<string, Record<string, string>> = {
  "22": {
    "seeker/easy": "9e3e7db3:10f1",
    "seeker/normal": "d0da7340:e96",
    "seeker/hard": "5dc3e874:f4e",
    "mouse/easy": "11e0ce06:e45",
    "mouse/normal": "81e2ea6a:e50",
    "mouse/hard": "973f6981:e40",
  },
  "26": {
    "seeker/easy": "9e3e7db3:10f1",
    "seeker/normal": "d0da7340:e96",
    "seeker/hard": "eeaae143:106c",
    "mouse/easy": "11e0ce06:e45",
    "mouse/normal": "81e2ea6a:e50",
    "mouse/hard": "973f6981:e40",
  },
};
const PINS = PINNED[process.versions.node.split(".")[0]!];

/**
 * A full solo round recorded like the Room drives it. `role` is the bot role under test: "seeker"
 * is a bot seeker against a still human mouse and 4 bot mice, "mouse" is 5 bot mice against a
 * human seeker that turns on the spot and steps back and forth.
 */
function golden(level: string, role: "seeker" | "mouse", difficulty: BotDifficulty) {
  const make = () => new RoomEngine({ random: mulberry32(4242) });
  const rec = new Recorder(make());
  const e = rec.e;
  let t = T0;
  e.create("GOLD", t, "th", { level, setup: { bots: 5, difficulty, role: role === "seeker" ? "mouse" : "seeker", start: true } });
  const j = e.join(t, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
  if (!j.ok) throw new Error("join");
  const me = j.playerId;
  for (let i = 0; i < 4000 && (e.state!.phase === "hiding" || e.state!.phase === "seeking"); i++) {
    t += 100;
    const ps = e.vol.pos[me];
    if (ps && e.state!.phase === "seeking" && e.state!.round!.seekerId === me) {
      // The human seeker turns on the spot and steps back and forth: a moving, looking cat.
      const sp = e.map.seekerSpawn.pos;
      e.handle(t - 37, me, { v: 2, t: "move", p: [sp[0] + Math.sin(i / 20) * 0.3, ps.pos[1], ps.pos[2]], yaw: i / 15, pitch: 0, posture: 0 });
    }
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
  return { rec: rec.rec, make, hash: stateHash(e), outcome: e.state!.results?.outcome, e };
}

describe("golden runs (4.4)", () => {
  for (const level of Object.keys(LEVELS)) {
    for (const role of ["seeker", "mouse"] as const) {
      for (const d of ["easy", "normal", "hard"] as const) {
        it(`${level}: bot ${role}, ${d}: replays identically${level === "kitchen-pilot" ? " with the pinned final hash" : ""}`, () => {
          const g = golden(level, role, d);
          if (process.env.GOLDEN_PRINT) console.log(`"${role}/${d}": "${g.hash}", // ${level} ${g.outcome}`);
          expect(g.outcome).toBeDefined();
          expect(replay(g.rec, g.make)).toEqual({ ok: true, ticks: g.rec.expected.length });
          if (level === "kitchen-pilot" && PINS && !process.env.GOLDEN_PRINT) expect(g.hash).toBe(PINS[`${role}/${d}`]);
        }, 60_000);
      }
    }
  }
});
