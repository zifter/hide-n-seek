// Catch replay buffer (redesign-game-ui 3.4a, D17).
import { describe, expect, it } from "vitest";
import { InterpolationBuffer } from "../../src/client/game/interpolation";
import { catchCamera, continuousTail, deliveryCamera, poseAt, REPLAY, ReplayBuffer, type EntitySample, type ReplayFrame } from "../../src/client/game/replay";

const ent = (id: string, x: number, o: Partial<EntitySample> = {}): EntitySample => ({ id, x, y: 0, z: 0, yaw: 0, posture: 0 as never, prop: "", propYaw: 0, variant: "a", carrying: false, srcA: 0, srcB: 100, held: false, ...o });
const frame = (t: number, ents: EntitySample[], o: Partial<ReplayFrame> = {}): ReplayFrame => ({ t, role: "seeker", phase: "seeking", cam: { x: 0, y: 1, z: 0, yaw: 0, pitch: 0 }, ents, events: [], ...o });

describe("interpolation exposes source times and holds (D17)", () => {
  it("a short hold is reported before the entity turns stale", () => {
    const b = new InterpolationBuffer(100, 250);
    b.push({ at: 1000, x: 0, y: 0, z: 0, yaw: 0 });
    b.push({ at: 1100, x: 1, y: 0, z: 0, yaw: 0 });
    expect(b.sample(1150)).toMatchObject({ srcA: 1000, srcB: 1100, held: false, stale: false });
    const held = b.sample(1300)!; // render time 1200: past the newest snapshot by 100 ms
    expect(held).toMatchObject({ held: true, stale: false, srcA: 1100, srcB: 1100 });
    expect(b.sample(1500)!.stale).toBe(true);
  });
});

describe("replay buffer (D17)", () => {
  it("keeps 2.5 s of one seat and round, under 32 KB; restricted spectators never record", () => {
    const r = new ReplayBuffer();
    r.begin("me", 3);
    for (let t = 0; t <= 5000; t += 16) r.record(frame(t, Array.from({ length: 10 }, (_, i) => ent(`p${i}`, t / 1000))));
    const f = r.snapshot();
    expect(f[f.length - 1]!.t - f[0]!.t).toBeLessThanOrEqual(REPLAY.windowMs);
    expect(r.bytes()).toBeLessThanOrEqual(REPLAY.maxBytes);
    r.begin("me", 4); // a new round clears it
    expect(r.size).toBe(0);
    r.record(frame(6000, [ent("a", 0)], { role: "spectator" }));
    expect(r.size).toBe(0);
  });

  it("a former spectator's buffer holds only the new round; a rejoin clears it", () => {
    const r = new ReplayBuffer();
    r.begin("me", 1);
    r.record(frame(0, [ent("a", 0)], { role: "spectator" }));
    r.begin("me", 2);
    r.record(frame(100, [ent("a", 1)], { role: "hider" }));
    expect(r.snapshot().map((x) => x.t)).toEqual([100]);
    r.clear();
    expect(r.size).toBe(0);
  });

  it("the frozen copy survives later recording and avatar disposal", () => {
    const r = new ReplayBuffer();
    r.begin("me", 1);
    r.record(frame(0, [ent("a", 0)]));
    const frozen = r.freeze();
    r.record(frame(100, [ent("a", 1)]));
    frozen[0]!.ents[0]!.x = 0;
    expect(r.snapshot()).toBe(frozen);
    expect(frozen).toHaveLength(1);
  });

  it("cuts at a held sample or a source gap the 20 Hz resampling would hide", () => {
    const frames = [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700].map((t) => frame(t, [ent("a", t / 100, t === 200 ? { srcA: 100, srcB: 300 } : {})]));
    const tail = continuousTail(frames, 800)!;
    expect(tail[0]!.t).toBe(250);
    const held = frames.map((f) => ({ ...f, ents: f.ents.map((e) => ({ ...e, srcA: 0, srcB: 100, held: f.t === 100 })) }));
    expect(continuousTail(held, 800)![0]!.t).toBe(150);
    // A hidden tab: a 300 ms local gap.
    const gap = [0, 50, 100, 400, 450].map((t) => frame(t, [ent("a", 0)]));
    expect(continuousTail(gap, 600)).toBeNull();
  });

  it("no replay with under 0.4 s of continuous data", () => {
    expect(continuousTail([0, 50, 100, 150, 200].map((t) => frame(t, [ent("a", 0)])), 600)).toBeNull();
  });

  it("poses interpolate between frames and keep the rendered look (a disguise stays a prop)", () => {
    const tail = [frame(0, [ent("m", 0, { prop: "mug", variant: "b" })]), frame(100, [ent("m", 2, { prop: "mug", variant: "b" })])];
    expect(poseAt(tail, "m", 50)).toMatchObject({ x: 1, prop: "mug", variant: "b" });
    expect(poseAt(tail, "nobody", 50)).toBeNull();
  });

  it("cameras: beside the catch, and behind the courier facing the hole", () => {
    const c = catchCamera([0, 0, 0], [2, 0, 0], 0);
    expect(c.target).toEqual([1, 0.3, 0]);
    expect(Math.hypot(c.pos[0] - 1, c.pos[2])).toBeCloseTo(2.2);
    const d = deliveryCamera([0, 0, 0], [3, 0, 4]);
    expect(d.pos[0]).toBeCloseTo(-0.9);
    expect(d.pos[2]).toBeCloseTo(-1.2);
    expect(d.pos[1]).toBeCloseTo(0.8);
  });
});
