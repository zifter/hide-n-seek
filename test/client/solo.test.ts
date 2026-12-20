// add-solo-bots 5.1: solo settings remembered on the device, bot keys in both dictionaries, and a
// bot's leave notice with its localized name.
import { afterEach, describe, expect, it } from "vitest";
import { dictionaries, setLang, tNotice } from "../../src/client/i18n";
import { botControls } from "../../src/client/ui/panels";
import { loadSoloSettings, saveSoloSettings } from "../../src/client/ui/start";
import type { RoomView } from "../../src/shared/protocol";

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe("solo client (add-solo-bots 5.1)", () => {
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("Remembered settings: the panel shows the role, bot count and difficulty chosen last time", () => {
    (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
    expect(loadSoloSettings()).toEqual({ role: "mouse", bots: 5, difficulty: "normal", map: "grandma-house" });
    saveSoloSettings({ role: "turns", bots: 3, difficulty: "hard", map: "random" });
    expect(loadSoloSettings()).toEqual({ role: "turns", bots: 3, difficulty: "hard", map: "random" });
  });

  it("ignores stored settings out of range", () => {
    const st = new MemStorage();
    st.setItem("nooks:solo", JSON.stringify({ role: "cat", bots: 12, difficulty: "insane", map: 7 }));
    (globalThis as { localStorage?: unknown }).localStorage = st;
    expect(loadSoloSettings()).toEqual({ role: "mouse", bots: 5, difficulty: "normal", map: "grandma-house" });
  });

  it("both dictionaries have the bot names, the bot controls and the solo keys", () => {
    const { en, ru } = dictionaries();
    const keys = [
      ...Array.from({ length: 12 }, (_, i) => `bot.name.${i + 1}`),
      "bot.badge",
      "bot.leaving",
      "bot.waiting",
      ...["title", "count", "add", "remove", "easy", "normal", "hard", "whoSeeks", "rotate", "me", "notMe", "botsSeek", "reserved", "offer", "rateLimited", "unavailable", "invalid"].map((k) => `bots.${k}`),
      ...["title", "role", "roleMouse", "roleSeeker", "roleTurns", "bots", "difficulty", "start", "change", "applyNext", "unavailable"].map((k) => `solo.${k}`),
    ];
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(ru[k], k).toBeTruthy();
    }
    // Cute mouse names, never "Bot 1".
    expect(ru["bot.name.1"]).toBe("Пуговка");
    expect(Object.keys(en).filter((k) => k.startsWith("bot.name.")).every((k) => !/bot\s*\d/i.test(en[k]!))).toBe(true);
  });

  it("a bot's leave notice shows its localized name", () => {
    setLang("ru", new MemStorage());
    expect(tNotice("left", { name: "Pugovka", bot: "bot.name.1" })).toContain("Пуговка");
    setLang("en", new MemStorage());
    expect(tNotice("left", { name: "Pugovka", bot: "bot.name.1" })).toContain("Pugovka");
  });
});

describe("bot UI with BOTS_ENABLED off (add-solo-bots 6.1)", () => {
  const room = (available: boolean, host: boolean): RoomView =>
    ({
      code: "ABCD",
      phase: "lobby",
      players: [{ id: "me", name: "Me", color: 0, host, connected: true, score: 0, role: "none", leader: false }],
      self: { id: "me" },
      ...(available !== null ? { bots: { available, solo: false, count: 0, max: 9, difficulty: "normal", seekerMode: "rotate", botsSeek: false, reservations: 0, readyAt: 0 } } : {}),
    }) as unknown as RoomView;
  it("shows no host bot controls when bots are unavailable, absent or the player is not the host", () => {
    expect(botControls(room(false, true), () => {})).toBeNull();
    expect(botControls({ ...room(true, true), bots: undefined } as RoomView, () => {})).toBeNull();
    expect(botControls(room(true, false), () => {})).toBeNull();
  });
});
