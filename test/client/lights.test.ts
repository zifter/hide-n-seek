// @vitest-environment happy-dom
// Light cords on the client (OpenSpec lights-out): the control, and what the picture is told.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import { emptyInput, type InputState } from "../../src/client/input/input";
import type { EveningView } from "../../src/client/scene/evening";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const MAP = houseNamed("house:garden-flat");
const CORD = MAP.cords.find((c) => c.room === "living")!;
const AT: Vec3 = [CORD.pos[0], 0, CORD.pos[2] - 0.4];

let h: Harness | null = null;
beforeEach(() => void vi.useFakeTimers({ now: T0, toFake: ["Date", "performance", "setTimeout", "clearTimeout"] }));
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
    expect(told.round).toHaveBeenLastCalledWith(MAP, "evening");
    frame();
    expect(told.frame).toHaveBeenCalled();
    input.take = true;
    for (let i = 0; i < 5; i++) frame();
    expect(pulls()).toEqual([{ t: "pull", id: "cord-living" }]);
    expect(e.state.lamps!.dark.map((d) => d.room)).toEqual(["living"]);
    expect(told.set.mock.calls.at(-1)![0]).toMatchObject({ dark: [{ room: "living" }] });
    expect(told.set.mock.calls.at(-1)![1]).toMatchObject({ kind: "off", id: "cord-living" });
    // Pressing again at a dark room's cord asks for nothing.
    input.take = false;
    frame();
    input.take = true;
    frame();
    expect(pulls()).toHaveLength(1);
  });

  it("is pulled by the cat's E instead of a swing, and only when the room is dark", () => {
    const { e, friend, input, frame, pulls, start } = evening("seeker");
    const swings = () => h!.socket.sent.filter((m) => m.t === "swing").length;
    e.message(friend, { t: "pull", id: "cord-living" }, start);
    expect(e.state.lamps!.dark).toHaveLength(1);
    frame();
    input.take = input.action = true;
    frame();
    expect(pulls()).toHaveLength(1);
    expect(swings()).toBe(0);
    expect(e.state.lamps!.dark).toHaveLength(0);
    input.take = input.action = false;
    frame();
    input.take = input.action = true;
    frame();
    expect(pulls()).toHaveLength(1);
    expect(swings()).toBe(1);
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
