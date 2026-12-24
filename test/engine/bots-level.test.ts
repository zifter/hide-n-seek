// The bot level fitted to the room and the map (OpenSpec cat-by-room).
import { describe, expect, it } from "vitest";
import { BOT_LEVEL, BOT_TUNING, MOVE } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS, type HouseSize } from "../../src/shared/maps/house-variants";
import { BotDriver } from "../../src/worker/bots/driver";
import { levelFor, wayRound } from "../../src/worker/bots/level";
import type { Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const LEVELS = ["easy", "normal", "hard"] as const;
const MICE: Record<HouseSize, number[]> = { S: [1, 4], M: [5, 7], L: [8, 9] };
const rooms = [...[1, 3, 5, 9].map((mice) => ({ map: FLAT, mice })), ...HOUSE_VARIANTS.flatMap((v) => MICE[v.size].map((mice) => ({ map: houseNamed(`house:${v.id}`), mice })))];

describe("the bot level of a room", () => {
  it("is the difficulty's own for a few mice on the flat", () => {
    for (const d of LEVELS) expect(levelFor(FLAT, 2, d)).toEqual(BOT_LEVEL[d]);
  });

  it("is slower to react with many mice in few places, and only that", () => {
    for (const d of LEVELS) {
      const { reactionMs, swingDelayMs, ...rest } = levelFor(FLAT, 5, d);
      expect(reactionMs).toBeGreaterThan(BOT_LEVEL[d].reactionMs * 1.2);
      expect(rest).toEqual((({ reactionMs: _r, swingDelayMs: _s, ...own }) => own)(BOT_LEVEL[d]));
      expect(swingDelayMs).toBeGreaterThan(BOT_LEVEL[d].swingDelayMs);
      expect(levelFor(FLAT, 9, d).reactionMs).toBeLessThan(BOT_LEVEL[d].reactionMs * 1.31);
    }
  });

  it("is sharper on a long way round, and mouse bots wait longer for cheese", () => {
    const ground = houseNamed("house:ground");
    expect(wayRound(ground)).toBeGreaterThan(wayRound(FLAT) * 2);
    for (const d of LEVELS) {
      const l = levelFor(ground, 5, d);
      expect(l.reactionMs).toBeLessThan(BOT_LEVEL[d].reactionMs);
      expect(l.tailNotice).toBeGreaterThan(BOT_LEVEL[d].tailNotice);
      expect(l.cheeseCalmMs).toBeGreaterThan(BOT_LEVEL[d].cheeseCalmMs * 2);
    }
  });

  it("keeps on every map what the rules and the other bots count on", () => {
    for (const { map, mice } of rooms) {
      const [easy, normal, hard] = LEVELS.map((d) => levelFor(map, mice, d)) as [Percept["level"] & {}, Percept["level"] & {}, Percept["level"] & {}];
      for (const l of [easy, normal, hard]) {
        expect(l.chaseSpeed * MOVE.catSpeed, map.id).toBeLessThan(MOVE.mouseSpeed);
        expect(l.searchSpeed * MOVE.catSpeed, map.id).toBeLessThan(BOT_TUNING.chargeSpeed);
        for (const chance of [l.wobbleNotice, l.tailNotice]) expect(chance).toBeLessThan(1);
        for (const v of Object.values(l)) expect(Number.isFinite(v)).toBe(true);
      }
      // A harder level never reacts slower or aims worse.
      expect(normal.reactionMs, map.id).toBeLessThanOrEqual(easy.reactionMs);
      expect(hard.reactionMs, map.id).toBeLessThanOrEqual(normal.reactionMs);
      expect(normal.aimErrorDeg, map.id).toBeLessThanOrEqual(easy.aimErrorDeg);
      expect(hard.aimErrorDeg, map.id).toBeLessThanOrEqual(normal.aimErrorDeg);
    }
  });

  it("reaches the bots of a round, and stays the same when mice are caught", () => {
    const ground = houseNamed("house:ground");
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("LVLA", "ticket", T0, ground, { role: "mouse", bots: 5, difficulty: "normal" }).state, ground, { botsEnabled: true, random: () => `tok${++n}` });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    const levels = new Set<string>();
    let caught = 0;
    for (let now = T0; now < T0 + 200_000 && e.state.phase !== "results"; now += 50) {
      e.advance(now);
      d.tick(e, now);
      e.out = [];
      caught = Math.max(caught, e.players.filter((p) => p.role === "ghost" || p.role === "caged").length);
      for (const { brain } of (d as unknown as { bots: Map<string, { brain: { think: (p: Percept, ...rest: unknown[]) => unknown; spied?: boolean } }> }).bots.values()) {
        if (brain.spied) continue;
        const think = brain.think.bind(brain);
        Object.assign(brain, { spied: true, think: (p: Percept, ...rest: unknown[]) => (levels.add(JSON.stringify(p.level)), think(p, ...rest)) });
      }
    }
    expect(caught).toBeGreaterThan(0);
    expect([...levels]).toEqual([JSON.stringify(levelFor(e.map, 5, "normal"))]);
  });
});
