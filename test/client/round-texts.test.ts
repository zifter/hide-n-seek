// @vitest-environment happy-dom
// What is written over a round: one line does not lie on another, and each says plainly what happened (playtest of 2026-12-26).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { houseNamed } from "../../src/shared/maps/house";
import type { RoomView } from "../../src/shared/protocol";
import { MOMENT_MS, Moments } from "../../src/client/ui/hud/moments";
import { hudView, type HudInput } from "../../src/client/ui/hud/view";
import { setLang, t } from "../../src/client/ui/i18n";
import { icon } from "../../src/client/ui/icons";
import { TouchInput } from "../../src/client/input/touch";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const HOUSE = houseNamed("house:garden-flat");
beforeEach(() => setLang("en", null));

describe("the lines of a moment", () => {
  let m: Moments;
  beforeEach(() => (m = new Moments()));
  afterEach(() => m.dispose());
  const shown = () => [...m.el.querySelectorAll<HTMLElement>("[data-moment]")].map((e) => e.dataset["moment"]);

  it("caught in the first seconds: my line takes the place of 'the cat is looking'", () => {
    m.seek("hider");
    m.caught(["Me"], 4, true);
    expect(shown()).toEqual(["catch"]);
    expect(m.el.textContent).toContain(t("notice.caughtYou"));
  });
  it("a second catch takes the place of the first one, and the finale keeps its own", () => {
    m.finale(30);
    m.caught(["A"], 4);
    m.caught(["B"], 3);
    expect(shown()).toEqual(["finale", "catch"]);
    expect(m.el.querySelector(".moment-catch")!.className).toContain("below");
    expect(m.el.textContent).toContain("B");
  });
});

const room = (phase: RoomView["phase"]): RoomView => ({
  code: "ABCD", phase, round: 1, deadline: 0, seekingMs: 110_000,
  players: [
    { id: "a", name: "A", color: 0, bot: false, host: true, connected: true, role: "seeker", score: 0 },
    { id: "b", name: "B", color: 1, bot: false, host: false, connected: true, role: "hider", score: 0 },
  ],
  settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
  results: null, map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false,
});
const base: HudInput = { room: room("hiding"), role: "hider", secondsLeft: 15, now: 0, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "click" };

describe("while the card with my role is up", () => {
  const mask = { charges: 1, nextAt: null, disguised: false, since: 0, next: "mug" as const, error: null, first: true };
  it("a mouse reads the keys on the card only: the lines over its own body wait", () => {
    const before = hudView({ ...base, mask });
    expect([before.hint !== "", before.prompt !== null]).toEqual([true, true]);
    const v = hudView({ ...base, mask, card: true });
    expect([v.hint, v.prompt]).toEqual(["", null]);
  });

  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
    vi.useRealTimers();
    localStorage.clear();
  });
  it("the notice of an evening round is read after it, for as long as ever", () => {
    vi.useFakeTimers({ now: T0, toFake: ["Date", "performance", "setTimeout", "clearTimeout"] });
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, HOUSE, null).state, HOUSE, { botsEnabled: true, random: () => `tok${++n}`, light: () => "evening" });
    h = startSession();
    (h.session["ctx"].world as unknown as { map: typeof HOUSE }).map = HOUSE;
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "Friend", 2);
    e.message(me, { t: "settings", seekerMode: "notHost" }, T0);
    e.start(T0);
    h.deliver(e, "c1");
    h.frame();
    const feed = () => document.querySelector<HTMLElement>(".hud-feed")!;
    expect(h.session["room"]).toMatchObject({ phase: "hiding", light: "evening" });
    expect(document.querySelector('[data-moment="reveal"]')).not.toBeNull();
    expect(feed().hidden).toBe(true);
    for (let ms = 0; ms < MOMENT_MS.firstReveal + 200; ms += 200) {
      vi.advanceTimersByTime(200);
      h.frame();
    }
    expect(document.querySelector('[data-moment="reveal"]')).toBeNull();
    expect(feed().hidden).toBe(false);
    expect(feed().textContent).toContain("Evening round");
    vi.advanceTimersByTime(3500);
    h.frame();
    expect(feed().hidden).toBe(false);
  });
});

describe("a second item", () => {
  const items = [{ kind: "mousetrap" as const, left: 1, selected: true }, { kind: "netgun" as const, left: 2, selected: false }];
  const cat = (touch: boolean, swap: boolean, other: HudInput["other"] = "netgun") => hudView({ ...base, room: room("seeking"), role: "seeker", touch, items, other, first: { cage: false, cageCat: false, gun: false, swap } }).prompt?.text;
  it("the first time a line says how to change to it, on a phone and with keys", () => {
    expect(cat(true, true)).toBe(t("hint.swapTouch", { item: t("item.netgun") }));
    expect(cat(false, true)).toBe("3 Change item: Net gun. The wheel does it too");
    expect([cat(true, false), cat(true, true, null)]).toEqual([undefined, undefined]);
  });
  it("the button shows the other one and an arrow to each side", () => {
    const touch = new TouchInput(document.body.appendChild(document.createElement("div")));
    touch.setRole("seeker", true, true);
    const b = touch.el.querySelector<HTMLElement>(".tbtn-item")!;
    touch.setItem({ icon: "trap", label: "item.mousetrap", left: 1, other: null });
    expect([b.classList.contains("more"), b.getAttribute("aria-label")]).toEqual([false, "Mousetrap ×1"]);
    touch.setItem({ icon: "trap", label: "item.mousetrap", left: 1, other: "netgun" });
    expect(b.classList.contains("more")).toBe(true);
    expect(b.querySelector(".titem-other use")!.getAttribute("href")).toBe(icon("netgun").querySelector("use")!.getAttribute("href"));
    expect(b.querySelectorAll(".titem-way")).toHaveLength(2);
    expect(b.getAttribute("aria-label")).toContain(t("touch.swipeItem"));
    touch.dispose();
  });
});

describe("the cage is open", () => {
  it("the line says how many got out, not how many are free", () => {
    const said = (n: number) => [t("notice.cageOpened", { name: "Sushka", n }), t("notice.cageOpenedCat", { n }), t("notice.cageOpenedYou", { n })];
    for (const s of said(1)) expect(s).toMatch(/1 mouse got out$/);
    for (const s of said(2)) expect(s).toMatch(/2 mice got out$/);
    setLang("ru", null);
    for (const s of said(1)) expect(s).toMatch(/Из неё выбегает 1 мышь$/);
    for (const s of said(3)) expect(s).toMatch(/Из неё выбегают 3 мыши$/);
    for (const s of said(5)) expect(s).toMatch(/Из неё выбегает 5 мышей$/);
  });
});
