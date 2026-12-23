import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { endCue } from "../../src/client/game/session";
import { heard, RoundSounds } from "../../src/client/game/sounds";
import { createEffects, POOF_MS } from "../../src/client/scene/effects";
import { CUES, Feedback, type Cue, type CueAt } from "../../src/client/ui/feedback";
import type { Vec3 } from "../../src/shared/geom";
import type { ResultLine, RoomView } from "../../src/shared/protocol";

const wall = { min: [-5, 0, 1] as Vec3, max: [5, 3, 1.1] as Vec3 };

describe("hearing", () => {
  const ear = { pos: [0, 0.5, 0] as Vec3, yaw: 0 };
  it("is quieter with distance and silent out of range", () => {
    const near = heard(ear, [0, 0, 1], 8, [])!;
    const far = heard(ear, [0, 0, 5], 8, [])!;
    expect(near.gain).toBeGreaterThan(far.gain * 3);
    expect(heard(ear, [0, 0, 9], 8, [])).toBeNull();
  });
  it("comes from the side it is on, for the way the view faces", () => {
    expect(heard(ear, [3, 0, 0], 8, [])!.pan).toBeGreaterThan(0.6);
    expect(heard({ ...ear, yaw: Math.PI }, [3, 0, 0], 8, [])!.pan).toBeLessThan(-0.6);
  });
  it("is muffled behind a wall", () => {
    expect(heard(ear, [0, 0, 2], 8, [wall])!.gain).toBeLessThan(heard(ear, [0, 0, 2], 8, [])!.gain * 0.5);
  });
});

describe("a light cord", () => {
  it("is heard faintly from the far end of the house, behind walls too", () => {
    const played: CueAt[] = [];
    const s = new RoundSounds((_, at) => played.push(at!), [wall], () => 0.5);
    s.ear = { pos: [0, 0.5, 0], yaw: 0 };
    s.at("cord", [0, 0.8, 0.8]);
    s.at("cord", [0, 0.8, 20]);
    expect(played).toHaveLength(2);
    expect(played[1]!.gain).toBeGreaterThan(0.03);
    expect(played[0]!.gain).toBeGreaterThan(played[1]!.gain! * 10);
  });
});

describe("round sounds", () => {
  const make = () => {
    const played: { name: Cue; at?: CueAt }[] = [];
    const s = new RoundSounds((name, at) => played.push({ name, ...(at ? { at } : {}) }), [], () => 0.5);
    s.ear = { pos: [0, 0.3, 0], yaw: 0 };
    const count = (n: Cue) => played.filter((p) => p.name === n).length;
    return { s, played, count };
  };
  it("a walking mouse steps by the ground it covers, a still one is silent", () => {
    const { s, count, played } = make();
    for (let i = 0; i <= 60; i++) s.body("m", "mouse", [0, 0, i * 0.05], 3, false);
    expect(count("stepMouse")).toBeGreaterThanOrEqual(5);
    expect(count("stepMouse")).toBeLessThanOrEqual(6);
    played.length = 0;
    for (let i = 0; i < 60; i++) s.body("m", "mouse", [0, 0, 3], 0, false);
    expect(played).toHaveLength(0);
  });
  it("take-off and landing sound once each; a respawn is not a step", () => {
    const { s, count } = make();
    s.body("m", "mouse", [0, 0, 1], 0, false);
    for (const y of [0.1, 0.3, 0.1]) s.body("m", "mouse", [0, y, 1], 0, true);
    s.body("m", "mouse", [0, 0, 1], 0, false);
    expect([count("jump"), count("land")]).toEqual([1, 1]);
    s.body("m", "mouse", [3, 0, 1], 3, false);
    expect(count("stepMouse")).toBe(0);
  });
  it("an object slides without a sound and lands with a knock", () => {
    const { s, played } = make();
    for (let i = 0; i <= 60; i++) s.body("m", "object", [0, 0, i * 0.02], 1.2, false);
    expect(played).toHaveLength(0);
    s.body("m", "object", [0, 0.3, 1.2], 2, true);
    s.body("m", "object", [0, 0, 1.3], 2, false);
    expect(played.map((p) => p.name)).toEqual(["jump", "thud"]);
  });
  it("ticks once a second in the last 5 s of hiding and the last 10 s of seeking", () => {
    const { s, count, played } = make();
    for (let t = 30; t >= 0; t--) for (let f = 0; f < 3; f++) s.countdown("hiding", "hider", t);
    expect(count("tick")).toBe(5);
    played.length = 0;
    for (let t = 20; t >= 0; t--) s.countdown("seeking", "ghost", t);
    expect(count("tick")).toBe(10);
  });
});

describe("the round's end", () => {
  const line = (id: string, role: "seeker" | "hider", caughtAt: number | null): ResultLine => ({ id, name: id, color: 0, round: 0, total: 0, caughtAt, forfeited: false, cheese: 0, role });
  const room = (outcome: "seeker" | "hiders" | "aborted"): RoomView => ({ code: "", phase: "results", round: 1, deadline: null, seekingMs: 1, players: [], settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false }, results: { round: 1, outcome, autoNextAt: null, lines: [line("cat", "seeker", null), line("free", "hider", null), line("caught", "hider", 5)] }, map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false });
  it("sounds won or lost for the player's own role", () => {
    expect(endCue(room("seeker"), "cat")).toBe("win");
    expect(endCue(room("hiders"), "cat")).toBe("lose");
    expect(endCue(room("hiders"), "free")).toBe("win");
    expect(endCue(room("hiders"), "caught")).toBe("lose");
    expect(endCue(room("aborted"), "free")).toBeNull();
    expect(endCue(room("seeker"), "watcher")).toBeNull();
  });
});

describe("synthesized sounds", () => {
  it("are short", () => {
    for (const [name, tones] of Object.entries(CUES)) for (const t of tones) expect((t.delay ?? 0) + t.ms, name).toBeLessThanOrEqual(700);
  });
  it("stay silent before a gesture and vibrate only by their own setting", () => {
    const buzz: unknown[] = [];
    let haptics = true;
    const f = new Feedback(() => ({ volume: 1, muted: true, haptics }), () => null, (p) => (buzz.push(p), true), () => buzz.length * 1000);
    f.unlock();
    f.cue("caught");
    expect(buzz).toHaveLength(1);
    haptics = false;
    f.cue("caught");
    expect(buzz).toHaveLength(1);
  });
});

describe("the catch puff", () => {
  it("shows at the catch, ends by itself, and builds nothing while playing", () => {
    const scene = new Scene(new NullEngine());
    const fx = createEffects(scene);
    const visible = () => scene.meshes.filter((m) => m.isEnabled()).length;
    const built = scene.meshes.length;
    expect(visible()).toBe(0);
    fx.poof([2, 0, 3], Color3.Red());
    const one = visible();
    expect(one).toBeGreaterThan(8);
    fx.poof([4, 0, 3], Color3.Blue());
    expect(visible()).toBe(one * 2);
    fx.update(POOF_MS / 1000 + 0.01);
    expect(visible()).toBe(0);
    expect(scene.meshes.length).toBe(built);
    fx.dispose();
    expect(scene.meshes).toHaveLength(0);
  });

  it("opens around a caught mouse and leaves it to see, but covers a change of shape", () => {
    const scene = new Scene(new NullEngine());
    const fx = createEffects(scene);
    for (const cover of [false, true]) {
      fx.poof([0, 0, 0], Color3.Red(), cover);
      let nearest = 9;
      for (let ms = 0; ms < POOF_MS - 20; ms += 20) {
        for (const m of scene.meshes) if (m.isEnabled() && m.material!.name === "fx-dust" && m.scaling.x > 0.01) nearest = Math.min(nearest, Math.hypot(m.position.x, m.position.z) - m.scaling.x);
        fx.update(0.02);
      }
      fx.clear();
      if (cover) expect(nearest).toBeLessThan(0.02);
      else expect(nearest).toBeGreaterThan(0.08);
    }
    fx.dispose();
  });
});
