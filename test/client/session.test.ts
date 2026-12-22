// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { NET, ROUND } from "../../src/shared/constants";
import { loadSettings } from "../../src/client/settings";
import { t } from "../../src/client/ui/i18n";
import { loadSoloSettings } from "../../src/client/ui/solo";
import { settingsSheet } from "../../src/client/ui/screens/settings";
import { join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

let h: Harness | null = null;
afterEach(() => {
  h?.dispose();
  h = null;
});

const bits = () => h!.scene.meshes.filter((m) => m.name.startsWith("fx-") && m.isEnabled()).length;

describe("a catch in a session", () => {
  it("keeps its puff when it ends the round, and drops it when the next round starts", () => {
    const e = newRoom();
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "Friend", 2)!;
    h = startSession();
    h.deliver(e, "c1");
    e.message(e.state.hostId!, { t: "start" }, T0);
    e.advance(T0 + ROUND.hidingMs);
    h.deliver(e, "c1");
    const cat = e.seeker()!;
    const mouse = e.player(cat.id === a ? b : a)!;
    cat.pos = [7, 0, 8];
    mouse.pos = [7, 0, 7.2];
    const at = T0 + ROUND.hidingMs + 1000;
    h.frame();
    e.startSwing(cat, Math.PI, at);
    e.advance(at + NET.windUpMs);
    expect(e.state.phase).toBe("results");
    h.deliver(e, "c1");
    h.frame();
    expect(bits()).toBeGreaterThan(8);
    e.message(e.state.hostId!, { t: "start" }, at + 1000);
    h.deliver(e, "c1");
    expect(bits()).toBe(0);
  });
});

describe("the settings sheet", () => {
  it("keeps the keyboard on the slider while its value changes", () => {
    const s = settingsSheet(loadSettings(), { change: () => undefined, close: () => undefined });
    document.body.append(s.el);
    const volume = () => s.el.querySelector<HTMLInputElement>(`input[aria-label="${t("settings.volume")}"]`)!;
    volume().focus();
    volume().value = "0.75";
    volume().dispatchEvent(new Event("change"));
    expect(document.activeElement).toBe(volume());
    s.el.remove();
  });
});

describe("a player alone with bots, as the client starts it the first time (owner rules)", () => {
  const first = loadSoloSettings();
  for (const solo of [first, { ...first, role: "turns" as const }]) it(`${solo.role}: is not the cat every round, and waits only a few seconds between rounds`, () => {
    const e = newRoom(solo);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const total = solo.bots + 1;
    let asCat = 0;
    let now = T0;
    for (let round = 1; round <= total; round++) {
      expect(e.state.round).toBe(round);
      if (e.seeker()!.id === me) asCat++;
      now += ROUND.hidingMs + e.state.seekingMs;
      e.advance(now);
      const wait = e.state.results!.autoNextAt! - now;
      expect(wait).toBeGreaterThanOrEqual(3_000);
      expect(wait).toBeLessThanOrEqual(8_000);
      // Start skips the wait in every other round; the others start by themselves.
      if (round % 2) e.message(me, { t: "start" }, (now += 500));
      else e.advance((now += wait));
      expect(e.state.phase).toBe("hiding");
    }
    expect(asCat).toBe(solo.role === "turns" ? 1 : 0);
  });
});
