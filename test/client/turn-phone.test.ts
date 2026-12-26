// @vitest-environment happy-dom
// A phone held upright: alone with bots the round waits for it, with friends it does not (playtest of 2026-12-26).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ROUND } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import { setLang, t } from "../../src/client/ui/i18n";
import { playUpright } from "../../src/client/ui/turn-phone";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const hold = (w: number, h: number) => (Object.assign(window, { innerWidth: w, innerHeight: h }), undefined);
const [UPRIGHT, SIDEWAYS] = [[390, 664], [664, 390]] as const;
let h: Harness;
let e: RoomEngine;
beforeEach(() => {
  setLang("en", null);
  vi.useFakeTimers({ now: T0, toFake: ["Date", "performance", "setTimeout", "clearTimeout"] });
  hold(...UPRIGHT);
});
afterEach(() => {
  h.dispose();
  vi.useRealTimers();
  playUpright(false);
  hold(1024, 768);
});

const opts = { botsEnabled: true, loadWaitMs: ROUND.loadWaitMs };
/** Me on a phone in a room; `friend`: somebody else is there too. */
async function room(friend: boolean, touch = true) {
  e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, null).state, FLAT, opts);
  h = startSession({ touch });
  const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
  const other = friend ? join(e, "c2", "Friend", 2)! : null;
  if (!friend) e.message(me, { t: "settings", bots: 2 }, T0);
  if (other) e.message(other, { t: "ready", map: FLAT.id }, T0);
  let sent = 0;
  /** Some time goes by: the room and the page hear of each other, and a frame is drawn. */
  const pass = async (ms = 0) => {
    vi.advanceTimersByTime(ms);
    if (ms) e.advance(Date.now());
    for (let i = 0; i < 3; i++) {
      h.deliver(e, "c1");
      await Promise.resolve();
      await Promise.resolve();
      h.frame();
      for (; sent < h.socket.sent.length; sent++) if (h.socket.sent[sent]!.t !== "join") e.message(me, h.socket.sent[sent]!, Date.now());
    }
    h.deliver(e, "c1");
    h.frame();
  };
  await pass();
  const start = async () => {
    e.message(me, { t: "start" }, Date.now());
    await pass();
  };
  return { me, start, pass };
}
const full = () => document.querySelector<HTMLElement>(".turn-phone")!;
const strip = () => document.querySelector<HTMLElement>(".turn-strip")!;

describe("alone with bots", () => {
  it("the time to hide starts when the phone is turned, whole", async () => {
    const { start, pass } = await room(false);
    expect([full().hidden, strip().hidden]).toEqual([true, false]);
    await start();
    await pass(ROUND.loadWaitMs * 3);
    expect(e.view()).toMatchObject({ phase: "lobby", starting: true });
    expect([full().hidden, strip().hidden]).toEqual([false, true]);
    expect(full().textContent).toContain(t("turn.waits"));
    hold(...SIDEWAYS);
    await pass();
    expect(e.view()).toMatchObject({ phase: "hiding", deadline: Date.now() + ROUND.hidingMs });
    expect(full().hidden).toBe(true);
  });

  it("the next round waits too when the phone is upright on the results", async () => {
    hold(...SIDEWAYS);
    const { start, pass } = await room(false);
    await start();
    expect(e.view().phase).toBe("hiding");
    e.endRound("hiders", Date.now());
    hold(...UPRIGHT);
    await pass();
    await pass(ROUND.resultsAloneMs * 2);
    expect(e.view()).toMatchObject({ phase: "results", starting: true });
    hold(...SIDEWAYS);
    await pass();
    expect(e.view().phase).toBe("hiding");
  });

  it("turning it upright in the middle of a round stops nothing", async () => {
    hold(...SIDEWAYS);
    const { start, pass } = await room(false);
    await start();
    hold(...UPRIGHT);
    await pass(3000);
    expect(e.view()).toMatchObject({ phase: "hiding", deadline: Date.now() + ROUND.hidingMs - 3000 });
    expect(full().textContent).toContain(t("turn.running", { time: "0:12" }));
    await pass(ROUND.hidingMs);
    expect(e.view().phase).toBe("seeking");
  });

  it("a device that does not turn plays as it is held", async () => {
    const { start, pass } = await room(false);
    await start();
    full().querySelector("button")!.click();
    await pass();
    expect(e.view().phase).toBe("hiding");
    expect([full().hidden, strip().hidden]).toEqual([true, true]);
  });

  it("a computer with a narrow window waits for nothing", async () => {
    const { start } = await room(false, false);
    await start();
    expect(e.view().phase).toBe("hiding");
    expect([full().hidden, strip().hidden]).toEqual([true, true]);
  });
});

describe("with friends", () => {
  it("nobody waits for one phone: it is asked in the lobby and sees how much time is left", async () => {
    const { start } = await room(true);
    expect(strip().hidden).toBe(false);
    expect(strip().textContent).toContain(t("turn.line"));
    await start();
    expect(e.view()).toMatchObject({ phase: "hiding", deadline: Date.now() + ROUND.hidingMs });
    expect(full().textContent).toContain("0:15");
  });
});
