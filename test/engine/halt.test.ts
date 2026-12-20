// The Branch-Line Halt in rooms (add-halt-s-tier): bots play it, and the server carries an idle
// rider along the parcel belt.
import { describe, expect, it } from "vitest";
import { Posture } from "../../src/shared/constants";
import { mulberry32 } from "../../src/shared/rng";
import { RoomEngine } from "../../src/worker/engine";

const T0 = 1_000_000;

function solo(role: "seeker" | "mouse", bots: number, seed = 1) {
  const e = new RoomEngine({ random: mulberry32(seed) });
  e.create("HALT", T0, "th", { level: "halt", setup: { bots, difficulty: "normal", role, start: true } });
  const j = e.join(T0, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th");
  if (!j.ok) throw new Error("join failed");
  e.drain();
  return { e, me: j.playerId };
}

function runTicks(e: RoomEngine, from: number, ms: number): number {
  let t = from;
  for (const end = from + ms; t < end; ) {
    t += 100;
    e.runTimers(t);
    e.tick(t);
    e.drain();
  }
  return t;
}

describe("the halt in rooms", () => {
  it("plays tier S with bots on both sides, every bot move accepted", () => {
    for (const role of ["mouse", "seeker"] as const) {
      const { e } = solo(role, 4, 3);
      expect(e.state!.round!.tier).toBe("S");
      e.bots.trace = [];
      runTicks(e, T0, 60_000);
      const moves = e.bots.trace.filter((r) => r.msg.t === "move");
      expect(moves.length).toBeGreaterThan(500);
      expect(moves.filter((r) => r.result !== "ok")).toEqual([]);
    }
  });

  it("carries an idle rider to the belt's west end, and checks a resumed upload from there", () => {
    const { e, me } = solo("mouse", 1);
    let t = runTicks(e, T0, 31_000); // into seeking
    expect(e.state!.phase).toBe("seeking");
    const vol = (e as unknown as { vol: { pos: Record<string, { pos: [number, number, number]; at: number; belt?: unknown; yaw: number; pitch: number; posture: Posture; prevPosture: Posture }> } }).vol;
    vol.pos[me] = { pos: [15, 0.25, 13.2], yaw: 0, pitch: 0, posture: Posture.standing, prevPosture: Posture.standing, at: t, belt: { state: "on", vel: [-0.8, 0], since: t } };
    t = runTicks(e, t, 2000);
    const mid = vol.pos[me]!;
    expect(mid.pos[0]).toBeCloseTo(15 - 0.8 * 2, 1);
    expect(mid.belt).toBeDefined();
    t = runTicks(e, t, 6000);
    const end = vol.pos[me]!;
    expect(end.pos[0]).toBeCloseTo(10.5 - 0.3 - 0.16, 3);
    expect(end.pos[1]).toBe(0);
    expect(end.belt).toBeUndefined();
    // A resumed upload from the rest point is accepted: nothing is credited twice.
    e.handle(t + 100, me, { v: 2, t: "move", p: [end.pos[0] - 0.2, 0, end.pos[2]], yaw: 0, pitch: 0, posture: Posture.standing });
    const out = e.drain();
    expect(JSON.stringify(out)).not.toContain('"correction"');
  });
});

describe("the halt's tier S geometry", () => {
  it("gives nine hiders nine distinct spawn points (the 10-player roster)", () => {
    const { e } = solo("mouse", 9, 5);
    const r = e.state!.round!;
    const vol = (e as unknown as { vol: { pos: Record<string, { pos: [number, number, number] }> } }).vol;
    const spots = r.hiderOrder.map((id) => vol.pos[id]!.pos.join(","));
    expect(r.hiderOrder).toHaveLength(9);
    expect(new Set(spots).size).toBe(9);
  });
});
