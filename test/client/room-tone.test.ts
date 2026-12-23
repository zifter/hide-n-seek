import { describe, expect, it } from "vitest";
import { levelsAt, ROOM_TONE } from "../../src/client/game/background";
import { BEDS, DRIP, RoomTone, softNoise, type Speaker } from "../../src/client/ui/room-tone";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import type { Vec3 } from "../../src/shared/geom";

const cellar = houseNamed("house:big-cellar");

describe("what is heard where", () => {
  it("in the middle of a room its own sound is the loudest", () => {
    for (const map of [cellar, houseNamed("house:big-attic")])
      for (const r of map.rooms) {
        const at = r.min.map((v, i) => (i === 1 ? v + 0.5 : (v + r.max[i]!) / 2)) as Vec3;
        const heard = levelsAt(map, at);
        const own = Object.entries(ROOM_TONE[r.id]).sort((a, b) => b[1] - a[1])[0]![0];
        if (!map.rooms.some((o) => o !== r && at.every((v, i) => v >= o.min[i]! && v <= o.max[i]!))) expect(Object.entries(heard).sort((a, b) => b[1] - a[1])[0]![0], r.id).toBe(own);
      }
  });

  it("changes a little with every step, also through a doorway", () => {
    // From the stove through the door to the casks.
    let last = levelsAt(cellar, [10.8, -2.5, 4]);
    expect(last.stove).toBeGreaterThan(0.6);
    for (let z = 4; z <= 13; z += 0.1) {
      const now = levelsAt(cellar, [10.8, -2.5, z]);
      for (const bed of new Set([...Object.keys(last), ...Object.keys(now)]) as Set<keyof typeof now>) expect(Math.abs((now[bed] ?? 0) - (last[bed] ?? 0)), `${bed} at z ${z.toFixed(1)}`).toBeLessThan(0.12);
      last = now;
    }
    expect(last.stove ?? 0).toBeLessThan(0.25);
    expect(last.cellar).toBeGreaterThan(0.6);
  });

  it("is silent outside the rooms, and works on the flat", () => {
    expect(levelsAt(cellar, [100, 0, 0])).toEqual({});
    expect(levelsAt(FLAT, [4, 0.5, 3]).street).toBeGreaterThan(0.5);
  });
});

describe("the background sound", () => {
  it("has no knock and no beat: slow swells only, and drops far apart", () => {
    for (const layers of Object.values(BEDS)) for (const l of layers) expect(l.every).toBeGreaterThan(4);
    expect(DRIP.least).toBeGreaterThanOrEqual(5);
  });

  it("the noise has no jump where it starts again", () => {
    const n = softNoise(48000, 24000);
    let most = 0;
    for (let i = 1; i < n.length; i++) most = Math.max(most, Math.abs(n[i]! - n[i - 1]!));
    expect(Math.abs(n[0]! - n[n.length - 1]!)).toBeLessThanOrEqual(most);
  });

  /** Counts what runs, and how loud the main gain is told to be. */
  const fake = () => {
    const ctx = { currentTime: 0, sampleRate: 1000, state: "running" };
    const live = new Set<object>();
    const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const node = () => {
      const n = { gain: param(), frequency: param(), Q: param(), connect() {}, disconnect() {}, start: () => void live.add(n), stop: () => void live.delete(n) };
      return n;
    };
    Object.assign(ctx, { createGain: node, createBiquadFilter: node, createOscillator: node, createBufferSource: node, createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }) });
    const speaker = { ctx, out: {}, volume: 0.7 };
    return { ctx, live, speaker, tone: new RoomTone(() => speaker as unknown as Speaker, () => 0.5) };
  };

  it("starts with a room and is taken down after it", () => {
    const { ctx, live, tone } = fake();
    tone.update({});
    expect(live.size).toBe(0);
    tone.update({ stove: 1 });
    expect(live.size).toBe(1 + BEDS.stove.length);
    tone.update({ wind: 1 });
    ctx.currentTime = 6;
    tone.update({ wind: 1 });
    expect(live.size).toBe(1 + BEDS.wind.length);
    tone.stop();
    expect(live.size).toBe(0);
  });

  it("follows the sound setting", () => {
    const { ctx, live, speaker, tone } = fake();
    speaker.volume = 0;
    tone.update({ wind: 1 });
    expect(live.size).toBe(0);
    speaker.volume = 0.7;
    tone.update({ wind: 1 });
    expect(live.size).toBeGreaterThan(0);
    speaker.volume = 0;
    tone.update({ wind: 1 });
    ctx.currentTime = 6;
    tone.update({ wind: 1 });
    expect(live.size).toBe(0);
  });
});
