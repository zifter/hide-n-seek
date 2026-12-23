import { describe, expect, it } from "vitest";
import type { RoomView } from "../../src/shared/protocol";
import { hudView, type MaskHud } from "../../src/client/ui/hud/view";

const room = (phase: RoomView["phase"]): RoomView => ({
  code: "ABCD",
  phase,
  round: 1,
  deadline: 0,
  seekingMs: 110_000,
  players: [
    { id: "a", name: "A", color: 0, bot: false, host: true, connected: true, role: "seeker", score: 0 },
    { id: "b", name: "B", color: 1, bot: false, host: false, connected: true, role: "hider", score: 0 },
    { id: "c", name: "", color: 2, bot: true, botName: 1, host: false, connected: true, role: "ghost", score: 0 },
  ],
  settings: { bots: 1, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
  results: null,
  map: "flat",
  nextMap: "flat",
  light: "day",
  nextLight: "day",
  starting: false,
});

describe("HUD view", () => {
  const base = { secondsLeft: 25, now: 0, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "locked" as const };
  it("blacks out the cat while the mice hide", () => {
    const v = hudView({ ...base, room: room("hiding"), role: "seeker" });
    expect(v.backstage).toEqual({ seconds: 25 });
    expect(v.actions).toHaveLength(0);
  });
  it("counts the mice left and shows the net with its cooldown while seeking", () => {
    const v = hudView({ ...base, room: room("seeking"), role: "seeker", now: 1000, nextSwingAt: 1500 });
    expect(v.mice).toEqual({ left: 1, caged: 0, total: 2 });
    expect(v.actions[0]).toMatchObject({ id: "net", disabled: true, ring: 0.5 });
    expect(v.backstage).toBeNull();
  });
  it("shows the cat its items with the key of the one in hand, and a mouse how long a trap holds it", () => {
    const items = [{ kind: "mousetrap" as const, left: 2, selected: false }, { kind: "popper" as const, left: 1, selected: true }];
    const cat = hudView({ ...base, room: room("seeking"), role: "seeker", items });
    expect(cat.actions.map((a) => [a.id, a.key, a.badge, a.active])).toEqual([["item-mousetrap", "1", "×2", false], ["item-popper", "Q", "×1", true], ["net", expect.any(String), undefined, false]]);
    expect(cat.hint).toMatch(/^Q/);
    expect(hudView({ ...base, touch: true, room: room("seeking"), role: "seeker", items }).actions).toEqual([]);
    const held = (touch: boolean) => hudView({ ...base, touch, room: room("seeking"), role: "hider", heldMs: 2100 });
    expect(held(false).actions.at(-1)).toMatchObject({ id: "held", icon: "trap" });
    for (const touch of [false, true]) expect(held(touch).prompt!.text).toContain("3");
  });
  it("shows a mouse and the cat their coins, a ghost and a room without coins none", () => {
    const coins = (role: "hider" | "seeker" | "ghost", n: number | null | undefined) => hudView({ ...base, room: room("seeking"), role, coins: n }).coins;
    expect([coins("hider", 7), coins("seeker", 0), coins("ghost", 7), coins("hider", null), coins("hider", undefined)]).toEqual(["7", "0", null, null, null]);
  });
  it("shows a late spectator the timer and the watching note, no mice or goals", () => {
    const v = hudView({ ...base, room: room("seeking"), role: "spectator" });
    expect(v.mice).toBeNull();
    expect(v.spectatorCard).toBe(true);
    expect(v.phase).toBe("Watching");
    expect(v.center).toBe("A 0 · B 0 · Pugovka 0");
  });

  it("starts the controls hint with how to look around until the view holds the mouse", () => {
    const hint = (mouseLook: "locked" | "click" | "drag", touch = false) => hudView({ ...base, room: room("seeking"), role: "hider", mouseLook, touch }).hint;
    expect(hint("click")).toMatch(/^Click to look around with the mouse · WASD/);
    expect(hint("drag")).toMatch(/^Hold the mouse button and drag to look around · WASD/);
    expect(hint("locked")).toMatch(/^WASD/);
    expect(hint("click", true)).toBe("");
  });

  it("hides between rounds and asks phones to turn sideways", () => {
    expect(hudView({ ...base, room: room("results"), role: "none" }).visible).toBe(false);
    expect(hudView({ ...base, room: room("seeking"), role: "hider", touch: true, portrait: true }).rotate).toBe(true);
  });

  describe("the disguise (spec hider-disguise, game-ui mouse HUD)", () => {
    const mask = { charges: 1, nextAt: null, disguised: false, since: 0, next: "mug" as const, error: null, first: false };
    const view = (m: Partial<MaskHud>, over: { now?: number; touch?: boolean } = {}) => hudView({ ...base, room: room("seeking"), role: "hider", mask: { ...mask, ...m }, ...over });
    it("names the object it would become, and says what it is for until it was used once", () => {
      expect(view({}).prompt).toEqual({ text: "Q Become a mug", tone: "accent", touch: false });
      expect(view({ first: true }).prompt!.text).toMatch(/^Q Become a mug: /);
      expect(view({}).actions[0]).toMatchObject({ id: "mask", key: "Q", disabled: false, ring: 0 });
    });
    it("is off with a reason when nothing is near or there is no room", () => {
      expect(view({ next: "nothingNear" }).prompt).toMatchObject({ text: "Nothing to become here", tone: "off" });
      expect(view({ next: "nothingNear" }).actions[0]!.disabled).toBe(true);
      expect(view({ next: "noRoom" }).prompt!.text).toBe("Not enough room");
    });
    it("counts down to the next charge", () => {
      const v = view({ charges: 0, nextAt: 31_000 }, { now: 1000 });
      expect(v.actions[0]).toMatchObject({ disabled: true, badge: "30", ring: 0.5 });
      expect(v.prompt).toBeNull();
      expect(view({ charges: 0, nextAt: 31_000, error: "noCharge" }).prompt!.text).toBe("The mask isn’t ready");
    });
    it("drains while disguised, offers the way back, and warns before it ends", () => {
      const v = view({ charges: 0, disguised: true, since: 0, nextAt: 60_000 }, { now: 22_500 });
      expect(v.actions[0]).toMatchObject({ icon: "mouse", active: true, disabled: false, ring: 0.5, badge: "23" });
      expect(v.prompt!.text).toBe("Q Be a mouse again · Z, C or the wheel turn the object");
      // On touch the two buttons say it.
      expect(view({ charges: 0, disguised: true, since: 0 }, { now: 1000, touch: true }).prompt!.text).toBe("Q Be a mouse again");
      expect(view({ charges: 0, disguised: true, since: 0 }, { now: 40_000 }).prompt!.text).toBe("The mask comes off in 5");
    });
    it("the key E says what it does at a light cord; cheese in reach comes first", () => {
      const at = (over: object) => hudView({ ...base, room: room("seeking"), role: "hider", mask: { ...mask }, hands: { carrying: false, near: false, progress: null, failed: false }, lamp: "off", ...over });
      expect(at({}).prompt!.text).toBe("E Turn off the light");
      expect(at({}).actions.filter((a) => a.key === "E")).toMatchObject([{ icon: "lamp", label: "Lights out", disabled: false }]);
      expect(at({ hands: { carrying: false, near: true, progress: null, failed: false } }).prompt!.text).toBe("E Hold to take the cheese");
      const cat = at({ role: "seeker", mask: null, hands: null, lamp: "on" });
      expect(cat.prompt!.text).toBe("E Turn on the light");
      expect(cat.actions.map((a) => [a.key, a.icon])).toEqual([["E", "lamp"], ["LMB", "net"]]);
      expect(at({ touch: true }).actions).toHaveLength(0);
      expect(at({ replay: true }).prompt).toBeNull();
    });
    it("has no tile on touch (the button is there), and nothing for the cat", () => {
      expect(view({}, { touch: true }).actions).toHaveLength(0);
      expect(view({}, { touch: true }).prompt!.touch).toBe(true);
      expect(hudView({ ...base, room: room("seeking"), role: "seeker", mask }).prompt).toBeNull();
    });
  });
});
