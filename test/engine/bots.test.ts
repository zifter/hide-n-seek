import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOT_LEVEL, ROOM, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { BotDriver } from "../../src/worker/bots/driver";
import { onScreen, Sight } from "../../src/worker/bots/perceive";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "./helpers";

/** Runs the room like the Durable Object's loop: 50 ms ticks of deadlines and bots. */
function run(e: RoomEngine, d: BotDriver, from: number, to: number, each?: (now: number) => boolean | void): number {
  let now = from;
  for (; now <= to; now += 50) {
    e.advance(now);
    d.tick(e, now);
    e.out = [];
    if (each?.(now)) break;
  }
  return now;
}

describe("bot brains (spec bot-players)", () => {
  it("cannot import room state, the room or perception", () => {
    const src = readFileSync(new URL("../../src/worker/bots/brain.ts", import.meta.url), "utf8");
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const bad of ["../engine", "../room", "./perceive", "./driver"]) expect(imports).not.toContain(bad);
  });
});

describe("bot perception", () => {
  const cat: Vec3 = [5, 0, 8];
  it("does not see a mouse behind a wall", () => {
    expect(onScreen("cat", [2, 0, 5], 0, { id: "m", kind: "mouse", pos: [2, 0, 7] }, FLAT.boxes, "hard")).toBe(false);
  });
  it("does not see a mouse behind it", () => {
    expect(onScreen("cat", cat, Math.PI / 2, { id: "m", kind: "mouse", pos: [3, 0, 8] }, FLAT.boxes, "hard")).toBe(false);
  });
  it("sees a mouse in front in the open", () => {
    expect(onScreen("cat", cat, Math.PI / 2, { id: "m", kind: "mouse", pos: [8, 0, 8] }, FLAT.boxes, "normal")).toBe(true);
  });
  it("simplification: the size test is the view range (easy sees less far than hard)", () => {
    const far = { id: "m", kind: "mouse" as const, pos: [13, 0, 8] as Vec3 };
    expect(onScreen("cat", [1, 0, 8], Math.PI / 2, far, FLAT.boxes, "easy")).toBe(false);
    expect(onScreen("cat", [1, 0, 8], Math.PI / 2, far, FLAT.boxes, "hard")).toBe(true);
  });
  it("simplification: a mouse bot sees the cat all around within its range", () => {
    expect(onScreen("mouse", [6, 0, 8], Math.PI / 2, { id: "c", kind: "cat", pos: [4, 0, 8] }, FLAT.boxes, "normal")).toBe(true);
  });

  it("ignores a brief glimpse shorter than the reaction time", () => {
    const s = new Sight();
    const m = { id: "m", kind: "mouse" as const, pos: [8, 0, 8] as Vec3 };
    expect(s.update(0, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    expect(s.update(300, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    expect(s.update(310, [], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    // Back in view: the clock starts again, and the track number is new.
    expect(s.update(400, [m], BOT_LEVEL.normal.reactionMs)).toHaveLength(0);
    const seen = s.update(900, [m], BOT_LEVEL.normal.reactionMs);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.track).toBe(2);
  });
});

describe("bots in a room", () => {
  it("mouse bots hide in different spots, through the same movement checks as humans", () => {
    const e = newRoom({ role: "seeker", bots: 5, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    let corrections = 0;
    const orig = e.move.bind(e);
    e.move = (p, pos, yaw, air, now) => {
      const before = p.pos;
      orig(p, pos, yaw, air, now);
      if (p.bot && p.pos === before && pos.some((v, i) => Math.abs(v - before[i]!) > 1e-6)) corrections++;
    };
    run(e, d, T0, T0 + ROUND.hidingMs - 50);
    const spots = e.bots().map((b) => FLAT.hidingSpots.findIndex((s) => Math.hypot(s.pos[0] - b.pos[0], s.pos[2] - b.pos[2]) < 0.3 && Math.abs(s.pos[1] - b.pos[1]) < 0.05));
    expect(spots.filter((i) => i >= 0)).toHaveLength(5);
    expect(new Set(spots).size).toBe(5);
    expect(corrections).toBe(0);
  });

  it("a bot cat searches and catches a mouse standing in the open; the round ends", () => {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "hard" });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const d = new BotDriver();
    const end = T0 + ROUND.hidingMs + e.state.seekingMs + 100;
    let over = false;
    run(e, d, T0, end, () => (over ||= e.state.phase === "results"));
    // The round ended early (and with bots the next one may have started); look at its results.
    expect(over).toBe(true);
    const line = e.state.results!.lines.find((l) => l.id === me)!;
    expect(line.caughtAt).not.toBeNull();
    expect(e.state.results!.outcome).toBe("seeker");
  });

  it("a bot round with a human cat plays to the end by time", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "easy" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    run(e, d, T0, T0 + ROUND.hidingMs + e.state.seekingMs + 100);
    expect(e.state.results!.outcome).toBe("hiders");
  });

  it("bots freeze while the only human is offline", () => {
    const e = newRoom({ role: "seeker", bots: 3, difficulty: "normal" });
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    const d = new BotDriver();
    run(e, d, T0, T0 + 2000);
    e.disconnect("c1", T0 + 2000);
    const before = e.bots().map((b) => [...b.pos]);
    run(e, d, T0 + 2050, T0 + 6000);
    expect(e.bots().map((b) => [...b.pos])).toEqual(before);
    void ROOM;
  });
});
