// The cat's echo (OpenSpec echolocation): who may call it and when, what the cat is shown, and what nobody is told.
import { describe, expect, it } from "vitest";
import { ECHO, ROUND } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import { blurred, echoFront, echoStrength, echoWay } from "../../src/shared/echo";
import { echoOn } from "../../src/shared/echo-switch";
import type { Vec3 } from "../../src/shared/geom";
import type { Light } from "../../src/shared/lights";
import { houseNamed } from "../../src/shared/maps/house";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, sent, T0 } from "./helpers";

const MAP = houseNamed("house:garden-flat");
const [slot] = [...propSources(MAP).keys()];
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

function seeking(light: Light = "day", echo = true) {
  let n = 0;
  const opts = { botsEnabled: true, random: () => `tok${++n}`, light: () => light, echo };
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, opts);
  const [cat, mouse, friend] = ["Cat", "A", "B"].map((name, i) => e.player(join(e, `c${i + 1}`, name, i + 1, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
  e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
  expect(e.start(T0)).toBe(true);
  const start = T0 + ROUND.hidingMs;
  e.advance(start);
  cat.pos = [0, 0, 0];
  const put = (p: Player, pos: Vec3) => ((p.pos = pos), (p.groundY = pos[1]));
  // One close by and one out of reach.
  put(mouse, [3, 0, 0]);
  put(friend, [0, 0, ECHO.radius + 1]);
  drain(e);
  const call = (at: number, p = cat) => e.message(p.id, { t: "echo" }, at);
  const of = <T extends "echo" | "echoed">(conn: string, t: T) => sent(e, conn).filter((m) => m.t === t) as Extract<ReturnType<typeof sent>[number], { t: T }>[];
  /** Lets the wave run in the room's own ticks. */
  const run = (from: number, ms = ECHO.waveMs + 100) => {
    for (let t = from; t <= from + ms; t += 50) e.advance(t);
  };
  const mask = (p: Player) => (p.mask = { slot: slot!, seed: 7, tail: 1, turn: 0.3, since: start });
  return { e, cat, mouse, friend, start, call, of, run, put, mask, opts };
}

describe("the wave", () => {
  it("runs evenly to its radius, up and down too, and gets no farther", () => {
    const w = { pos: [1, 1, 1] as Vec3, at: 1000 };
    expect([echoFront(w, 900), echoFront(w, 1000 + ECHO.waveMs / 2), echoFront(w, 9000)]).toEqual([0, ECHO.radius / 2, ECHO.radius]);
    expect(echoWay(w, [1, 4, 5])).toBe(5);
  });

  it("a blurred spot always has its object inside, and its middle is anywhere around it", () => {
    const at: Vec3 = [2, 1, 3];
    const middles = Array.from({ length: 400 }, (_, i) => blurred(at, [(i * 0.618) % 1, (i * 0.414) % 1, (i * 0.732) % 1]));
    for (const m of middles) {
      expect(far(m, at)).toBeLessThanOrEqual(ECHO.shift);
      expect(Math.hypot(...m.map((v, i) => v - at[i]!))).toBeLessThan(ECHO.blur);
    }
    expect(middles.filter((m) => far(m, at) > 0.3).length).toBeGreaterThan(300);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) expect(middles.some((m) => (m[0] - at[0]) * x! > 0.2 && (m[2] - at[2]) * z! > 0.2)).toBe(true);
  });
});

describe("the echo", () => {
  it("everybody gets the wave, and only the cat when it may call again", () => {
    const { e, start, call, of } = seeking();
    e.dirty = false;
    call(start + 1000);
    expect(e.dirty).toBe(true);
    const wave = { pos: [0, 0.6, 0], at: start + 1000 };
    expect(of("c1", "echo")).toEqual([{ t: "echo", wave, readyAt: start + 1000 + ECHO.cooldownMs }]);
    for (const c of ["c2", "c3"]) expect(of(c, "echo")).toEqual([{ t: "echo", wave }]);
  });

  it("rests after a call, and says until when", () => {
    const { e, start, call, of } = seeking();
    call(start);
    drain(e);
    call(start + ECHO.cooldownMs - 1);
    expect(of("c1", "echo")).toEqual([{ t: "echo", readyAt: start + ECHO.cooldownMs }]);
    expect(of("c2", "echo")).toEqual([]);
    drain(e);
    call(start + ECHO.cooldownMs);
    expect(of("c2", "echo")).toHaveLength(1);
  });

  it("is only the cat's, only while seeking, and only while it is switched on", () => {
    const { e, mouse, start, call, of } = seeking();
    call(start + 100, mouse);
    expect(of("c1", "echo")).toEqual([]);
    mouse.role = "ghost";
    call(start + 200, mouse);
    expect(of("c1", "echo")).toEqual([]);
    e.endRound("hiders", start + 300);
    drain(e);
    call(start + 400);
    expect(of("c1", "echo")).toEqual([]);
    expect(e.state.echo).toBeNull();
    e.startRound(start + 1000);
    drain(e);
    call(start + 1100);
    expect(of("c1", "echo")).toEqual([]);
    const off = seeking("day", false);
    off.call(off.start + 100);
    expect(off.of("c1", "echo")).toEqual([]);
    expect([echoOn(true, "off"), echoOn(false, "on"), echoOn(false, ""), echoOn(true, "")]).toEqual([false, true, false, true]);
  });

  it("shows the cat a mouse when the front gets to it, where it is then, and one out of reach never", () => {
    const { e, mouse, start, call, of, run, put } = seeking();
    call(start);
    e.advance(start + 200);
    expect(of("c1", "echoed")).toEqual([]);
    put(mouse, [2.9, 0, 0]);
    mouse.yaw = 1.2;
    run(start + 250);
    expect(of("c1", "echoed")).toEqual([{ t: "echoed", at: start + 300, mice: [{ pos: [2.9, 0, 0], yaw: 1.2 }], spots: [] }]);
    for (const c of ["c2", "c3"]) expect(of(c, "echoed")).toEqual([]);
    expect(e.state.echo!.wave).toBeNull();
  });

  it("goes through floors, and is the same in the dark", () => {
    const { e, mouse, start, call, of, run, put } = seeking("evening");
    put(mouse, [4, 3, 0]);
    e.state.lamps!.dark = MAP.rooms.map((r) => ({ room: r.id, since: start, until: start + 60_000 }));
    expect(e.statesFor(e.seeker()!)).toEqual([]);
    call(start);
    run(start);
    expect(of("c1", "echoed")).toMatchObject([{ mice: [{ pos: [4, 3, 0] }], spots: [] }]);
  });

  it("a mouse in disguise is only a spot somewhere around it: no place, no name, no object", () => {
    const { e, mouse, start, call, of, run, mask } = seeking();
    const middles: Vec3[] = [];
    for (let i = 0; i < 6; i++) {
      const at = start + i * ECHO.cooldownMs;
      e.state.deadline = at + 60_000;
      e.advance(at);
      mask(mouse).since = at;
      drain(e);
      call(at);
      run(at);
      const [found] = of("c1", "echoed");
      expect(Object.keys(found!).sort()).toEqual(["at", "mice", "spots", "t"]);
      expect([found!.mice, found!.spots.length]).toEqual([[], 1]);
      const [spot] = found!.spots as [Vec3];
      expect(spot).not.toEqual(mouse.pos);
      expect(Math.hypot(...spot.map((v, k) => v - mouse.pos[k]!))).toBeLessThan(ECHO.blur);
      const text = JSON.stringify(found);
      for (const secret of [`"${mouse.id}"`, slot!, JSON.stringify(mouse.pos)]) expect(text).not.toContain(secret);
      middles.push(spot);
    }
    expect(new Set(middles.map((m) => m.join())).size).toBe(6);
  });

  it("a caught mouse and a ghost are not shown", () => {
    const { mouse, start, call, of, run } = seeking();
    call(start);
    mouse.role = "ghost";
    run(start);
    // Once the wave is over the cat is told that there was nobody.
    expect(of("c1", "echoed")).toEqual([{ t: "echoed", at: start + ECHO.waveMs, mice: [], spots: [] }]);
  });

  it("tells a mouse that the wave has got to it, and how it was shown, whatever it does later", () => {
    const { e, mouse, friend, start, call, of, run, put, mask } = seeking();
    put(friend, [0, 0, 5]);
    mask(friend);
    call(start);
    run(start);
    const hits = (c: string) => sent(e, c).filter((m) => m.t === "echoHit");
    expect([hits("c1"), hits("c2"), hits("c3")]).toEqual([[], [{ t: "echoHit", spot: false }], [{ t: "echoHit", spot: true }]]);
    expect(of("c1", "echoed").some((m) => !m.mice.length && !m.spots.length)).toBe(false);
    // Out of reach until the wave is over: walking in afterwards is nothing.
    const late = seeking();
    late.put(late.mouse, [0, 0, -ECHO.radius - 1]);
    late.call(late.start);
    late.run(late.start);
    late.put(late.mouse, [2, 0, 0]);
    late.run(late.start + 2000);
    expect(sent(late.e, "c2").filter((m) => m.t === "echoHit")).toEqual([]);
    expect(mouse.mask).toBeNull();
  });

  it("the room keeps a find for as long as the cat's screen shows it, also for a bot cat", () => {
    const { e, cat, start, call, of, run } = seeking();
    call(start);
    run(start);
    const { at } = e.state.echo!.found[0]!;
    const back = (now: number) => {
      e.advance(now);
      drain(e);
      join(e, "c1", "Cat", 1, now, { token: cat.token });
      return of("c1", "echoed").map((m) => m.at);
    };
    expect(back(at + 2950)).toEqual([at]);
    expect(echoStrength(2950)).toBeGreaterThan(0);
    expect(back(at + 3000)).toEqual([]);
    expect(echoStrength(3000)).toBe(0);
    expect(e.state.echo!.found).toEqual([]);
  });

  it("the order of the spots says nothing about who is who", () => {
    for (const [x1, x2] of [[4, -4], [-4, 4]] as const) {
      const { e, mouse, friend, start, call, of, run, put, mask } = seeking("evening");
      put(mouse, [x1, 0, 0]);
      put(friend, [x2, 0, 0]);
      mask(mouse);
      mask(friend);
      call(start);
      run(start);
      const [found] = of("c1", "echoed");
      expect(found!.spots.map((p) => Math.sign(p[0]))).toEqual([-1, 1]);
      expect(e.state.echo!.reached).toHaveLength(2);
    }
  });

  it("a cat that comes back is told when it may call again, and a room that is restored goes on with its wave", () => {
    const { e, cat, mouse, start, call, of, opts } = seeking();
    call(start);
    e.dirty = false;
    e.advance(start + 400);
    expect(of("c1", "echoed")).toHaveLength(1);
    // The call is saved, what it finds is not worth a write.
    expect(e.dirty).toBe(false);
    e.state.checkpointAt = start;
    const again = RoomEngine.restore(e.serialize(), MAP, start + 500, new Set(["c1", "c2", "c3"]), opts);
    drain(again);
    expect(again.state.echo!.reached).toHaveLength(1);
    again.advance(start + 900);
    expect(sent(again, "c1").filter((m) => m.t === "echoed")).toEqual([]);
    join(again, "c9", "Cat", 1, start + 1000, { token: cat.token });
    expect(sent(again, "c9").filter((m) => m.t === "echo")).toEqual([{ t: "echo", wave: { pos: [0, 0.6, 0], at: start }, readyAt: start + ECHO.cooldownMs }]);
    // It still sees what the wave reached a moment ago; somebody else who comes back sees the wave alone.
    expect(sent(again, "c9").filter((m) => m.t === "echoed")).toHaveLength(1);
    join(again, "c8", "A", 2, start + 1050, { token: mouse.token });
    expect(sent(again, "c8").filter((m) => m.t === "echo" || m.t === "echoed")).toEqual([{ t: "echo", wave: { pos: [0, 0.6, 0], at: start } }]);
    // Switched off by an update: nothing of it goes on. Rooms from before the echo get one.
    expect(RoomEngine.restore(e.serialize(), MAP, start + 500, new Set(["c1"]), { ...opts, echo: false }).state.echo).toBeNull();
    delete e.state.echo;
    expect(RoomEngine.restore(e.serialize(), MAP, start + 500, new Set(["c1"]), opts).state.echo).toMatchObject({ readyAt: 0, wave: null });
  });
});
