// Brains at every difficulty (add-solo-bots 4.1-4.3), seeded, on the shipped bot levels. The
// difficulty ordering test needs a level with several rooms (the ground-floor slice of
// redesign-house-level, or later the full house): on the one-room kitchen pilot every seeker finds
// every mouse, so that test runs only when such a level ships.
import { describe, expect, it } from "vitest";
import { BOTS, PRANK } from "../../src/shared/constants";
import { LevelAdapter } from "../../src/shared/level/adapter";
import { LEVELS } from "../../src/shared/level/levels";
import type { TierId } from "../../src/shared/level/types";
import type { Vec3 } from "../../src/shared/map";
import { mulberry32 } from "../../src/shared/rng";
import type { BotDifficulty } from "../../src/shared/state";
import { astar } from "../../src/worker/bots/planner";
import { RoomEngine } from "../../src/worker/engine";
import { seekerVsStillMice, step, T0 } from "./bot-scenarios";

/** The bot level with the most hiding spots ("the full level" as far as it ships today). */
const FULL = Object.keys(LEVELS).sort((a, b) => LEVELS[b]!.def.spots.filter((s) => s.kind === "hide").length - LEVELS[a]!.def.spots.filter((s) => s.kind === "hide").length)[0]!;
const MULTI_ROOM = LEVELS[FULL]!.def.zones.length >= 3;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

function solo(role: "seeker" | "mouse", bots: number, difficulty: BotDifficulty, seed: number, level = "kitchen-pilot") {
  const e = new RoomEngine({ random: mulberry32(seed) });
  e.create("BRAI", T0, "th", { level, setup: { bots, difficulty, role, start: true } });
  const j = e.join(T0, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
  if (!j.ok) throw new Error("join");
  e.drain();
  e.bots.trace = [];
  return { e, me: j.playerId };
}

describe("seeker brain (4.1)", () => {
  for (const d of ["easy", "hard"] as const) {
    it(`a ${d} seeker catches a static exposed mouse`, () => {
      // One scripted mouse standing still at a hider spawn in the open.
      for (const seed of [1, 2, 3]) expect(seekerVsStillMice("kitchen-pilot", d, 1, seed).caught, `seed ${seed}`).toBe(1);
    });
  }

  it.runIf(MULTI_ROOM)(`the hard seeker finds more of 5 scripted hidden mice than the easy one (20 seeds, ${FULL})`, () => {
    let easy = 0;
    let hard = 0;
    for (let s = 1; s <= 20; s++) {
      easy += seekerVsStillMice(FULL, "easy", 5, s).caught;
      hard += seekerVsStillMice(FULL, "hard", 5, s).caught;
    }
    expect(hard).toBeGreaterThan(easy);
  }, 120_000);

  it("every seeker finds all 5 still mice in the one-room kitchen within the seeking time", () => {
    for (const d of ["easy", "normal", "hard"] as const) for (const s of [1, 2]) expect(seekerVsStillMice("kitchen-pilot", d, 5, s).caught).toBe(5);
  });

  it("an easy seeker reacts later and aims worse than a hard one (same mouse appearing in view)", () => {
    expect(BOTS.difficulty.easy.reactionMs).toBeGreaterThan(BOTS.difficulty.hard.reactionMs);
    expect(BOTS.difficulty.easy.aimErrorDeg).toBeGreaterThan(BOTS.difficulty.hard.aimErrorDeg);
  });
});

describe("mouse brain (4.2)", () => {
  it("Spread out: five mouse bots hide at five distinct spots", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      const { e, me } = solo("seeker", 5, d, 3);
      let t = T0;
      while (e.state!.phase === "hiding") step(e, (t += 100));
      const adapter = new LevelAdapter(LEVELS["kitchen-pilot"]!.def, e.state!.round!.tier as TierId);
      const spotOf = (p: Vec3) => adapter.spotsOf("hide").find((s) => flat(s.pos, p) < 0.5 && Math.abs(s.pos[1] - p[1]) < 0.4)?.id ?? null;
      const spots = e.state!.round!.hiderOrder.filter((id) => id !== me).map((id) => spotOf(e.vol.pos[id]!.pos));
      expect(spots.every((x) => x !== null), `${d}: ${spots.join(",")}`).toBe(true);
      expect(new Set(spots).size, d).toBe(5);
    }
  });

  it("Seeker approaches: a mouse bot flees from an approaching scripted seeker", () => {
    const { e, me } = solo("seeker", 1, "normal", 4);
    let t = T0;
    while (e.state!.phase === "hiding") step(e, (t += 100));
    const bot = e.state!.round!.hiderOrder[0]!;
    const start = [...e.vol.pos[bot]!.pos] as Vec3;
    // The human seeker walks straight at the mouse at walking speed.
    let fled = false;
    for (let i = 0; i < 80 && !fled; i++) {
      t += 100;
      const sp = e.vol.pos[me]!.pos;
      const tg = e.vol.pos[bot]!.pos;
      const d = flat(sp, tg);
      const k = Math.min(0.28, Math.max(0, d - 1.2)) / Math.max(d, 0.01);
      const yaw = Math.atan2(-(tg[0] - sp[0]), -(tg[2] - sp[2]));
      e.handle(t - 20, me, { v: 2, t: "move", p: [sp[0] + (tg[0] - sp[0]) * k, sp[1], sp[2] + (tg[2] - sp[2]) * k], yaw, pitch: 0, posture: 0 });
      step(e, t);
      fled = e.bots.debug(bot)!.mode === "flee";
    }
    expect(fled).toBe(true);
    for (let i = 0; i < 15; i++) step(e, (t += 100));
    expect(flat(e.vol.pos[bot]!.pos, start)).toBeGreaterThan(1);
  });

  it("Cheese run: with the seeker far and looking away, mouse bots take cheese to the hole", () => {
    let delivered = 0;
    for (const d of ["easy", "normal", "hard"] as const) {
      const { e, me } = solo("seeker", 3, d, 5);
      let t = T0;
      // The human seeker stays at its spawn, facing the wall (south).
      while (e.state!.phase === "hiding" || e.state!.phase === "seeking") {
        t += 100;
        const ps = e.vol.pos[me]!;
        if (e.state!.phase === "seeking") e.handle(t - 20, me, { v: 2, t: "move", p: [...ps.pos], yaw: Math.PI, pitch: 0, posture: 0 });
        step(e, t);
      }
      delivered += e.state!.results!.delivered;
      expect(e.state!.results!.delivered, d).toBeGreaterThan(0);
    }
    expect(delivered).toBeGreaterThan(2);
  });

  it("a carrier only uses carrierOk moves (every cheese spot to every hole, every tier)", () => {
    for (const [id, l] of Object.entries(LEVELS)) {
      for (const tier of ["S", "M", "L", "LG"] as const) {
        const a = new LevelAdapter(l.def, tier);
        for (const c of a.spotsOf("cheese")) {
          for (const h of a.spotsOf("hole")) {
            const r = astar(a, { start: c.node!, goal: h.node!, body: "mouse", carrier: true, blocked: new Set() });
            if (!r.ok) continue;
            for (const m of r.moves) expect(m.carrierOk && m.move !== "jump", `${id} ${tier} ${m.from}>${m.to}`).toBe(true);
          }
        }
      }
    }
  });

  it("a carrying bot routes on carrierOk moves only (live round)", () => {
    const { e, me } = solo("seeker", 3, "hard", 5);
    let t = T0;
    let checked = 0;
    while (e.state!.phase === "hiding" || e.state!.phase === "seeking") {
      t += 100;
      const ps = e.vol.pos[me]!;
      if (e.state!.phase === "seeking") e.handle(t - 20, me, { v: 2, t: "move", p: [...ps.pos], yaw: Math.PI, pitch: 0, posture: 0 });
      step(e, t);
      for (const p of e.vol.pieces) {
        if (p.state !== "carried" || !p.carrier) continue;
        for (const m of e.bots.debug(p.carrier)!.moves) {
          expect(m.carrierOk && m.move !== "jump").toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("ghost brain (4.3)", () => {
  it("ghost bots prank within both cooldowns and never stay within 1 m of a hiding hider for more than 2 s", () => {
    let pranks = 0;
    for (const seed of [1, 2, 3]) {
      const { e } = solo("mouse", 6, "normal", seed, FULL);
      let t = T0;
      const near = new Map<string, number>();
      const okPranks: { at: number; bot: string }[] = [];
      while (e.state!.phase === "hiding" || e.state!.phase === "seeking") {
        t += 100;
        step(e, t);
        for (const x of e.bots.trace!.splice(0)) if (x.msg.t === "prank" && x.result === "ok") okPranks.push({ at: x.at, bot: x.bot });
        const r = e.state!.round;
        if (!r || e.state!.phase !== "seeking") continue;
        const inPlay = r.hiderOrder.filter((id) => r.hiders[id]!.status === "in");
        for (const g of r.hiderOrder.filter((id) => r.hiders[id]!.status === "caught" && e.state!.players.find((p) => p.id === id)?.bot)) {
          const gp = e.vol.pos[g]!.pos;
          const close = inPlay.some((h) => {
            const hp = e.vol.pos[h]!.pos;
            return Math.hypot(gp[0] - hp[0], gp[1] - hp[1], gp[2] - hp[2]) < 1;
          });
          if (close) {
            near.set(g, (near.get(g) ?? 0) + 100);
            expect(near.get(g)!, `ghost ${g} near a hider at ${t}`).toBeLessThanOrEqual(BOTS.ghostHiderMaxMs);
          } else near.set(g, 0);
        }
      }
      okPranks.sort((a, b) => a.at - b.at);
      for (let i = 1; i < okPranks.length; i++) expect(okPranks[i]!.at - okPranks[i - 1]!.at).toBeGreaterThanOrEqual(PRANK.roomCooldownMs);
      const byBot = new Map<string, number[]>();
      for (const p of okPranks) (byBot.get(p.bot) ?? byBot.set(p.bot, []).get(p.bot)!).push(p.at);
      for (const ts of byBot.values()) for (let i = 1; i < ts.length; i++) expect(ts[i]! - ts[i - 1]!).toBeGreaterThanOrEqual(PRANK.ghostCooldownMs);
      pranks += okPranks.length;
    }
    expect(pranks).toBeGreaterThan(0);
  }, 60_000);
});
