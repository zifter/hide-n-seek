// @vitest-environment happy-dom
// The cat's echo on this player's side: the control, the wave, and what is drawn and heard.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { afterEach, describe, expect, it } from "vitest";
import { EchoSide } from "../../src/client/game/echo";
import { heard, RoundSounds } from "../../src/client/game/sounds";
import { emptyInput } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import { createEchoView, shownSize, waveLight, type WaveLight } from "../../src/client/scene/echo";
import { createRoomLamps, WIDTH } from "../../src/client/scene/room-lamps";
import { t } from "../../src/client/ui/i18n";
import { echoGauge } from "../../src/client/ui/hud/view";
import type { CueAt } from "../../src/client/ui/feedback";
import { echoStrength } from "../../src/shared/echo";
import { ECHO, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import type { ClientMsg, ServerMsg } from "../../src/shared/protocol";
import { join, newRoom, T0 } from "../engine/helpers";
import { EDGE_TOUCH, placeOnScreen } from "../../src/client/ui/hud/marks";
import { startSession, type Harness } from "./session-harness";

const wave = { pos: [0, 0.6, 0] as Vec3, at: 1000 };

describe("the control", () => {
  it("asks once, waits for the answer, and then for the rest", () => {
    const out: ClientMsg[] = [];
    const s = new EchoSide((m) => out.push(m));
    let told = 0;
    s.press(1000, () => told++);
    s.press(1050, () => told++);
    expect([out, told]).toEqual([[{ t: "echo" }], 1]);
    s.news({ wave, readyAt: 1000 + ECHO.cooldownMs });
    expect(s.hud(1000)).toEqual({ left: ECHO.cooldownMs, used: true });
    expect(echoGauge(s.hud(11_000))).toEqual({ left: 20, ring: 20 / 30 });
    s.press(20_000, () => told++);
    expect(out).toHaveLength(1);
    s.press(1000 + ECHO.cooldownMs, () => told++);
    expect(out).toHaveLength(2);
    s.reset();
    expect(s.hud(2000)).toEqual({ left: 0, used: false });
  });

  it("shows a find for its three seconds, and less and less clear", () => {
    const s = new EchoSide(() => undefined);
    s.news({ wave, readyAt: 31_000 });
    s.show({ at: 1300, mice: [], spots: [[3, 0, 0]] });
    expect(s.shown(1400)).toEqual([{ id: "echo-0", pos: [3, 0, 0], strength: 1 }]);
    expect(s.shown(1300 + 2500)[0]!.strength).toBeCloseTo(echoStrength(2500));
    expect(s.shown(1300 + ECHO.showMs)).toEqual([]);
  });
});

describe("how clear a find is", () => {
  it("is clear for a second, then fades smoothly to nothing at three", () => {
    expect([ECHO.clearMs, ECHO.showMs]).toEqual([1000, 3000]);
    expect([-1, 0, 1000, 3000, 9000].map(echoStrength)).toEqual([0, 1, 1, 0, 0]);
    const steps = Array.from({ length: 41 }, (_, i) => echoStrength(1000 + i * 50));
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!).toBeLessThan(steps[i - 1]!);
      expect(steps[i - 1]! - steps[i]!).toBeLessThan(0.06);
    }
  });
});

describe("the marks", () => {
  it("on a phone a find out of view waits above the buttons and beside the lamp", () => {
    for (const v of [[3, -2, 1], [-3, -2, 1], [1, 0, -4], [0, 9, 1]] as Vec3[]) {
      const p = placeOnScreen(v, 0.6, 16 / 9, true, EDGE_TOUCH)!;
      // A 640 x 360 screen, the buttons 64 px and more above its lower edge: a mark is 26 px high and 42 px wide.
      expect(((1 - p.y) / 2) * 360 + 13).toBeLessThanOrEqual(360 - 104 - 64 - 6);
      expect(((p.x + 1) / 2) * 640 + 21).toBeLessThanOrEqual(640 - 24 - 64);
    }
  });
});

describe("the picture", () => {
  it("the front keeps step with the server's, and dies away", () => {
    expect(waveLight(wave, 1000, false)).toBeNull();
    expect(waveLight(wave, 1000 + ECHO.waveMs / 2, false)).toMatchObject({ front: ECHO.radius / 2, strength: 1 });
    expect(waveLight(wave, 1000 + ECHO.waveMs * 1.2, false)!.strength).toBeLessThan(0.5);
    expect(waveLight(wave, 1000 + ECHO.waveMs * 2, false)).toBeNull();
    // Reduced motion: nothing runs.
    const calm = [0.2, 0.6, 1].map((k) => waveLight(wave, 1000 + ECHO.waveMs * k, true)!);
    expect(new Set(calm.map((c) => c.front))).toEqual(new Set([ECHO.radius]));
  });

  it("is written where the shader reads it, beside the lamps", () => {
    const lamps = createRoomLamps(new Scene(new NullEngine()), FLAT, () => undefined);
    const data = (lamps.texture as unknown as { _texture: { _bufferView: Float32Array } })._texture._bufferView;
    const row = (WIDTH * 2 + 4) * 4;
    lamps.setWave({ pos: [1, 2, 3], front: 4, strength: 0.5, calm: true });
    expect([...data.slice(row, row + 8)]).toEqual([1, 2, 3, 4, ECHO.radius, 0.5, 1, 0]);
    lamps.setWave(null);
    expect([...data.slice(row, row + 8)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("figures and spots come, stay where they were, fade, and go after three seconds", () => {
    const scene = new Scene(new NullEngine());
    const lights: (WaveLight | null)[] = [];
    const v = createEchoView(scene, (l) => lights.push(l));
    const drawn = () => scene.meshes.filter((m) => m.name === "echoed");
    v.call(wave);
    v.show({ at: 1300, mice: [{ pos: [3, 0, 0], yaw: 1 }], spots: [[5, 0, 1]] });
    v.frame(1600, false);
    expect(drawn().map((m) => [m.position.x, m.scaling.x])).toEqual([[3, 1], [5, 1]]);
    expect(lights.at(-1)).not.toBeNull();
    const clear = () => drawn().map((m) => (m as InstancedMesh).instancedBuffers["color"].a as number);
    expect(clear()).toEqual([1, 1]);
    v.frame(1300 + 2500, false);
    expect(drawn().map((m) => m.position.x)).toEqual([3, 5]);
    for (const a of clear()) expect(a).toBeCloseTo(echoStrength(2500));
    v.frame(1300 + ECHO.showMs, false);
    expect(drawn()).toEqual([]);
    v.frame(4400, false);
    expect(lights.at(-1)).toBeNull();
    const n = lights.length;
    v.frame(4500, false);
    expect(lights).toHaveLength(n);
    v.show({ at: 5000, mice: [], spots: [[5, 0, 1]] });
    v.clear();
    expect(drawn()).toEqual([]);
    expect([shownSize(0), shownSize(500), shownSize(ECHO.showMs)]).toEqual([0, 1, 1]);
    v.dispose();
  });
});

describe("the sound", () => {
  it("is louder the closer, and no wall keeps it out", () => {
    const wall = { min: [-5, 0, 1] as Vec3, max: [5, 3, 1.1] as Vec3 };
    const played: CueAt[] = [];
    const s = new RoundSounds((_, at) => played.push(at!), [wall], () => 0.5);
    s.ear = { pos: [0, 0.5, 0], yaw: 0 };
    for (const z of [2, 10, 25]) s.at("echo", [0, 0.6, z]);
    const [a, b, c] = played.map((p) => p.gain!) as [number, number, number];
    expect(a).toBeCloseTo(heard(s.ear, [0, 0.6, 2], 40, [])!.gain);
    expect(a > b && b > c && c > 0.05).toBe(true);
  });
});

describe("on a phone", () => {
  it("the cat has a button with the seconds, a mouse has none", () => {
    const touch = new TouchInput(document.body);
    const b = touch.el.querySelector<HTMLButtonElement>(".tbtn-echo")!;
    touch.setRole("hider", true, true);
    expect(b.hidden).toBe(true);
    touch.setRole("seeker", true, true);
    expect(b.hidden).toBe(false);
    b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect([touch.read().echo, touch.read().echo]).toEqual([true, false]);
    touch.setEcho(0.5, 15);
    expect([b.classList.contains("disabled"), b.textContent]).toEqual([true, `${t("touch.echo")} 15`]);
    touch.setEcho(0, 0);
    expect([b.classList.contains("disabled"), b.textContent]).toEqual([false, t("touch.echo")]);
    touch.dispose();
  });
});

describe("in a session", () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  function play(role: "seeker" | "mouse") {
    let input = emptyInput();
    const e = newRoom({ role, bots: 1, difficulty: "easy" });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    const got: ServerMsg[] = [];
    const receive = (at: number) => {
      for (const o of e.out) if ("msg" in o && (o.to === "all" || o.to.includes("c1"))) got.push(o.msg);
      e.out.push({ to: "all", msg: { t: "snap", now: at, states: e.statesFor(e.player(me)!) } });
      h!.deliver(e, "c1");
    };
    receive(T0);
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const p = e.player(me)!;
    e.out.push({ to: ["c1"], msg: { t: "correct", pos: p.pos, yaw: p.yaw } });
    receive(start);
    h.frame();
    return { e, me: p, start, receive, got, press: () => ((input = { ...emptyInput(), echo: true }), h!.frame(), (input = emptyInput())) };
  }
  const feed = () => h!.session["feed"].map((f) => f.text);

  it("the cat's R calls, and it sees and hears what the wave found", () => {
    const { e, me, start, receive, press } = play("seeker");
    press();
    const asked = h!.socket.sent.filter((m) => m.t === "echo");
    expect(asked).toHaveLength(1);
    // The place goes first.
    expect(h!.socket.sent.at(-2)!.t).toBe("move");
    const mouse = e.hidersInPlay()[0]!;
    mouse.pos = [me.pos[0] + 2, me.pos[1], me.pos[2]];
    e.message(me.id, asked[0]!, start + 50);
    e.advance(start + 400);
    receive(start + 400);
    h!.frame();
    expect(h!.cues).toEqual(expect.arrayContaining(["echo", "echoFound"]));
    expect(h!.scene.meshes.filter((m) => m.name === "echoed")).toHaveLength(1);
    e.endRound("hiders", start + 500);
    receive(start + 500);
    h!.session["openResults"]();
    expect(h!.scene.meshes.filter((m) => m.name === "echoed")).toHaveLength(0);
  });

  it("a cat that reconnects sees and hears each find once, and one that it missed", () => {
    const { e, me, start, receive, press } = play("seeker");
    press();
    const [first, second] = e.hidersInPlay();
    first!.pos = [me.pos[0] + 2, me.pos[1], me.pos[2]];
    if (second) second.pos = [me.pos[0], me.pos[1], me.pos[2] + ECHO.radius + 5];
    e.message(me.id, { t: "echo" }, start + 50);
    e.advance(start + 400);
    receive(start + 400);
    const [found] = e.state.echo!.found;
    const back = (at: number) => {
      e.out = [];
      e.advance(at);
      join(e, "c1", "Me", 1, at, { token: me.token });
      h!.deliver(e, "c1");
      h!.frame();
    };
    const seen = () => [h!.scene.meshes.filter((m) => m.name === "echoed").length, h!.session["echo"].shown(found!.at + 100).length, h!.cues.filter((c) => c === "echoFound").length, h!.cues.filter((c) => c === "echo").length];
    h!.frame();
    expect(seen()).toEqual([1, 1, 1, 1]);
    // While the wave still runs, and after it.
    back(start + 700);
    expect(seen()).toEqual([1, 1, 1, 1]);
    back(start + 2000);
    expect(seen()).toEqual([1, 1, 1, 1]);
    // Found while the cat was away.
    e.state.echo!.found.push({ at: start + 2100, mice: [], spots: [[1, 0, 1]] });
    back(start + 2200);
    expect(seen()).toEqual([2, 2, 2, 1]);
  });

  it("a mouse hears the call, and is told when the wave gets to it and how it was seen", () => {
    const { me, start } = play("mouse");
    h!.receive({ t: "echo", wave: { pos: [me.pos[0] + 1, me.pos[1], me.pos[2]], at: start } });
    h!.frame();
    expect(h!.cues.filter((c) => c === "echo" || c === "echoPass")).toEqual(["echo"]);
    expect(feed()).toEqual([]);
    h!.receive({ t: "echoHit", spot: false });
    expect(h!.cues.filter((c) => c === "echoPass")).toHaveLength(1);
    h!.receive({ t: "echoHit", spot: true });
    expect(feed()).toEqual([t("notice.echoSeen"), t("notice.echoBlurred")]);
  });

  it("the cat is told when a wave has reached nobody", () => {
    const { start } = play("seeker");
    h!.receive({ t: "echoed", at: start, mice: [], spots: [] });
    expect(feed()).toEqual([t("notice.echoNone")]);
    expect(h!.cues).not.toContain("echoFound");
  });
});
