import { describe, expect, it } from "vitest";
import type { RoomView } from "../../src/shared/protocol";
import { hudView } from "../../src/client/ui/hud/view";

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
    expect(v.mice).toEqual({ left: 1, total: 2 });
    expect(v.actions[0]).toMatchObject({ id: "net", disabled: true, ring: 0.5 });
    expect(v.backstage).toBeNull();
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
});
