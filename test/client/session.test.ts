// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { NET, ROUND } from "../../src/shared/constants";
import { loadSettings } from "../../src/client/settings";
import { setLang, t } from "../../src/client/ui/i18n";
import { renderPause } from "../../src/client/ui/screens/pause";
import { loadSoloSettings } from "../../src/client/ui/solo";
import { settingsSheet } from "../../src/client/ui/screens/settings";
import { emptyInput } from "../../src/client/input/input";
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

describe("the first round of a new player", () => {
  const solo = { ...loadSoloSettings(), bots: 2 };
  const start = (over: Parameters<typeof startSession>[0] = {}) => {
    const e = newRoom(solo);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    h = startSession(over);
    // In the room's own order: the round's room and start position go out before the welcome.
    expect(e.out.map((o) => ("msg" in o ? o.msg.t : "close"))).toEqual(["room", "correct", "welcome"]);
    h.deliver(e, "c1");
    return { e, me };
  };
  const card = () => document.querySelector('[data-moment="reveal"]');

  it("shows the role, the goal and this device's controls", () => {
    localStorage.clear();
    sessionStorage.clear();
    start();
    expect(card()!.textContent).toContain(t("reveal.mouse"));
    expect(card()!.textContent).toContain("WASD");
    expect(card()!.textContent).toContain(t("rules.look"));
    h!.frame();
    expect(document.querySelector(".hud-phase")!.textContent).toBe(t("hud.first.hide"));
    // A newcomer's first key press does not take the card away before it can be read.
    window.dispatchEvent(new Event("keydown"));
    expect(card()).not.toBeNull();
  });

  it("shows touch controls on a phone, and a reload does not replay the card", () => {
    sessionStorage.clear();
    start({ touch: true });
    expect(card()!.textContent).toContain(t("rules.touchMove"));
    expect(card()!.textContent).not.toContain("WASD");
    h!.dispose();
    start({ touch: true });
    expect(card()).toBeNull();
  });

  it("the help ends after the first rounds", () => {
    localStorage.setItem("nooks:rounds", "3");
    sessionStorage.clear();
    start();
    h!.frame();
    expect(document.querySelector(".hud-phase")!.textContent).toBe(t("hud.phase.hide.hider"));
    window.dispatchEvent(new Event("keydown"));
    expect(card()).toBeNull();
  });

  it("the caught player reads \"you\", a spectator reads nothing", () => {
    sessionStorage.clear();
    const { me } = start();
    h!.receive({ t: "catch", ids: [me], by: "b1", left: 1, pos: [1, 0, 1] });
    expect(document.querySelector(".catch-title")!.textContent).toBe(t("notice.caughtYou"));
    h!.dispose();
    const { e } = start();
    const v = e.view();
    v.players.find((p) => p.id === me)!.role = "spectator";
    h!.receive({ t: "room", now: T0, room: v } as never);
    h!.receive({ t: "catch", ids: ["b2"], by: "b1", left: 1 });
    h!.frame();
    expect(document.querySelector(".catch-title")).toBeNull();
    expect(document.querySelector(".hud")!.textContent).not.toContain(t("catch.left", { n: 1 }));
  });
});

describe("the first solo round can be played", () => {
  for (const role of ["mouse", "seeker"] as const) {
    it(`as the ${role}`, () => {
      const e = newRoom({ role, bots: 2, difficulty: "normal" });
      const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
      const input = { ...emptyInput(), moveZ: 1, action: true };
      h = startSession({ input: { read: () => ({ ...input }), reset: () => undefined, dispose: () => undefined } as never });
      Object.defineProperty(h.scene.getEngine(), "getDeltaTime", { value: () => 50 });
      h.deliver(e, "c1");
      const sent = (kind: string) => h!.socket.sent.filter((m) => m.t === kind);
      if (role === "seeker") {
        // The cat waits during hiding.
        e.advance(T0 + ROUND.hidingMs);
        h.deliver(e, "c1");
      }
      const from = [...e.player(me)!.pos];
      for (let i = 0; i < 20; i++) h.frame();
      const at = h.session["local"]!.body.pos;
      expect(Math.hypot(at[0] - from[0]!, at[2] - from[2]!)).toBeGreaterThan(0.5);
      expect(sent("move").length).toBeGreaterThan(0);
      expect(sent("swing").length > 0).toBe(role === "seeker");
    });
  }
});

describe("pause", () => {
  it("stays on the rules through a role and a language change", () => {
    const root = document.createElement("div");
    let role: "hider" | "ghost" = "hider";
    const p = renderPause(root, { resume: () => undefined, settings: () => undefined, leave: () => undefined, secondsLeft: () => 30, role: () => role, touch: false });
    [...root.querySelectorAll("button")].find((b) => b.textContent === t("pause.rules"))!.click();
    expect(root.textContent).toContain(t("reveal.mouseGoal"));
    role = "ghost";
    p.refresh();
    expect(root.textContent).toContain(t("rules.tip.ghost"));
    setLang("ru");
    expect(root.textContent).toContain(t("rules.tip.ghost", undefined, "ru"));
    p.close();
    setLang("en");
    expect(root.textContent).toContain(t("rules.tip.ghost", undefined, "ru"));
  });
});
