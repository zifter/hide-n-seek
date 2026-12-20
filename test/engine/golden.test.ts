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
import { BotDriver, canonicalIntent } from "../../src/worker/bots/driver";
import type { ClientMsg } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";

const T0 = 1_000_000;

/**
 * The pinned hashes (final state / intent trace) on the kitchen pilot: `${role}/${difficulty}` -> hash, per Node
 * major version (V8's Math functions may differ in the last bit between versions, and a chase
 * amplifies it). 22 is the CI runtime (.nvmrc). On other versions the runs are replay-checked only.
 * The final state includes the memory-only award counters folded into the results (redesign-game-ui D18).
 * add-map-choice re-pinned the state halves only (the room now stores `nextLevel` and `lastLevel`);
 * every intent trace half is unchanged, so no bot decision changed.
 */
const PINNED: Record<string, Record<string, string>> = {
  "22": {
    "seeker/easy": "93d5a439:120c/273a8217",
    "seeker/normal": "10610c5d:f80/ea00523e",
    "seeker/hard": "29c86cd2:1050/1892a4f5",
    "mouse/easy": "520dc2a6:ee3/b88265be",
    "mouse/normal": "224b6a9a:ee7/a2664f29",
    "mouse/hard": "6491e4b0:eed/835344a4",
  },
  "26": {
    "seeker/easy": "93d5a439:120c/273a8217",
    "seeker/normal": "10610c5d:f80/ea00523e",
    "seeker/hard": "e9dd8322:1152/debd240b",
    "mouse/easy": "520dc2a6:ee3/b88265be",
    "mouse/normal": "224b6a9a:ee7/a2664f29",
    "mouse/hard": "6491e4b0:eed/835344a4",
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
  // The pin covers the final state and the exact intent trace (every message each bot sent, with its
  // time and the room's answer), so a change to any bot decision fails even when the round ends
  // the same way. Intents are canonical at dispatch (0.1 mm, 0.1 mrad; driver `canonicalIntent`),
  // so the trace is hashed as sent, with no further rounding.
  const intents = rec.rec.expected.map((t) => t.intents);
  const trace = (hashString(JSON.stringify(intents)) >>> 0).toString(16).padStart(8, "0");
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

describe("golden pins catch tiny intent changes (review of 4.4)", () => {
  it("intents are canonical: 0.1 mm and 0.1 mrad", () => {
    const m = canonicalIntent({ v: 2, t: "move", p: [1.23456789, 0.00004, -2.00005001], yaw: 0.00041, pitch: -0.123449, posture: 0 } as ClientMsg);
    expect(m).toEqual({ v: 2, t: "move", p: [1.2346, 0, -2.0001], yaw: 0.0004, pitch: -0.1234, posture: 0 });
    expect(canonicalIntent({ v: 2, t: "swingStart", yaw: 1.000049 })).toEqual({ v: 2, t: "swingStart", yaw: 1 });
  });

  it("one mouse move's yaw changed by 0.0004 rad fails the mouse/easy pin", () => {
    if (!PINS) return;
    const proto = BotDriver.prototype as unknown as { record: (at: number, bot: string, msg: ClientMsg, rt: unknown) => string };
    const orig = proto.record;
    let n = 0;
    proto.record = function (at, bot, msg, rt) {
      // The 500th move of the round, nudged as in the review probe.
      if (msg.t === "move" && ++n === 500) msg = { ...msg, yaw: msg.yaw + 0.0004 };
      return orig.call(this, at, bot, msg, rt);
    };
    try {
      expect(golden("kitchen-pilot", "mouse", "easy").hash).not.toBe(PINS["mouse/easy"]);
    } finally {
      proto.record = orig;
    }
    expect(golden("kitchen-pilot", "mouse", "easy").hash).toBe(PINS["mouse/easy"]);
  }, 60_000);
});
