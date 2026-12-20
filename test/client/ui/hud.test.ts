// @vitest-environment happy-dom
// HUD view and components (redesign-game-ui 3.1, D5).
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../../../src/client/i18n";
import { Hud, splitKeyHint } from "../../../src/client/ui/hud/hud";
import { buildHudView, type HudSource } from "../../../src/client/ui/hud/view";
import { room } from "../../ui-harness/fixtures";
import type { RoomView } from "../../../src/shared/protocol";

const mem = { getItem: () => null, setItem: () => {} };
beforeEach(() => setLang("ru", mem));

const T0 = 1_000_000;
function seeking(role: RoomView["self"]["role"], patch: Partial<RoomView["self"]> = {}): RoomView {
  const r = room("seeking");
  r.phaseEndsAt = T0 + 102_000;
  r.delivered = 1;
  r.self = { ...r.self, role, ...patch };
  return r;
}
const src = (r: RoomView, extra: Partial<HudSource> = {}): HudSource => ({ room: r, serverNow: T0, now: 5000, touchMode: false, needLock: false, portrait: false, lastSwingAt: -1e9, hint: "", feed: [], ...extra });

describe("HUD view (D5)", () => {
  it("is hidden outside a round", () => {
    expect(buildHudView(src(room("lobby"))).visible).toBe(false);
  });

  it("mouse: timer, mice left, cheese, coins and the action bar without crouch", () => {
    const v = buildHudView(src(seeking("hider", { charges: { charges: 1, cap: 2, nextChargeAt: null, disguisedSince: null, prop: null } }), { cheese: { carrying: false, inRange: true, progress: 0.55 } }));
    expect(v.timer).toEqual({ text: "1:42", tone: "live" });
    expect(v.phase).toBe("Кот ищет");
    expect(v.mice).toEqual({ left: 3, total: 4 });
    expect(v.cheese).toBe(1);
    expect(v.coins).toBe("9");
    expect(v.actions.map((a) => a.id)).toEqual(["disguise", "cheese", "jump"]);
    expect(v.actions[0]).toMatchObject({ key: "Q", badge: "1", ring: 1, disabled: false });
    expect(v.actions[1]).toMatchObject({ ring: 0.55, disabled: false });
    expect(JSON.stringify(v)).not.toMatch(/crouch|присед/i);
  });

  it("disguised mouse: back button with a draining ring", () => {
    const v = buildHudView(src(seeking("hider", { charges: { charges: 0, cap: 2, nextChargeAt: null, disguisedSince: T0 - 22_500, prop: "mug" } })));
    expect(v.actions[0]).toMatchObject({ label: "Снять", icon: "mouse", ring: 0.5, active: true });
  });

  it("cat: net cooldown, item and the last 10 s in ginger", () => {
    const r = seeking("seeker", { swingReadyAt: T0 + 500 });
    r.phaseEndsAt = T0 + 14_000;
    expect(buildHudView(src(r)).timer.tone).toBe("live");
    r.phaseEndsAt = T0 + 9_000;
    const v = buildHudView(src(r, { item: { kind: "mousetrap", left: 2 } }));
    expect(v.timer.tone).toBe("late");
    expect(v.phase).toBe("Поиск");
    expect(v.actions.map((a) => a.id)).toEqual(["net", "item", "jump"]);
    expect(v.actions[0]).toMatchObject({ disabled: true, ring: 0.5 });
    expect(v.actions[1]).toMatchObject({ badge: "2", label: "Капкан" });
  });

  it("cat during hiding sees the backstage countdown", () => {
    const r = seeking("seeker");
    r.phase = "hiding";
    r.phaseEndsAt = T0 + 18_000;
    expect(buildHudView(src(r)).backstage).toEqual({ seconds: 18 });
  });

  it("ghost: prank cooldown ring, up and down", () => {
    const v = buildHudView(src(seeking("ghost", { prankReadyAt: T0 + 4000 })));
    expect(v.phase).toBe("Призрак");
    expect(v.actions[0]!.icon).toBe("prank");
    expect(v.actions.map((a) => a.id)).toEqual(["prank", "up", "down"]);
    expect(v.actions[0]!.ring).toBe(0.6);
  });

  it("restricted spectator: no hider data, the next-round card", () => {
    const r = seeking("spectator");
    const v = buildHudView(src(r));
    expect(v.mice).toBeNull();
    expect(v.coins).toBeNull();
    expect(v.spectatorCard).toBe(true);
    expect(v.actions).toEqual([]);
    expect(v.cheese).toBe(1);
  });

  it("a round that starts before the art shows the loading notice, then the box fallback (D4.7, D12)", () => {
    expect(buildHudView(src(seeking("hider"), { art: 0.64 })).loading).toBe("Загружаем дом… 64%");
    expect(buildHudView(src(seeking("hider"), { art: "failed" })).loading).toBe("Дом не загрузился. Играем с коробками");
    expect(buildHudView(src(seeking("hider"), { art: null })).loading).toBe("");
  });

  it("touch mode has no desktop action bar", () => {
    expect(buildHudView(src(seeking("hider"), { touchMode: true })).actions).toEqual([]);
  });
});

describe("HUD components (D5)", () => {
  it("splits a leading key out of a hint into a key cap", () => {
    expect(splitKeyHint("Q Стать: тапок")).toEqual({ key: "Q", text: "Стать: тапок" });
    expect(splitKeyHint("Держи E")).toEqual({ key: "", text: "Держи E" });
  });

  it("writes the DOM only on change: at most 30 writes per second over a quiet round", () => {
    let writes = 0;
    const hud = new Hud(() => writes++);
    document.body.append(hud.el);
    const r = seeking("hider", { charges: { charges: 0, cap: 2, nextChargeAt: T0 + 60_000, disguisedSince: null, prop: null } });
    hud.update(buildHudView(src(r)));
    writes = 0;
    // 10 seconds at 60 fps, no input: the timer ticks, the charge ring creeps.
    for (let f = 0; f < 600; f++) {
      const now = T0 + (f * 1000) / 60;
      hud.update(buildHudView(src(r, { serverNow: now, now: 5000 + (f * 1000) / 60 })));
    }
    expect(writes / 10).toBeLessThanOrEqual(30);
    expect(hud.el.querySelector(".hud-timer")!.textContent).toBe("1:33");
    expect(hud.el.querySelector("[data-act=disguise]")!.getAttribute("data-state")).toBe("off");
  });

  it("renders the phase, cheese and mice as pips, and the action keys", () => {
    const hud = new Hud();
    hud.update(buildHudView(src(seeking("hider", { charges: { charges: 1, cap: 2, nextChargeAt: null, disguisedSince: null, prop: null } }))));
    expect(hud.el.querySelector(".hud-phase")!.textContent).toBe("Кот ищет");
    expect(hud.el.querySelectorAll(".pip-cheese.on")).toHaveLength(1);
    expect(hud.el.querySelectorAll(".pip-cheese")).toHaveLength(3);
    expect(hud.el.querySelectorAll(".pip-mouse")).toHaveLength(4);
    expect(hud.el.querySelectorAll(".pip-mouse.out")).toHaveLength(1);
    expect(hud.el.querySelector(".hud-mice")!.getAttribute("aria-label")).toBe("Мыши: 3/4");
    expect([...hud.el.querySelectorAll(".act-key")].map((e) => e.textContent)).toEqual(["Q", "E", "Space"]);
    expect(hud.el.hidden).toBe(false);
  });
});
