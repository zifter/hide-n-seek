// @vitest-environment happy-dom
// add-solo-bots 5.1 (review of PR #15): the host's "Bots seek too" toggle is reachable in every
// seeker mode where it matters, so a host alone with bots in "never me" can let them seek.
import { describe, expect, it } from "vitest";
import { botControls } from "../../src/client/ui/panels";
import type { ClientMsg, RoomView } from "../../src/shared/protocol";

const room = (seekerMode: "rotate" | "me" | "notMe", botsSeek = false): RoomView =>
  ({
    code: "ABCD",
    phase: "lobby",
    players: [{ id: "me", name: "Me", color: 0, host: true, connected: true, score: 0, role: "none", leader: false }],
    self: { id: "me" },
    bots: { available: true, solo: false, count: 3, max: 9, difficulty: "normal", seekerMode, botsSeek, reservations: 0, readyAt: 0 },
  }) as unknown as RoomView;

describe("host bot controls: bots seek toggle", () => {
  it("is shown in take turns and in never me, with the current value, and not in always me", () => {
    for (const mode of ["rotate", "notMe"] as const) {
      const el = botControls(room(mode), () => {})!;
      const box = el.querySelector(".bots-seek input[type=checkbox]") as HTMLInputElement | null;
      expect(box, mode).not.toBeNull();
      expect(box!.checked).toBe(false);
    }
    expect(botControls(room("notMe", true), () => {})!.querySelector<HTMLInputElement>(".bots-seek input")!.checked).toBe(true);
    expect(botControls(room("me"), () => {})!.querySelector(".bots-seek")).toBeNull();
  });

  it("in never me, turning it on keeps the mode and lets bots seek", () => {
    const sent: ClientMsg[] = [];
    const el = botControls(room("notMe"), (m) => sent.push(m))!;
    const box = el.querySelector(".bots-seek input") as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(sent).toEqual([{ v: 2, t: "setSeekerMode", mode: "notMe", botsSeek: true }]);
  });
});
