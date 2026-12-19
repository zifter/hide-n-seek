// Golden runs (add-solo-bots 4.4): one seeded round per role and difficulty with pinned final state
// hashes, each replayed from its recorded inputs. An intentional behaviour change updates the
// pinned hashes in the same PR (`GOLDEN_PRINT=1 npx vitest run test/engine/golden.test.ts`
// prints the new ones; run it on Node 22 too: `npx -p node@22 ...`). Pinned for the kitchen pilot; levels that ship later replay-check only
// until their hashes are pinned.
import { describe, expect, it } from "vitest";
import { nextAlarmAt } from "../../src/shared/advance";
import { LEVELS } from "../../src/shared/level/levels";
import { hashString, mulberry32 } from "../../src/shared/rng";
import type { BotDifficulty } from "../../src/shared/state";
import { Recorder, replay, stateHash } from "../../src/worker/bots/replay";
import { RoomEngine } from "../../src/worker/engine";

const T0 = 1_000_000;

/**
 * The pinned hashes (final state / intent trace) on the kitchen pilot: `${role}/${difficulty}` -> hash, per Node
 * major version (V8's Math functions may differ in the last bit between versions, and a chase
 * amplifies it). 22 is the CI runtime (.nvmrc). On other versions the runs are replay-checked only.
 */
const PINNED: Record<string, Record<string, string>> = {
  "22": {
    "seeker/easy": "e6eb68c9:10f1/be182fee",
    "seeker/normal": "77fe692a:e96/15ab02c9",
    "seeker/hard": "4345beb6:f4e/69588de7",
    "mouse/easy": "df808267:e51/a75a1911",
    "mouse/normal": "036750f3:e5c/fb4da014",
    "mouse/hard": "420faa15:e43/3ab45b92",
  },
  "26": {
    "seeker/easy": "e6eb68c9:10f1/be182fee",
    "seeker/normal": "77fe692a:e96/15ab02c9",
    "seeker/hard": "c2226239:106c/8bb0b6de",
    "mouse/easy": "df808267:e51/a75a1911",
    "mouse/normal": "036750f3:e5c/fb4da014",
    "mouse/hard": "420faa15:e43/3ab45b92",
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
  // The pin covers the final state and the whole intent trace with its per-tick state hashes, so a
  // change to any bot decision fails even when the round ends the same way.
  // Numbers are rounded to 1e-4 for the hash: the last bits of Math results differ between
  // platforms (CI runs Linux x64) without changing any decision.
  const round = (_k: string, v: unknown) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v);
  const trace = (hashString(JSON.stringify(rec.rec.expected, round)) >>> 0).toString(16).padStart(8, "0");
  return { rec: rec.rec, make, hash: `${stateHash(e)}/${trace}`, outcome: e.state!.results?.outcome, e };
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
