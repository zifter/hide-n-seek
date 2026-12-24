// Bots and the cat's echo (OpenSpec echolocation): the cat calls it and follows what it shows, mice hear it.
import { describe, expect, it } from "vitest";
import { BOT_ECHO, ECHO, ROUND } from "../../src/shared/constants";
import type { Box, Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import type { Difficulty } from "../../src/shared/protocol";
import type { Body } from "../../src/shared/physics";
import { MouseBrain, rng, SeekerBrain, type SpotClaims } from "../../src/worker/bots/brain";
import { BotDriver } from "../../src/worker/bots/driver";
import type { EchoPercept, ObjectObservation, Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const at = (pos: Vec3): Body => ({ pos: [...pos] as Vec3, vy: 0, onGround: true });
const quiet: EchoPercept = { ready: false, found: [], wave: null };
const percept = (now: number, body: Body, echo: EchoPercept, more: Partial<Percept> = {}): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw: 0, onGround: true }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal", echo, ...more });
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Shows a cat one wave with these finds and lets it think until the wave is over. */
function shown(difficulty: Difficulty, spots: Vec3[], mice: Vec3[] = []) {
  const cat = new SeekerBrain(MAP, rng(5));
  const body = at(MAP.catSpawn.pos);
  const found = [{ at: 1000, mice, spots }];
  for (let now = 1000; now <= 1000 + ECHO.waveMs; now += 50) cat["watchEcho"](percept(now, body, { ...quiet, found }, { difficulty }), { ...quiet, found: now < 1000 + ECHO.showMs ? found : [] }, body.pos);
  return { cat, body };
}

describe("a bot cat", () => {
  it("goes to the nearest of what the echo showed", () => {
    const places = MAP.hidingSpots.slice(0, 5).map((s) => s.pos).sort((a, b) => dist(a, MAP.catSpawn.pos) - dist(b, MAP.catSpawn.pos));
    for (const d of ["easy", "normal", "hard"] as const) {
      const { cat } = shown(d, places);
      expect(places).toContainEqual(cat["knock"]!.pos);
      expect(cat["blur"]!.pos).toEqual(cat["knock"]!.pos);
      // The same finds are still on its screen: they are not news.
      cat["watchEcho"](percept(2250, at(MAP.catSpawn.pos), quiet, { difficulty: d }), { ...quiet, found: [{ at: 1000, mice: [], spots: places }] }, MAP.catSpawn.pos);
      expect(cat["echoed"]).toBeNull();
    }
  });

  it("thinks once about every object in a spot, real or not, and about none outside", () => {
    const spot: Vec3 = [...MAP.hidingSpots[0]!.pos];
    const object = (pos: Vec3, track: number): ObjectObservation => ({ pos, yaw: 0, box: { min: pos, max: [pos[0] + 0.1, pos[1] + 0.1, pos[2] + 0.1] } as Box, track, wobble: null, tail: false });
    const near: Vec3 = [spot[0] + 0.7, spot[1], spot[2]];
    const outside: Vec3 = [spot[0] + 1.3, spot[1], spot[2]];
    let suspects = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { cat, body } = shown("normal", [spot]);
      Object.assign(cat, { random: rng(seed * 7919) });
      const look = (now: number, track: number) => cat["watchObjects"](percept(now, body, quiet, { objects: [object(near, track), object(outside, track + 1)] }), body.pos);
      const first = look(2300, 1);
      if (first) expect(first.pos).toEqual(near);
      if (first) suspects++;
      // Out of view and back under another number: it has thought about that place.
      cat["watchObjects"](percept(2400, body, quiet), body.pos);
      expect(look(2500, 11)).toBeUndefined();
    }
    expect(suspects / 300).toBeGreaterThan(BOT_ECHO.normal.suspect - 0.06);
    expect(suspects / 300).toBeLessThan(BOT_ECHO.normal.suspect + 0.06);
  });

  it("does not take the objects beside a mouse in its own shape for that mouse", () => {
    const mouse: Vec3 = [...MAP.hidingSpots[0]!.pos];
    const pos: Vec3 = [mouse[0] + 0.4, mouse[1], mouse[2]];
    const { cat, body } = shown("hard", [], [mouse]);
    const beside: ObjectObservation = { pos, yaw: 0, box: { min: pos, max: [pos[0] + 0.1, pos[1] + 0.1, pos[2] + 0.1] } as Box, track: 1, wobble: null, tail: false };
    expect(cat["knock"]!.pos).toEqual(mouse);
    expect(cat["watchObjects"](percept(2300, body, quiet, { difficulty: "hard", objects: [beside] }), body.pos)).toBeUndefined();
  });

  it("calls in every seeking phase, never sooner than the rest allows, and is given spots, not places", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      let n = 0;
      const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 4, difficulty }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, echo: true });
      const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
      const driver = new BotDriver();
      const calls: number[] = [];
      for (let now = T0; now < T0 + ROUND.hidingMs + 80_000 && e.inRound(); now += 50) {
        e.advance(now);
        // I stay out of its reach.
        me.pos = [0, 20, 0];
        driver.tick(e, now);
        for (const o of e.out) if ("msg" in o && o.msg.t === "echo") calls.push(now);
        e.out = [];
      }
      expect(calls.length).toBeGreaterThan(0);
      calls.slice(1).forEach((t, i) => expect(t - calls[i]!).toBeGreaterThanOrEqual(ECHO.cooldownMs));
    }
  }, 30_000);
});

describe("a bot mouse", () => {
  const claims: SpotClaims = { claim: () => undefined, takenBy: () => null, run: () => false, home: () => undefined, light: () => false, rescue: { run: () => true, home: () => undefined }, leave: () => undefined };
  /** How many of 200 mice at their spot run after a wave. */
  const runs = (difficulty: Difficulty, reached: boolean, masked = false) => {
    let ran = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const spot = MAP.hidingSpots[seed % MAP.hidingSpots.length]!;
      const mouse = new MouseBrain(MAP, spot, "b1", claims, rng(seed * 104_729));
      const body = at(spot.pos);
      const from = MAP.waypoints.find((w) => dist(w.pos, spot.pos) > 3)!.pos;
      const wave = { at: 1000, pos: from, reached };
      const more = { difficulty, mask: { on: masked, ready: false } };
      mouse.think(percept(900, body, quiet, more), body);
      mouse.think(percept(1500, body, { ...quiet, wave }, more), body);
      // Not before the wave is past and it has had time to think.
      expect(mouse["fleeing"]).toBe(false);
      for (const now of [3200, 3250, 3300]) mouse.think(percept(now, body, { ...quiet, wave }, more), body);
      if (mouse["fleeing"]) ran++;
    }
    return ran / 200;
  };

  it("may run when the wave went over it, more often on harder levels, and mostly trusts its disguise", () => {
    const [easy, normal, hard] = (["easy", "normal", "hard"] as const).map((d) => runs(d, true)) as [number, number, number];
    expect(easy).toBeGreaterThan(0.1);
    expect(normal).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(normal);
    expect(runs("hard", true, true)).toBeLessThan(0.4);
    expect(runs("easy", true, true)).toBe(0);
  });

  it("stays when the wave did not get to it", () => {
    expect(runs("hard", false)).toBe(0);
  });
});
