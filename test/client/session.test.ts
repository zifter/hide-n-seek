// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapWithCage } from "../../src/shared/cage";
import { DISGUISE, NET, ROUND } from "../../src/shared/constants";
import { DesktopInput, emptyInput } from "../../src/client/input/input";
import { loadSettings } from "../../src/client/settings";
import { setLang, t } from "../../src/client/ui/i18n";
import { renderPause } from "../../src/client/ui/screens/pause";
import { loadSoloSettings } from "../../src/client/ui/solo";
import { settingsSheet } from "../../src/client/ui/screens/settings";
import { CATCH_MOMENT, CATCH_MOMENT_MS, replayView, shotAt, ShotRecorder } from "../../src/client/game/catch-moment";
import { setReduceMotion } from "../../src/client/ui/motion";
import { firstHitFraction } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import { nearestSource, type PropState } from "../../src/shared/disguise";
import { goOn, join, newRoom, T0 } from "../engine/helpers";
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
    // The cat's net stays for its hit, up to the results.
    expect(cat.id).toBe(a);
    expect(h.session["fpNet"]).not.toBeNull();
    goOn(e, at + 1000);
    h.deliver(e, "c1");
    expect(bits()).toBe(0);
  });
});

describe("the start of a round in a session", () => {
  it("turns a mouse as the map says for its start place in every round, wherever it looked before", () => {
    const e = newRoom();
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "Friend", 2);
    h = startSession();
    let now = T0;
    for (const round of [1, 2, 3]) {
      goOn(e, now);
      h.deliver(e, "c1");
      const me = e.player(a)!;
      const local = h.session["local"]!;
      const starts = me.role === "seeker" ? [FLAT.catSpawn] : FLAT.mouseSpawns;
      const mine = starts.find((s) => s.pos.join() === local.body.pos.join());
      expect(mine, `round ${round}`).toBeDefined();
      expect(local.yaw, `round ${round}`).toBe(mine!.yaw);
      expect(local.pitch, `round ${round}`).toBe(me.role === "seeker" ? 0.1 : 0.25);
      // To the end of the round, looking at the ceiling and away.
      local.pitch = -1;
      local.yaw = 1;
      e.advance((now += ROUND.hidingMs));
      e.advance((now = e.state.deadline!));
      expect(e.state.phase).toBe("results");
      h.deliver(e, "c1");
      now += 1000;
    }
  });
});

describe("a disguise in a session (spec hider-disguise)", () => {
  /** Me and a friend as mice, and a cat, in the hiding phase; `keys` is what I press next frame. */
  function threeOf(role: "hider" | "seeker") {
    const e = newRoom();
    const ids = [1, 2, 3].map((n) => join(e, `c${n}`, `P${n}`, n, T0, n === 1 ? { ticket: "ticket" } : {})!);
    const press = { mask: false, turn: 0, turnBy: 0 };
    e.message(e.state.hostId!, { t: "start" }, T0);
    const me = e.players.find((p) => (role === "seeker" ? p.role === "seeker" : p.role === "hider"))!;
    const friend = e.players.find((p) => p.role === "hider" && p !== me)!;
    h = startSession({ input: { read: () => ({ ...emptyInput(), ...press }), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } });
    void ids;
    // This client is `me`, who has been here since the lobby.
    h.receive({ t: "welcome", you: me.id, token: "x", now: T0, room: e.view(), states: [] } as never);
    h.deliver(e, me.conn!);
    h.frame();
    return { e, me, friend, press, at: () => T0 + 500 };
  }
  const meshes = (re: RegExp) => h!.scene.meshes.filter((m) => re.test(m.name) && m.isEnabled());
  const asked = () => h!.socket.sent.filter((m) => m.t === "mask");

  it("asks once, becomes the object the server says, and offers the way back", () => {
    const { e, me, press } = threeOf("hider");
    me.pos = [3.4, 0, 2.6];
    h!.receive({ t: "correct", pos: me.pos });
    press.mask = true;
    h!.frame();
    h!.frame();
    press.mask = false;
    expect(asked()).toEqual([{ t: "mask", on: true }]);
    // My position goes first: the server judges by it.
    const types = h!.socket.sent.map((m) => m.t);
    expect(types.lastIndexOf("move", types.indexOf("mask"))).toBeGreaterThan(-1);
    e.setMask(me, true, T0 + 500);
    h!.deliver(e, me.conn!);
    h!.frame();
    expect(meshes(/^disguise-tail/)).toHaveLength(1);
    expect(h!.cues).toContain("mask");
    expect(document.querySelector(".hud-prompt")!.textContent).toContain(t("hint.unmask").slice(2));
    expect(document.querySelector('.act[data-act="mask"]')!.getAttribute("data-state")).toBe("on");
  });

  it("I turn the object, not the camera; the angle stays, goes to the server, and its word counts", () => {
    const { e, me, press } = threeOf("hider");
    me.pos = [3.4, 0, 2.6];
    h!.receive({ t: "correct", pos: me.pos });
    Object.defineProperty(h!.scene.getEngine(), "getDeltaTime", { value: () => 16 });
    // Nothing turns before there is an object.
    press.turn = 1;
    h!.frame();
    e.setMask(me, true, T0 + 500);
    h!.deliver(e, me.conn!);
    press.turn = 0;
    h!.frame();
    const angle = () => h!.scene.getTransformNodeByName("disguise-turn")!.rotation.y;
    const yaw = h!.session["local"]!.yaw;
    expect(angle()).toBe(0);
    press.turn = 1;
    for (let i = 0; i < 20; i++) h!.frame();
    press.turn = 0;
    const held = angle();
    expect(held).toBeGreaterThan(0.2);
    press.turnBy = -DISGUISE.turnNotch;
    h!.frame();
    press.turnBy = 0;
    for (let i = 0; i < 40; i++) h!.frame();
    expect(angle()).toBeCloseTo(held - DISGUISE.turnNotch, 2);
    expect(h!.session["local"]!.yaw).toBe(yaw);
    h!.session["forceUpload"] = true;
    h!.frame();
    const move = h!.socket.sent.filter((m) => m.t === "move").at(-1) as { turn?: number };
    expect(move.turn).toBeCloseTo(angle(), 2);
    h!.receive({ t: "correct", pos: me.pos, turn: 0.1 });
    h!.frame();
    expect(angle()).toBeCloseTo(0.1, 6);
  });

  it("asks for nothing that cannot work, and says why", () => {
    const { me, press } = threeOf("hider");
    h!.receive({ t: "correct", pos: [5.5, 0, 5] });
    h!.receive({ t: "mask", mask: { charges: 0, nextAt: T0 + 60_000, prop: null, since: 0 } });
    me.pos = [3.4, 0, 2.6];
    h!.receive({ t: "correct", pos: me.pos });
    press.mask = true;
    h!.frame();
    expect(asked()).toEqual([]);
    expect(document.querySelector(".hud-prompt")!.textContent).toBe(t("hint.noCharge"));
  });

  it("says why it was refused", () => {
    const { e, me } = threeOf("hider");
    me.charges = 0;
    me.pos = [3.4, 0, 2.6];
    e.setMask(me, true, T0 + 500);
    h!.deliver(e, me.conn!);
    h!.frame();
    expect(document.querySelector(".hud-prompt")!.textContent).toBe(t("hint.noCharge"));
  });

  it("shows a friend's name and outline to a mouse, and only the object to the cat", () => {
    for (const role of ["hider", "seeker"] as const) {
      const { e, me, friend } = threeOf(role);
      e.advance(T0 + ROUND.hidingMs);
      friend.pos = [3.4, 0, 2.6];
      e.setMask(friend, true, T0 + ROUND.hidingMs);
      me.pos = [3.4, 0, 4];
      h!.deliver(e, me.conn!);
      h!.receive({ t: "correct", pos: me.pos, yaw: Math.PI });
      const now = T0 + ROUND.hidingMs;
      for (let i = 0; i < 3; i++) h!.receive({ t: "snap", now: now + i * 100, states: e.statesFor(me) } as never);
      // First seen as an object: no puff, full size at once.
      h!.frame();
      expect(meshes(/^disguise-tail/), role).toHaveLength(1);
      expect(meshes(/^fx-/), role).toHaveLength(0);
      const body = h!.scene.meshes.find((m) => m.name.startsWith(`p-${friend.id}`) && m.getTotalVertices() > 0)!;
      if (role === "seeker") expect(body.isEnabled()).toBe(false);
      else {
        expect(body.isEnabled()).toBe(true);
        expect(body.visibility).toBeLessThan(0.3);
      }
      const labels = [...document.querySelectorAll<HTMLElement>(".name-label")].filter((l) => !l.hidden).map((l) => l.textContent);
      if (role === "seeker") expect(labels).toEqual([]);
      h!.dispose();
      h = null;
    }
  });

  it("solo: I stand at my place with my charge from the first frame", () => {
    const e = newRoom({ role: "mouse", bots: 1, difficulty: "easy" });
    h = startSession();
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    h.deliver(e, "c1");
    h.frame();
    expect(h.socket.sent.some((m) => m.t === "move")).toBe(true);
    expect(document.querySelector(".hud-prompt")).not.toBeNull();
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
    // In the room's own order: the wallet, the round's room and start position go out before the welcome.
    expect(e.out.map((o) => ("msg" in o ? o.msg.t : "close"))).toEqual(["purse", "room", "correct", "mask", "welcome", "cage"]);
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
    // The guiding line stays for the rest of that round.
    h!.frame();
    expect(document.querySelector(".hud-phase")!.textContent).toBe(t("hud.first.hide"));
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
    const two = start();
    const other = two.e.players.find((p) => p.id !== two.me)!;
    h!.receive({ t: "catch", ids: [two.me, other.id], by: "b1", left: 1, pos: [1, 0, 1] });
    expect(document.querySelector(".catch-title")!.textContent).toMatch(/^You and \S.* are in the net$/);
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
      h = startSession({ input: { read: () => ({ ...input }), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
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

describe("the swing of another cat (spec seeker-tagging)", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "Date"], now: T0 }));
  afterEach(() => void vi.useRealTimers());

  // Frames every 16 ms, and every 50 ms with the first one 10 ms after the message.
  for (const [frame, first] of [[16, 16], [50, 10]] as const)
    it(`is seen and heard on the first frame after its message, ${frame} ms a frame, also when its catch ends the round`, () => {
      const e = newRoom();
      const ids = [1, 2].map((n) => join(e, `c${n}`, `P${n}`, n, T0, n === 1 ? { ticket: "ticket" } : {})!);
      e.message(ids[0]!, { t: "start" }, T0);
      const seeking = T0 + ROUND.hidingMs;
      e.advance(seeking);
      const mouse = e.hidersInPlay()[0]!;
      const cat = e.seeker()!;
      mouse.pos = [7, 0, 7.2];
      cat.pos = [7, 0, 8];
      e.out = [];
      vi.setSystemTime(seeking);
      h = startSession();
      h.receive({ t: "welcome", you: mouse.id, token: "t", now: seeking, room: e.view(), states: e.statesFor(mouse) });
      h.receive({ t: "correct", pos: mouse.pos, yaw: 0 });
      for (let i = 1; i <= 10; i++) {
        vi.advanceTimersByTime(50);
        if (i % 2) h.receive({ t: "snap", now: Date.now(), states: e.statesFor(mouse) });
        h.frame();
      }
      const swing = vi.spyOn(h.session["remotes"].get(cat.id)!.avatar, "swing");
      const heard = () => h!.cues.filter((c) => c === "swing").length;
      const at = Date.now();
      e.startSwing(cat, Math.PI, at);
      h.deliver(e, mouse.conn!);
      expect([swing.mock.calls, heard()]).toEqual([[], 0]);
      vi.advanceTimersByTime(first);
      h.frame();
      expect([swing.mock.calls, heard()]).toEqual([[[first]], 1]);
      for (let t = first + frame; t < NET.windUpMs; t += frame) {
        vi.advanceTimersByTime(frame);
        h.frame();
      }
      vi.setSystemTime(at + NET.windUpMs);
      e.advance(at + NET.windUpMs);
      expect(e.state.phase).toBe("results");
      h.deliver(e, mouse.conn!);
      h.frame();
      // Once, and the cat stays in the picture with it.
      expect([swing.mock.calls.length, heard(), h.session["remotes"].has(cat.id)]).toEqual([1, 1, true]);
    });
});

describe("the own catch", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "Date"], now: T0 }));
  afterEach(() => {
    vi.useRealTimers();
    setReduceMotion("system");
  });

  /** A round with `mice` human mice in which the first one is about to be caught; the client has drawn a second of it. */
  const chase = (mice: number, prop: PropState | null = null, unmaskAt = -1, afterEach: (() => void) | null = null) => {
    const e = newRoom();
    const ids = Array.from({ length: mice + 1 }, (_, i) => join(e, `c${i + 1}`, `P${i}`, i + 1, T0, i ? {} : { ticket: "ticket" })!);
    e.message(ids[0]!, { t: "start" }, T0);
    const seeking = T0 + ROUND.hidingMs;
    e.advance(seeking);
    const mouse = e.hidersInPlay()[0]!;
    const cat = e.seeker()!;
    e.hidersInPlay().forEach((m, i) => (m.pos = i ? [1, 0, 1] : [7, 0, 7.2]));
    e.out = [];
    vi.setSystemTime(seeking);
    h = startSession();
    h.receive({ t: "welcome", you: mouse.id, token: "t", now: seeking, room: e.view(), states: e.statesFor(mouse) });
    h.receive({ t: "correct", pos: mouse.pos, yaw: 0 });
    if (prop) h.receive({ t: "mask", mask: { charges: 0, nextAt: null, prop, since: seeking } });
    for (let i = 0; i < 60; i++) {
      vi.advanceTimersByTime(16);
      cat.pos = [7, 0, 9 - i / 60];
      if (i % 6 === 0) h.receive({ t: "snap", now: Date.now(), states: e.statesFor(mouse) });
      if (i === unmaskAt) h.receive({ t: "mask", mask: { charges: 0, nextAt: null, prop: null, since: 0 } });
      h.frame();
    }
    const at = Date.now();
    mouse.wasCaged = true; // the second catch: a ghost, not a mouse in the cage
    e.startSwing(cat, Math.PI, at);
    e.advance(at + NET.windUpMs);
    expect(mouse.role === "ghost" || e.state.phase === "results").toBe(true);
    if (afterEach) {
      for (const o of e.out.splice(0)) {
        if (!("msg" in o) || (o.to !== "all" && !o.to.includes(mouse.conn!))) continue;
        h.receive(o.msg);
        h.frame();
        afterEach();
      }
    }
    h.deliver(e, mouse.conn!);
    return { e, mouse };
  };

  it("a connection that comes back during it keeps the picture of the light of the round", () => {
    const { e, mouse } = chase(2);
    expect(h!.session["moment"]).not.toBeNull();
    const { world } = h!.session["ctx"];
    const round = vi.spyOn(world.evening, "round");
    h!.receive({ t: "welcome", you: mouse.id, token: "t", now: Date.now(), room: { ...e.view(), light: "evening" }, states: e.statesFor(mouse) });
    expect(h!.session["moment"]).toBeNull();
    expect(round).toHaveBeenLastCalledWith(mapWithCage(world.map, true), "evening");
  });
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += 16) {
      vi.advanceTimersByTime(16);
      h!.frame();
    }
  };
  const localRole = () => h!.session["local"]?.role;
  const results = () => !h!.session["screen"].hidden;

  it("freezes, replays what was drawn, and is a ghost within 1.6 s", () => {
    const { e, mouse } = chase(2);
    expect(CATCH_MOMENT_MS).toBeLessThanOrEqual(1600);
    run(CATCH_MOMENT.freeze - 32);
    expect(h!.scene.animationsEnabled).toBe(false);
    expect(localRole()).toBe("mouse");
    run(400);
    expect(h!.scene.animationsEnabled).toBe(true);
    // Nothing to press meanwhile: no key hints, no mask.
    const hud = h!.session["hud"].el;
    expect(hud.hidden).toBe(false);
    expect(hud.querySelector(".act")).toBeNull();
    expect(hud.textContent).not.toContain("WASD");
    // The mouse stands where it was drawn, the camera looks at it from beside.
    const me = h!.scene.getTransformNodeByName("me")!;
    expect([me.position.x, me.position.z]).toEqual([mouse.pos[0], mouse.pos[2]]);
    expect(localRole()).toBe("mouse");
    run(CATCH_MOMENT_MS - 600);
    expect(localRole()).toBe("ghost");
    expect(h!.scene.getTransformNodeByName("me")).toBeNull();
    // It starts beside the scene, not in it, and the server lets it.
    const at = h!.session["local"]!.body.pos;
    expect(Math.hypot(at[0] - mouse.pos[0], at[2] - mouse.pos[2])).toBeGreaterThan(1);
    run(200);
    const move = h!.socket.sent.filter((m) => m.t === "move").at(-1)!;
    e.out = [];
    e.message(mouse.id, move, Date.now());
    expect(e.out.some((o) => "msg" in o && o.msg.t === "correct")).toBe(false);
  });

  it("shows a mouse that was an object as that object", () => {
    const slot = nearestSource(FLAT, FLAT.hidingSpots[0]!.pos)!.placement.slot;
    chase(2, { slot, seed: 5, tail: 0, turn: 0 });
    // The server takes the disguise off with the catch.
    h!.receive({ t: "mask", mask: { charges: 0, nextAt: null, prop: null, since: 0 } });
    for (const ms of [CATCH_MOMENT.freeze + 48, 700]) {
      run(ms);
      expect(h!.scene.getTransformNodeByName("disguise")!.isEnabled()).toBe(true);
      expect(h!.session["myDisguise"]!.look).toMatchObject({ prop: { slot }, on: true, k: 1 });
    }
    run(CATCH_MOMENT_MS);
    expect(h!.scene.getTransformNodeByName("disguise")).toBeNull();
  });

  it("a mouse that let go of its disguise in that second is drawn as it was, both ways of it", () => {
    const slot = nearestSource(FLAT, FLAT.hidingSpots[0]!.pos)!.placement.slot;
    chase(2, { slot, seed: 5, tail: 0, turn: 0 }, 28);
    const cues = h!.cues.length;
    const meshOf = () => h!.scene.meshes.find((m) => m.name.startsWith("me") && m.getTotalVertices() > 0)!;
    const thing = () => h!.scene.getTransformNodeByName("disguise");
    run(CATCH_MOMENT.freeze + 32);
    // The first replayed frame: at rest as the object, no mouse, no new puff or sound.
    expect(thing()!.scaling.x).toBe(1);
    expect(meshOf().isEnabled()).toBe(false);
    expect(bits()).toBe(0);
    run(700);
    expect(thing()).toBeNull();
    expect(meshOf().isEnabled()).toBe(true);
    expect(h!.cues.slice(cues)).not.toContain("mask");
  });

  it("the host goes to the lobby during the last replay: nothing of the round stays", () => {
    const { e } = chase(1);
    run(700);
    e.message(e.state.hostId!, { t: "toLobby" }, Date.now());
    h!.receive({ t: "room", now: Date.now(), room: e.view() });
    expect(e.state.phase).toBe("lobby");
    run(3000);
    expect(h!.session["moment"]).toBeNull();
    expect(h!.scene.getTransformNodeByName("me")).toBeNull();
    expect(document.querySelector('[data-moment="round-end"]')).toBeNull();
    expect(results()).toBe(true);
    expect(h!.scene.animationsEnabled).toBe(true);
  });

  it("a seat that comes back during the replay is a ghost where the server has it", () => {
    const { e, mouse } = chase(2);
    run(550);
    h!.socket.sent.length = 0;
    h!.receive({ t: "welcome", you: mouse.id, token: "t", now: Date.now(), room: e.view(), states: e.statesFor(mouse) });
    h!.receive({ t: "correct", pos: mouse.pos });
    h!.receive({ t: "resync" } as never);
    run(16);
    expect(localRole()).toBe("ghost");
    expect(h!.scene.getTransformNodeByName("me")).toBeNull();
    expect(h!.socket.sent.filter((m) => m.t === "move")[0]).toMatchObject({ pos: mouse.pos });
    run(CATCH_MOMENT_MS);
    expect(h!.session["local"]!.body.pos).toEqual(mouse.pos);
  });

  it("with reduced motion the last catch shows no ghost view before the results", () => {
    setReduceMotion("on");
    const roles: unknown[] = [];
    const huds: boolean[] = [];
    chase(1, null, -1, () => (roles.push(localRole()), huds.push(!!h!.session["hud"].el.hidden)));
    // A frame after each message of the server: the catch, the caught mouse's new role, the results.
    expect(roles.length).toBeGreaterThan(2);
    expect(huds.at(-1)).toBe(true);
    expect(roles).toContain("mouse");
    expect(roles).not.toContain("ghost");
    expect(h!.socket.sent.filter((m) => m.t === "move" && m.air)).toEqual([]);
  });

  it("after the last catch the timer and the counter are gone at once", () => {
    const huds: boolean[] = [];
    let caught = false;
    chase(1, null, -1, () => {
      caught ||= !!h!.session["moment"];
      if (caught) huds.push(!!h!.session["hud"].el.hidden);
    });
    expect(huds.length).toBeGreaterThan(1);
    expect(huds).not.toContain(false);
  });

  it("leaving during the last freeze leaves no line behind", () => {
    chase(1);
    run(100);
    const el = h!.session["moments"].el;
    h!.session.dispose();
    vi.advanceTimersByTime(400);
    expect(el.childElementCount).toBe(0);
  });

  it("a tap goes to the ghost view, not during the freeze", () => {
    chase(2);
    run(100);
    window.dispatchEvent(new Event("pointerdown"));
    expect(localRole()).toBe("mouse");
    run(200);
    window.dispatchEvent(new Event("pointerdown"));
    expect(localRole()).toBe("ghost");
  });

  it("with reduced motion the ghost view comes at once", () => {
    setReduceMotion("on");
    chase(2);
    h!.frame();
    expect(localRole()).toBe("ghost");
  });

  it("the last catch replays under the round-end line and never opens the ghost view", () => {
    const { e, mouse } = chase(1);
    expect(e.state.phase).toBe("results");
    let ghost = false;
    for (let t = 0; t < CATCH_MOMENT_MS - 64; t += 16) {
      run(16);
      ghost ||= localRole() === "ghost";
      // Somebody joins meanwhile: the results do not jump in.
      if (t === 800) h!.receive({ t: "room", now: Date.now(), room: e.view() });
      expect(results(), `${t} ms`).toBe(false);
    }
    expect(ghost).toBe(false);
    // The round is over: no counter of it stays.
    expect(h!.session["hud"].el.hidden).toBe(true);
    expect(document.querySelector('[data-moment="round-end"]')).not.toBeNull();
    run(160);
    expect(results()).toBe(true);
    expect(localRole()).toBeUndefined();
    expect(mouse.id).toBeTruthy();
  });

  it("a tap opens the results", () => {
    chase(1);
    run(200);
    window.dispatchEvent(new Event("pointerdown"));
    expect(results()).toBe(false);
    run(300);
    window.dispatchEvent(new Event("pointerdown"));
    expect(results()).toBe(true);
  });

  it("shows frames as they were drawn, of the last second only", () => {
    const r = new ShotRecorder();
    const pose = (x: number) => ({ pos: [x, 0, 0] as [number, number, number], yaw: 0, speed: 0, air: false, look: null });
    for (let t = 0; t <= 5000; t += 50) if (t < 4300 || t > 4700) r.add({ t, now: t, me: pose(t), others: [], cheese: [] });
    const shots = r.take();
    expect(shots[0]!.t).toBeGreaterThan(3500);
    expect(shotAt(shots, CATCH_MOMENT.replay).t).toBe(5000);
    // In the gap the last frame before it holds.
    expect(shotAt(shots, 500).t).toBe(4250);
    expect(r.take()).toEqual([]);
  });

  it("the replay sees the mouse at every hiding spot", () => {
    for (const s of FLAT.hidingSpots) {
      const v = replayView(s.pos, null, FLAT.boxes);
      expect(firstHitFraction(v.eye, [s.pos[0], s.pos[1] + 0.2, s.pos[2]], FLAT.boxes), s.id).toBe(1);
      expect(Math.hypot(v.eye[0] - s.pos[0], v.eye[2] - s.pos[2]), s.id).toBeGreaterThan(0.6);
    }
  });
});

describe("coming back into another round", () => {
  it("starts it afresh: pause closed, old players gone", () => {
    const e = newRoom();
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "Friend", 2);
    e.message(a, { t: "start" }, T0);
    e.advance(T0 + ROUND.hidingMs);
    e.out = [];
    h = startSession();
    const welcome = () => h!.receive({ t: "welcome", you: a, token: "t", now: T0, room: e.view(), states: e.statesFor(e.player(a)!) });
    welcome();
    h.session["togglePause"]();
    expect(h.session["pauseRoot"].hidden).toBe(false);
    e.advance(T0 + ROUND.hidingMs + e.state.seekingMs);
    goOn(e, T0 + 200_000);
    welcome();
    expect(h.session["pauseRoot"].hidden).toBe(true);
    expect(sessionStorage.getItem("nooks:revealed")).toBe("ABCD:2");
  });
});

describe("seeking starts", () => {
  /** This client with the real keyboard and mouse in the hiding phase, as `role`; `go` starts seeking. */
  const hiding = (role: "hider" | "seeker") => {
    const e = newRoom();
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    join(e, "c2", "Friend", 2);
    e.message(a, { t: "start" }, T0);
    const me = e.players.find((p) => p.role === role)!;
    const canvas = document.createElement("canvas");
    h = startSession({ input: new DesktopInput(canvas) });
    h.receive({ t: "welcome", you: me.id, token: "t", now: T0, room: e.view(), states: [] });
    h.receive({ t: "correct", pos: me.pos, yaw: 0 });
    const frame = (ms = 1000 / 60) => {
      h!.scene.getEngine().getDeltaTime = () => ms;
      h!.frame();
    };
    const go = () => {
      e.advance(T0 + ROUND.hidingMs);
      h!.receive({ t: "room", now: T0 + ROUND.hidingMs, room: e.view() });
    };
    return { canvas, frame, go };
  };
  const key = (code: string) => window.dispatchEvent(new KeyboardEvent("keydown", { code }));

  it("a jump that waits for the next step is dropped", () => {
    const { frame, go } = hiding("hider");
    frame();
    key("Space");
    // On a fast screen a frame may come without a step of the movement.
    frame(1000 / 240);
    go();
    for (let i = 0; i < 8; i++) frame(1000 / 120);
    expect(h!.session["local"]!.body.onGround).toBe(true);
  });

  it("a click begun before Go does not swing when the button comes up", () => {
    const { canvas, frame, go } = hiding("seeker");
    document.dispatchEvent(new Event("pointerlockerror"));
    frame();
    key("KeyW");
    canvas.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, button: 0, pointerType: "mouse", bubbles: true, cancelable: true }));
    frame();
    go();
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, button: 0, pointerType: "mouse" }));
    for (let i = 0; i < 4; i++) frame();
    expect(h!.socket.sent.filter((m) => m.t === "swing")).toEqual([]);
    expect(h!.session["local"]!.speed).toBeGreaterThan(1);
    // The next click swings.
    canvas.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, button: 0, pointerType: "mouse", bubbles: true, cancelable: true }));
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, button: 0, pointerType: "mouse" }));
    frame();
    expect(h!.socket.sent.filter((m) => m.t === "swing")).toHaveLength(1);
  });

  it("a mouse on the run runs on, and a jump pressed before is dropped", () => {
    const { frame, go } = hiding("hider");
    key("KeyW");
    for (let i = 0; i < 20; i++) frame();
    const local = h!.session["local"]!;
    expect(local.speed).toBeGreaterThan(2.9);
    key("Space");
    go();
    for (let i = 0; i < 4; i++) frame();
    expect(local.speed).toBeGreaterThan(2.9);
    expect(local.body.onGround).toBe(true);
  });
});

describe("the map of the next round", () => {
  it("is loaded as soon as it is named, and the server hears when it is here, again after a reconnect", async () => {
    const e = newRoom();
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    let done = () => {};
    const loadMap = vi.fn(() => new Promise<boolean>((r) => (done = () => r(true))));
    h = startSession({ loadMap });
    const ready = () => h!.socket.sent.filter((m) => m.t === "ready");
    h.deliver(e, "c1");
    expect(loadMap.mock.calls).toEqual([["flat", "day"]]);
    expect(ready()).toEqual([]);
    done();
    await Promise.resolve();
    expect(ready()).toEqual([{ t: "ready", map: "flat" }]);
    // The connection drops and comes back.
    join(e, "c1", "Me", 1, T0 + 10, { token: e.state.players[0]!.token });
    h.deliver(e, "c1");
    expect(loadMap).toHaveBeenCalledTimes(1);
    expect(ready()).toHaveLength(2);
  });
});

describe("a map this page does not have", () => {
  it("asks for a reload and plays nothing", () => {
    const e = newRoom();
    join(e, "c1", "Me", 1, T0, { ticket: "ticket" });
    join(e, "c2", "Friend", 2);
    h = startSession({ showMap: () => false });
    e.message(e.state.hostId!, { t: "start" }, T0);
    h.deliver(e, "c1");
    h.frame();
    expect(h.session.socket.state).not.toBe("reconnecting");
    expect(h.socket.readyState).toBe(3);
    expect(h.session.room).toBeNull();
    expect(document.querySelector<HTMLElement>(".conn")!.hidden).toBe(false);
    expect(h.socket.sent.some((m) => m.t === "move")).toBe(false);
  });
});

describe("the shop in a session (spec room-economy)", () => {
  it("the cat buys while the mice hide, the shop goes at Go, and the tab tells the server that it is open", () => {
    const shop = () => document.querySelector<HTMLElement>(".hiding-shop")!;
    const press = (focus: string) => document.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`)!.click();
    const heard = (kind: string) => h!.socket.sent.filter((m) => m.t === kind);
    const e = newRoom({ role: "seeker", bots: 1, difficulty: "easy" }, true);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    e.player(me)!.wallet = 9;
    const lockMouse = vi.fn();
    h = startSession({ lockMouse });
    h.session["lockedAt"] = 0;
    e["sendRoom"](T0);
    h.deliver(e, "c1");
    expect([e.state.phase, e.player(me)!.role, shop().hidden]).toEqual(["hiding", "seeker", false]);

    press("buy-mousetrap");
    expect(heard("buy")).toEqual([{ t: "buy", item: "mousetrap" }]);
    e.message(me, { t: "buy", item: "mousetrap" }, T0 + 100);
    h.deliver(e, "c1");
    expect(shop().querySelector(".wallet")!.textContent).toBe("5");

    // Out of the pause the pointer stays with the shop; at Go it goes back to the game.
    h.session["resume"]();
    expect(lockMouse).not.toHaveBeenCalled();
    e.advance(T0 + ROUND.hidingMs);
    h.deliver(e, "c1");
    expect([e.state.phase, shop().hidden]).toEqual(["seeking", true]);
    expect(lockMouse).toHaveBeenCalledTimes(1);

    e.advance(T0 + ROUND.hidingMs + e.state.seekingMs);
    h.deliver(e, "c1");
    expect(e.state.phase).toBe("results");
    press("tab-shop");
    press("tab-shop");
    press("tab-board");
    expect(heard("shop")).toEqual([{ t: "shop", open: true }, { t: "shop", open: false }]);
    // After a short drop the page says again what is open.
    press("tab-shop");
    join(e, "c1", "Me", 1, T0 + ROUND.hidingMs + e.state.seekingMs + 100, { token: e.player(me)!.token });
    h.deliver(e, "c1");
    expect(heard("shop").slice(2)).toEqual([{ t: "shop", open: true }, { t: "shop", open: true }]);
    // The hiding places keep the round waiting as well: on the way there from the shop it is not let go.
    h.receive({ t: "hiding", story: { round: e.state.round, mice: [{ id: "b1", places: [{ pos: [2, 0, 4], ms: 9000 }] }] } });
    press("tab-hiding");
    expect(document.querySelector<HTMLElement>(".results-screen")!.dataset.tab).toBe("hiding");
    expect(heard("shop")).toHaveLength(4);
  });
});
