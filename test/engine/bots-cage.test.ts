// Bots and the cage (OpenSpec cage-rescue): mice let their friends out when the cat seems far, one at a time; the cat goes
// to look when the door creaks, and does not stay there.
import { describe, expect, it } from "vitest";
import { cageExits } from "../../src/shared/cage";
import { BOT_CAGE, BOT_LEVEL, CAGE, NET, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import type { Body } from "../../src/shared/physics";
import type { Difficulty } from "../../src/shared/protocol";
import { rng, SeekerBrain } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import type { CagePercept, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const START = T0 + ROUND.hidingMs;

/** Bots as mice, me as a cat that stands at `cat`; one of them is in the cage from the beginning of the seeking. */
function played(cat: (e: RoomEngine) => Vec3, seconds: number, difficulty: Difficulty = "hard") {
  let n = 0;
  const map = houseNamed("house:garden-flat");
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, map, { role: "seeker", bots: 4, difficulty }).state, map, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", cage: true });
  const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
  const driver = new BotDriver();
  let most = 0;
  let creaks = 0;
  let caught: string | null = null;
  for (let now = T0; now < START + seconds * 1000 && e.inRound(); now += 50) {
    e.advance(now);
    if (now >= START) {
      const pos = cat(e);
      if (!caught) {
        const m = e.hidersInPlay()[0]!;
        caught = m.id;
        me.pos = [m.pos[0] - 0.6, m.pos[1], m.pos[2]];
        me.nextSwingAt = 0;
        e.startSwing(me, Math.PI / 2, now);
        // The net goes through nothing: over the furniture, for this one catch.
        Object.assign(m, { pos: [0, 30, 0] });
        Object.assign(me, { pos: [-0.6, 30, 0] });
        e.advance(now + NET.windUpMs);
      }
      Object.assign(me, { pos: [...pos] });
    }
    driver.tick(e, now);
    most = Math.max(most, e.players.filter((p) => p.opening).length);
    for (const o of e.out) if ("msg" in o && o.msg.t === "cage" && o.msg.event?.kind === "creak") creaks++;
    e.out = [];
  }
  return { e, me, caught: caught!, most, creaks, rescues: e.players.reduce((s, p) => s + (p.rescues ?? 0), 0) };
}

describe("bot mice", () => {
  it("let a friend out when no cat is to be seen, one of them at a time", () => {
    const { e, caught, most, rescues } = played(() => [0, 30, 0], 60);
    expect(rescues).toBe(1);
    expect(most).toBe(1);
    expect(e.player(caught)!.role).toBe("hider");
    expect(e.player(caught)!.wasCaged).toBe(true);
  });

  it("a freed one gets away from the cage", () => {
    const { e, caught } = played(() => [0, 30, 0], 75);
    const [p, c] = [e.player(caught)!.pos, e.map.cage!.pos];
    expect(Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])).toBeGreaterThan(2);
  });

  it("hold on when the cat comes too late to stop them", () => {
    let held = 0;
    const { rescues, creaks } = played((e) => {
      const p = e.players.find((x) => x.opening);
      if (p) held += 50;
      if (!p || held < CAGE.openMs - 900) return [0, 30, 0];
      // On the far side of the cage, where the one at the door looks.
      const c = e.map.cage!.pos;
      const d = Math.hypot(p.pos[0] - c[0], p.pos[2] - c[2]);
      const far = 4.5 / d;
      return [p.pos[0] + (c[0] - p.pos[0]) * far, 0, p.pos[2] + (c[2] - p.pos[2]) * far];
    }, 60);
    expect([rescues, creaks > 0]).toEqual([1, true]);
  });

  it("do not open it under the cat's nose: one that comes round the corner lets go as soon as it notices the cat", () => {
    let held = 0;
    let longest = 0;
    const { rescues } = played((e) => {
      held = e.players.some((p) => p.opening) ? held + 50 : 0;
      longest = Math.max(longest, held);
      return cageExits(e.map)[0]!.pos;
    }, 60);
    expect(rescues).toBe(0);
    expect(longest).toBeLessThanOrEqual(BOT_LEVEL.normal.reactionMs + 50);
  });
});

describe("a bot cat", () => {
  const map = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, houseNamed("house:garden-flat"), null).state, houseNamed("house:garden-flat"), { botsEnabled: true, cage: true, random: () => "x" }).map;
  const body = (): Body => ({ pos: [...map.catSpawn.pos] as Vec3, vy: 0, onGround: true });
  const percept = (now: number, b: Body, difficulty: Difficulty, cage: CagePercept): Percept => ({ phase: "seeking", now, self: { pos: b.pos, yaw: 0, onGround: true }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 2, difficulty, cage });

  it("goes to look when the door creaks, as often as its level has it, once for each time", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      let went = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const cat = new SeekerBrain(map, rng(seed * 7919));
        const b = body();
        const creak = { inside: 1, creak: 5000, can: false, opening: null };
        cat.think(percept(5000, b, d, creak), b);
        const heard = cat["knock"];
        if (heard) {
          went++;
          expect(heard.pos).toEqual(map.cage!.pos);
        }
        cat["knock"] = null;
        cat.think(percept(5000 + CAGE.openMs / 2, b, d, creak), b);
        expect(cat["knock"]).toBeNull();
      }
      expect(Math.abs(went / 300 - BOT_CAGE[d].listen)).toBeLessThan(0.09);
    }
  });
});
