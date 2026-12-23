// Bots in an evening round (OpenSpec lights-out): the cat sees by the lantern and goes to the click, mice use cords.
import { describe, expect, it } from "vitest";
import { LIGHTS, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { standAt } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { BotDriver } from "../../src/worker/bots/driver";
import type { Percept } from "../../src/worker/bots/types";
import { RoomEngine } from "../../src/worker/engine";
import { join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const cord = (room: string) => MAP.cords.find((c) => c.room === room)!;

/** A bot cat after a person's mouse, at the start of seeking in the evening. */
function hunted() {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, { role: "mouse", bots: 1, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "evening" });
  const me = e.player(join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!)!;
  const driver = new BotDriver();
  let now = T0;
  /** What the cat's brain was given last. */
  const last: { percept?: Percept } = {};
  const run = (ms: number, each?: () => boolean | void) => {
    for (const end = now + ms; now < end; ) {
      e.advance((now += 50));
      driver.tick(e, now);
      if (each?.()) return true;
    }
    return false;
  };
  run(ROUND.hidingMs + 100);
  expect(e.state.phase).toBe("seeking");
  const cat = e.seeker()!;
  const brain = [...driver["bots"].values()].find((b) => b.role === "seeker")!.brain;
  const think = brain.think.bind(brain);
  brain.think = (p, ...rest) => ((last.percept = p), think(p, ...rest));
  const put = (p: typeof me, pos: Vec3) => (p.pos = [...pos] as Vec3);
  return { e, me, cat, run, last, put, brain, now: () => now };
}

describe("a bot cat in the dark", () => {
  it("does not perceive a mouse beyond the lantern, nor objects and cheese spots there", () => {
    const { e, me, cat, last, put, run, brain, now } = hunted();
    // It only stands and looks.
    brain.think = (p) => ((last.percept = p), { vx: 0, vz: 0, jump: false, swing: false, yaw: Math.PI / 2 });
    const look = (d: number) => {
      put(cat, [1.2, 0, 3]);
      cat.yaw = Math.PI / 2;
      put(me, [1.2 + d, 0, 3]);
      run(3000);
      return last.percept!;
    };
    expect(look(5).seen).toHaveLength(1);
    const lit = last.percept!.objects.length;
    put(me, standAt(cord("living"), "mouse"));
    e.message(me.id, { t: "pull", id: "cord-living" }, now());
    const p = look(5);
    expect(p.seen).toHaveLength(0);
    expect(p.lights!.dark.map((d) => d.room)).toEqual(["living"]);
    expect(p.objects.length).toBeLessThanOrEqual(lit);
    for (const o of [...p.objects.map((x) => x.pos), ...p.cheese!.spots.map((s) => MAP.cheeseSpots.find((x) => x.id === s.id)!.pos)]) expect(Math.hypot(o[0] - 1.2, o[1], o[2] - 3)).toBeLessThanOrEqual(LIGHTS.lantern);
    expect(look(2.5).seen).toHaveLength(1);
  });

  it("goes to the click in the next room and switches the light on again", () => {
    const { e, me, cat, put, run, now } = hunted();
    put(cat, [7.7, 0, 8]);
    put(me, standAt(cord("living"), "mouse"));
    e.message(me.id, { t: "pull", id: "cord-living" }, now());
    // Gone at once: nobody to chase.
    put(me, [-4, 0, 1]);
    const from = now();
    expect(run(LIGHTS.darkMs - 1000, () => !e.state.lamps!.dark.length)).toBe(true);
    expect(now() - from).toBeGreaterThan(500);
    expect(sent(e, "c1").flatMap((m) => (m.t === "lights" && m.event ? [m.event.kind] : []))).toEqual(["off", "on"]);
  });

  it("stays after a mouse it sees, whatever clicks", () => {
    const { e, me, cat, put, run, brain, now } = hunted();
    put(cat, [2, 0, 8]);
    cat.yaw = Math.PI / 2;
    put(me, [6, 0, 8]);
    const seeker = brain as unknown as { chase: unknown; lamp: unknown };
    expect(run(8000, () => !!seeker.chase)).toBe(true);
    // The click comes from the next room.
    e.state.lamps!.dark.push({ room: "living", since: now(), until: now() + LIGHTS.darkMs });
    expect(run(6000, () => (expect(seeker.lamp).toBeNull(), e.state.phase === "results"))).toBe(true);
    expect(e.state.results!.outcome).toBe("seeker");
  });
});

describe("mouse bots and the cords", () => {
  it("use them in some rounds, seldom two at once, and never by day", { timeout: 60_000 }, () => {
    const at: number[][] = [];
    for (const light of ["evening", "day"] as const)
      for (let r = 0; r < 8; r++) {
        let n = 0;
        const e = new RoomEngine(RoomEngine.create(`L${r}`, "ticket", T0, MAP, { role: "mouse", bots: 5, difficulty: "normal" }).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => light });
        join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
        const d = new BotDriver();
        const pulls: number[] = [];
        for (let now = T0; now < T0 + 200_000 && e.state.phase !== "results"; now += 50) {
          e.advance(now);
          d.tick(e, now);
          for (const m of sent(e, "c1")) if (m.t === "lights" && m.event?.kind === "off") pulls.push(m.event.at);
          e.out = [];
        }
        if (light === "day") expect(pulls).toEqual([]);
        else at.push(pulls);
      }
    expect(at.filter((p) => p.length).length).toBeGreaterThan(2);
    for (const p of at) for (let i = 1; i < p.length; i++) expect(p[i]! - p[i - 1]!).toBeGreaterThan(5000);
  });
});
