// @vitest-environment happy-dom
// Light cords on the client (OpenSpec lights-out): the control, and what the picture is told.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapWithCage } from "../../src/shared/cage";
import { ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import { setLang } from "../../src/client/ui/i18n";
import { emptyInput, type InputState } from "../../src/client/input/input";
import type { EveningView } from "../../src/client/scene/evening";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const MAP = houseNamed("house:garden-flat");
const CORD = MAP.cords.find((c) => c.room === "living")!;
const AT: Vec3 = [CORD.pos[0], 0, CORD.pos[2] - 0.4];

let h: Harness | null = null;
beforeEach(() => {
  setLang("en", null);
  vi.useFakeTimers({ now: T0, toFake: ["Date", "performance", "setTimeout", "clearTimeout"] });
});
afterEach(() => {
  h?.dispose();
  h = null;
  vi.useRealTimers();
});

/** An evening round at the start of seeking, with me as the cat or as a mouse at the cord of the living room. */
function evening(role: "seeker" | "hider") {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "evening" });
  const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
  const friend = join(e, "c2", "Friend", 2)!;
  const input: InputState = emptyInput();
  const told = { round: vi.fn<EveningView["round"]>(), set: vi.fn<EveningView["set"]>(), frame: vi.fn<EveningView["frame"]>() };
  h = startSession({ input: { read: () => ({ ...input }), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } });
  const world = h.session["ctx"].world as unknown as { map: typeof MAP; evening: EveningView };
  world.map = MAP;
  world.evening = { ...told, dispose: () => undefined };
  e.message(me, { t: "settings", seekerMode: role === "seeker" ? "host" : "notHost" }, T0);
  e.start(T0);
  h.deliver(e, "c1");
  const start = T0 + ROUND.hidingMs;
  vi.setSystemTime(start);
  e.advance(start);
  for (const p of e.players) p.pos = [...AT] as Vec3;
  h.deliver(e, "c1");
  h.receive({ t: "correct", pos: AT, yaw: 0 });
  /** One frame, and what the page sends reaches the room. */
  const frame = () => {
    const from = h!.socket.sent.length;
    h!.frame();
    for (const m of h!.socket.sent.slice(from)) e.message(me, m, start);
    h!.deliver(e, "c1");
  };
  const pulls = () => h!.socket.sent.filter((m) => m.t === "pull");
  return { e, me, friend, input, told, frame, pulls, start };
}

describe("a light cord", () => {
  it("is pulled by a mouse with one press, and the picture is told", () => {
    const { e, input, told, frame, pulls } = evening("hider");
    expect(told.round).toHaveBeenLastCalledWith(mapWithCage(MAP, true), "evening");
    frame();
    expect(document.querySelector(".hud-feed")!.textContent).toContain("Evening round");
    expect(document.querySelector(".hud-prompt")!.textContent).toBe("ETurn off the light");
    expect(told.frame).toHaveBeenCalled();
    input.take = input.use = true;
    frame();
    input.use = false;
    for (let i = 0; i < 4; i++) frame();
    expect(pulls()).toEqual([{ t: "pull", id: "cord-living" }]);
    expect(e.state.lamps!.dark.map((d) => d.room)).toEqual(["living"]);
    expect(told.set.mock.calls.at(-1)![0]).toMatchObject({ dark: [{ room: "living" }] });
    expect(told.set.mock.calls.at(-1)![1]).toMatchObject({ kind: "off", id: "cord-living" });
    // Heard, and said for those without sound.
    expect(h!.cues.filter((c) => c === "cord")).toHaveLength(1);
    expect(document.querySelector(".hud-feed")!.textContent).toContain("Light out: living room");
    // Pressing again at a dark room's cord asks for nothing.
    input.use = true;
    frame();
    expect(pulls()).toHaveLength(1);
  });

  it("the fuse box is said, heard and pulled with the same control", () => {
    const { e, input, frame, pulls } = evening("hider");
    const box = MAP.fuseBox!;
    const at: Vec3 = [box.pos[0] + Math.sin(box.yaw) * 0.4, 0, box.pos[2]];
    e.hidersInPlay()[0]!.pos = [...at] as Vec3;
    h!.receive({ t: "correct", pos: at, yaw: 0 });
    frame();
    expect(document.querySelector(".hud-prompt")!.textContent).toContain("Put out the whole house");
    input.use = true;
    frame();
    frame();
    expect(pulls()).toEqual([{ t: "pull", id: box.id }]);
    expect(h!.cues.filter((c) => c === "fuse")).toHaveLength(1);
    expect(document.querySelector(".hud-feed")!.textContent).toContain("whole house is dark");
    expect(h!.session["lamps"].near).toBeNull();
  });

  it("is pulled by the cat's E instead of a swing, and only when the room is dark", () => {
    const { e, friend, input, frame, pulls, start } = evening("seeker");
    const swings = () => h!.socket.sent.filter((m) => m.t === "swing").length;
    e.message(friend, { t: "pull", id: "cord-living" }, start);
    expect(e.state.lamps!.dark).toHaveLength(1);
    frame();
    input.use = input.action = true;
    frame();
    expect(pulls()).toHaveLength(1);
    expect(swings()).toBe(0);
    expect(e.state.lamps!.dark).toHaveLength(0);
    frame();
    expect(pulls()).toHaveLength(1);
    expect(swings()).toBe(1);
  });

  it("takes a second press while the answer is on its way, and a click still swings", () => {
    const { e, friend, input, pulls, start } = evening("seeker");
    const swings = () => h!.socket.sent.filter((m) => m.t === "swing").length;
    e.message(friend, { t: "pull", id: "cord-living" }, start);
    h!.deliver(e, "c1");
    input.use = input.action = true;
    // Two frames without a word from the room.
    h!.frame();
    h!.frame();
    expect([pulls().length, swings()]).toEqual([1, 0]);
    input.use = false;
    h!.frame();
    expect([pulls().length, swings()]).toEqual([1, 1]);
  });

  it("goes by where the cat is after the step of that frame, as the room does", () => {
    for (const [z, move] of [[5.06, -1], [5.04, 1]] as const) {
      const { e, friend, input, frame, pulls, start } = evening("seeker");
      const swings = () => h!.socket.sent.filter((m) => m.t === "swing").length;
      vi.spyOn(h!.session["ctx"].stage.engine, "getDeltaTime").mockReturnValue(34);
      e.message(friend, { t: "pull", id: "cord-living" }, start);
      e.seeker()!.pos = [4.3, 0, z];
      h!.deliver(e, "c1");
      h!.receive({ t: "correct", pos: [4.3, 0, z], yaw: 0 });
      Object.assign(input, { moveZ: move, use: true, action: true });
      frame();
      const reached = move > 0;
      expect([pulls().length, swings(), e.state.lamps!.dark.length], `from ${z}`).toEqual(reached ? [1, 0, 0] : [0, 1, 1]);
      h!.dispose();
      h = null;
      vi.setSystemTime(T0);
    }
  });

  it("shows what the next press does from where the step ended, with cheese beside the cord", () => {
    const { e, me, input, frame, pulls } = evening("hider");
    vi.spyOn(h!.session["ctx"].stage.engine, "getDeltaTime").mockReturnValue(34);
    Object.assign(e.state.cheese[0]!, { state: "dropped", pos: [4.3, 0, 4.86], returnAt: Infinity });
    e.player(me)!.pos = [4.3, 0, 5.55];
    e["sendCheese"]();
    h!.deliver(e, "c1");
    h!.receive({ t: "correct", pos: [4.3, 0, 5.55], yaw: 0 });
    input.moveZ = 1;
    frame();
    const prompt = document.querySelector(".hud-prompt")!.textContent;
    input.moveZ = 0;
    input.use = input.take = true;
    frame();
    expect([prompt, pulls().length]).toEqual(["ETurn off the light", 1]);
  });

  it("is forgotten when the round is over", () => {
    const { e, told, start } = evening("hider");
    e.endRound("hiders", start + 10);
    h!.deliver(e, "c1");
    vi.advanceTimersByTime(3000);
    expect(told.round).toHaveBeenLastCalledWith(null, "day");
    expect(h!.session["lamps"].view).toBeNull();
  });
});
