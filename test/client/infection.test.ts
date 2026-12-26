// @vitest-environment happy-dom
// The mode Infection on the page (OpenSpec infection-mode): choosing it, turning into a cat in the middle of a round, several
// cats on screen, the hunt for the last mouse and what the results tell.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOTS, ECHO, INFECTION, LIGHTS, NET, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { turnedUntil } from "../../src/shared/infection";
import { FLAT } from "../../src/shared/maps/flat";
import type { ClientMsg, PlayerView, ResultLine, Results, RoomView } from "../../src/shared/protocol";
import { DEFAULT_RULES } from "../../src/shared/room-rules";
import { endCue } from "../../src/client/game/session";
import { emptyInput } from "../../src/client/input/input";
import { createEveningView } from "../../src/client/scene/evening";
import { FADE_S, type Darkness } from "../../src/client/scene/room-lamps";
import { Moments, MOMENT_MS } from "../../src/client/ui/hud/moments";
import { hudView } from "../../src/client/ui/hud/view";
import { setLang } from "../../src/client/ui/i18n";
import { modeControl } from "../../src/client/ui/panels";
import { outcomeText, statusText } from "../../src/client/ui/screens/results";
import { hidingPanel } from "../../src/client/ui/screens/hiding";
import { loadSoloSettings, soloPanel } from "../../src/client/ui/solo";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { goOn, join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const START = T0 + ROUND.hidingMs;
let h: Harness | null = null;

beforeEach(() => {
  vi.stubGlobal("__DEV_INFECTION__", "on");
  setLang("en");
  localStorage.clear();
});
afterEach(() => {
  h?.dispose();
  h = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** A round of Infection with me as P`mine`; P0 is the first cat. */
function round(mine: number, people = 6) {
  let n = 0;
  const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, null).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", infection: true, cage: true });
  const all = Array.from({ length: people }, (_, i) => e.player(join(e, `c${i}`, `P${i}`, i, T0, i ? {} : { ticket: "ticket" })!)!);
  e.message(all[0]!.id, { t: "settings", seekerMode: "host", mode: "infection" }, T0);
  let input = emptyInput();
  h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
  const conn = `c${mine}`;
  e.start(T0);
  e.advance(START);
  h.deliver(e, conn);
  const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], air: false });
  all.forEach((p, i) => put(p, [i * 5, 20, 0]));
  const caught = (by: Player, mouse: Player, at: number) => {
    put(by, [mouse.pos[0] - 0.6, mouse.pos[1], mouse.pos[2]]);
    by.nextSwingAt = 0;
    e.message(by.id, { t: "swing", yaw: Math.PI / 2 }, at);
    e.advance(at + NET.windUpMs);
    put(by, [0, 30, 0]);
    if (mouse.role === "seeker") put(mouse, [mouse.pos[0], 40, 0]);
  };
  const sync = () => {
    h!.deliver(e, conn);
    h!.frame();
  };
  return { e, all, me: all[mine]!, conn, put, caught, sync, s: h.session, press: (over: Partial<ReturnType<typeof emptyInput>>) => void (input = { ...emptyInput(), ...over }) };
}

const player = (id: string, role: PlayerView["role"], over: Partial<PlayerView> = {}): PlayerView => ({ id, name: id, color: 0, host: false, bot: false, connected: true, role, score: 0, ...over }) as PlayerView;
const view = (players: PlayerView[], over: Partial<RoomView> = {}): RoomView => ({ code: "ABCD", phase: "seeking", round: 1, deadline: 0, seekingMs: 120_000, mode: "infection", players, settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false, mode: "infection" }, results: null, map: "", nextMap: "", light: "day", nextLight: "day", starting: false, ...over });
const hud = (room: RoomView, role: PlayerView["role"], over = {}) => hudView({ room, role, secondsLeft: 60, now: 0, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "locked", ...over });

describe("turning into a cat", () => {
  it("caught, I stand still as a cat for three seconds, then run and catch", () => {
    const { e, all, me, caught, sync, s, press } = round(1);
    sync();
    expect(s["local"]!.role).toBe("mouse");
    caught(all[0]!, me, START + 1000);
    sync();
    expect(s["local"]!.role).toBe("cat");
    expect(s["fpNet"]).not.toBeNull();
    expect(document.querySelector('[data-moment="reveal"]')!.textContent).toContain("Now you’re a cat");
    press({ moveZ: 1, action: true });
    h!.socket.sent.length = 0;
    const from = [...s["local"]!.body.pos];
    for (let i = 0; i < 5; i++) h!.frame();
    expect(s["local"]!.frozen).toBe(true);
    expect(s["local"]!.body.pos).toEqual(from);
    expect(h!.socket.sent.some((m) => m.t === "swing")).toBe(false);
    expect(document.querySelector(".hud-prompt")!.textContent).toMatch(/^Your hunt starts in [23] s$/);
    // The server's clock goes on.
    e.advance(turnedUntil(me.turnedAt!) + 50);
    h!.receive({ t: "room", room: e.view(false), now: turnedUntil(me.turnedAt!) + 50 } as never);
    h!.frame();
    expect(s["local"]!.frozen).toBe(false);
    expect(h!.socket.sent.some((m) => m.t === "swing")).toBe(true);
  });

  it("only the first cat has the echo, and there is no cage in the house", () => {
    const a = round(0);
    a.sync();
    a.press({ echo: true });
    h!.socket.sent.length = 0;
    h!.frame();
    expect(h!.socket.sent.some((m) => m.t === "echo")).toBe(true);
    expect(a.s["arena"].cage).toBeUndefined();
    expect(document.querySelector('[data-act="echo"]')).not.toBeNull();
    h!.dispose();
    const b = round(1);
    b.caught(b.all[0]!, b.me, START + 1000);
    b.sync();
    b.press({ echo: true });
    h!.socket.sent.length = 0;
    h!.frame();
    expect(h!.socket.sent.some((m) => m.t === "echo")).toBe(false);
    expect(document.querySelector('[data-act="echo"]')).toBeNull();
    expect(ECHO.radius).toBeGreaterThan(0);
  });

  it("another mouse that turns is a cat on my screen, and its name is over it while it stands still", () => {
    const { e, all, me, caught, sync, s } = round(1);
    const snap = (now: number) => h!.receive({ t: "snap", now, states: e.statesFor(me) } as never);
    snap(START + 100);
    sync();
    const other = all[2]!;
    expect(s["remotes"].get(other.id)!.kind).toBe("mouse");
    caught(all[0]!, other, START + 1000);
    sync();
    expect(s["remotes"].has(other.id)).toBe(false);
    snap(START + 1000 + NET.windUpMs + 100);
    h!.frame();
    expect(s["remotes"].get(other.id)!.kind).toBe("cat");
    expect(s["namesCat"](other.id, other.turnedAt! + 1000)).toBe(true);
    expect(s["namesCat"](other.id, other.turnedAt! + INFECTION.turnMs)).toBe(false);
    expect(s["namesCat"](all[0]!.id, other.turnedAt! + 1000)).toBe(false);
    expect(document.querySelector('[data-moment="catch"]')!.textContent).toBe("P2 is in the netNow a cat · 4 mice left");
  });

  it("says once who the last mouse is", () => {
    const { all, me, caught, sync } = round(1);
    sync();
    all.slice(2).forEach((p, i) => caught(all[0]!, p, START + 1000 * (i + 1)));
    sync();
    h!.frame();
    expect(me.role).toBe("hider");
    expect(document.querySelectorAll('[data-moment="finale"]')).toHaveLength(1);
    expect(document.querySelector('[data-moment="finale"]')!.textContent).toBe("You’re the last mouse. You win");
    expect(document.querySelector(".hud-phase")!.textContent).toBe("You’re the last mouse. Stay out of the net");
    expect(h!.cues.filter((c) => c === "finale")).toHaveLength(1);
  });
});

describe("lines beside the card", () => {
  it("what happens while the card says that I am a cat is told after it", () => {
    vi.useFakeTimers();
    try {
      const m = new Moments();
      m.turned(false);
      vi.advanceTimersByTime(300);
      m.caught(["P2"], 1, false, null, false, null, true);
      m.lastMouse("P3");
      const shown = () => [...m.el.children].map((x) => `${(x as HTMLElement).dataset.moment}${x.classList.contains("below") ? " below" : ""}`);
      expect(shown()).toEqual(["reveal"]);
      vi.advanceTimersByTime(MOMENT_MS.turned - 300);
      expect(shown()).toEqual(["catch", "finale below"]);
      m.turned(false);
      m.lastMouse("P3");
      // The results put away what has not been shown yet.
      m.clear();
      vi.advanceTimersByTime(5000);
      expect(shown()).toEqual([]);
      m.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a new round during the replay of my catch", () => {
  it("begins for its cat too, in hide and seek as well", async () => {
    const { e, all, me, conn } = round(1, 2);
    expect(e.view(false).mode).toBeUndefined();
    const s = h!.session;
    // Enough of a way for a replay.
    for (let i = 0; i < 6; i++) {
      h!.frame();
      await new Promise((r) => setTimeout(r, 20));
    }
    e.message(all[0]!.id, { t: "settings", seekerMode: "turns" }, START + 100);
    Object.assign(all[0]!, { pos: [4.4, 20, 0] });
    e.message(all[0]!.id, { t: "swing", yaw: Math.PI / 2 }, START + 1000);
    e.advance(START + 1000 + NET.windUpMs);
    h!.deliver(e, conn);
    expect([s.room!.phase, !!s["moment"]]).toEqual(["results", true]);
    goOn(e, START + 3000);
    h!.deliver(e, conn);
    expect([s.room!.phase, me.role]).toEqual(["hiding", "seeker"]);
    expect([s["moment"], s["local"]!.role, s["poseKnown"]]).toEqual([null, "cat", true]);
  });
});

describe("the HUD", () => {
  const room = view([player("a", "seeker"), player("b", "seeker", { turned: 1 }), player("c", "hider"), player("d", "hider")], { finaleAt: -1 });
  it("counts mice and cats, and does not warn of the third piece", () => {
    const v = hud(room, "seeker", { cheese: 2 });
    expect(v.mice).toEqual({ left: 2, caged: 0, cats: 1, total: 3 });
    expect(v.cheeseWarn).toBe(false);
    expect(hud(room, "hider").phase).toContain("the cats run faster");
    expect(hud({ ...room, finaleAt: undefined }, "hider").phase).toBe("The cats are looking");
  });

  it("tells the last mouse and the cats", () => {
    expect(hud(room, "hider", { last: "me" }).phase).toBe("You’re the last mouse. Stay out of the net");
    expect(hud(room, "seeker", { last: "other" }).phase).toBe("One mouse is still free. Catch it");
    expect(hud(room, "seeker", { turningMs: 1200 }).prompt!.text).toBe("Your hunt starts in 2 s");
  });
});

describe("one lantern for several cats", () => {
  it("goes out before it shines from another cat", () => {
    let shown!: Darkness;
    const v = createEveningView((d) => void (shown = d), { preload: async () => {}, setMap() {}, pull() {}, setFuse() {}, look() {}, dispose() {} } as never);
    v.round(FLAT, "evening");
    const at = (id: string, x: number, serverNow: number) => v.frame({ serverNow, role: "hider", eye: [0, 1, 0], cat: { id, pos: [x, 0, 0], yaw: 0 } });
    at("a", 0, 1000);
    expect(shown.lantern!.reach).toBeGreaterThan(LIGHTS.lantern);
    at("b", 1, 1100);
    expect(shown.lantern).toBeNull();
    // Back before it is out: at once.
    at("a", 0, 1200);
    expect(shown.lantern).not.toBeNull();
    at("b", 1, 1300);
    at("b", 1, 1300 + FADE_S * 1000);
    expect(shown.lantern!.pos[0]).toBeCloseTo(1);
  });
});

describe("choosing the mode", () => {
  const settings = view([]).settings;
  const lobby = (n: number, mode?: "infection") => view(Array.from({ length: n }, (_, i) => player(`p${i}`, "none", { host: i === 0 })), { phase: "lobby", settings: { ...settings, mode } });
  const button = (el: HTMLElement | null, name: string) => [...el!.querySelectorAll("button")].find((b) => b.textContent === name)!;

  it("is offered to the host from five players on, with the reason before", () => {
    const sent: ClientMsg[] = [];
    const few = modeControl(lobby(4), "p0", (m) => sent.push(m));
    expect(button(few, "Infection").disabled).toBe(true);
    expect(few!.querySelector(".mode-note")!.textContent).toBe("Infection needs 5 players, bots count. Now: 4");
    const five = modeControl(lobby(5), "p0", (m) => sent.push(m));
    button(five, "Infection").click();
    expect(sent).toEqual([{ t: "settings", mode: "infection" }]);
    // Chosen before: it stays, and says what comes.
    const less = modeControl(lobby(4, "infection"), "p0", (m) => sent.push(m));
    expect(button(less, "Infection").getAttribute("aria-pressed")).toBe("true");
    expect(less!.querySelector(".mode-note")!.textContent).toBe("Fewer than 5 players: the next round is hide and seek");
  });

  it("chosen right after another change is asked for once more", () => {
    vi.useFakeTimers();
    try {
      h = startSession();
      h.receive({ t: "welcome", v: 0, you: "p0", token: "", now: T0, room: lobby(5), states: [] } as never);
      h.session["send"]({ t: "settings", mode: "infection" });
      h.socket.sent.length = 0;
      h.receive({ t: "error", code: "rate_limited" } as never);
      vi.advanceTimersByTime(BOTS.settingsIntervalMs);
      expect(h.socket.sent).toEqual([{ t: "settings", mode: "infection" }]);
      h.receive({ t: "error", code: "rate_limited" } as never);
      vi.advanceTimersByTime(5000);
      expect(h.socket.sent).toHaveLength(1);
      // Reset sends the rules with the mode, and both are asked for again.
      const reset: ClientMsg = { t: "settings", mode: "hide", rules: { ...DEFAULT_RULES } };
      h.session["send"](reset);
      h.receive({ t: "error", code: "rate_limited" } as never);
      vi.advanceTimersByTime(BOTS.settingsIntervalMs);
      expect(h.socket.sent.slice(1)).toEqual([reset, reset]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("while it waits to be asked for again, another choice counts instead, and Start comes after it", () => {
    vi.useFakeTimers();
    try {
      h = startSession();
      const { socket } = h;
      h.receive({ t: "welcome", v: 0, you: "p0", token: "", now: T0, room: lobby(5), states: [] } as never);
      const refused = () => {
        h!.session["send"]({ t: "settings", mode: "infection" });
        h!.receive({ t: "error", code: "rate_limited" } as never);
        socket.sent.length = 0;
      };
      refused();
      h.session["send"]({ t: "settings", mode: "hide" });
      vi.advanceTimersByTime(5000);
      expect(socket.sent).toEqual([{ t: "settings", mode: "hide" }]);
      refused();
      h.session["send"]({ t: "start" });
      expect(socket.sent).toEqual([]);
      vi.advanceTimersByTime(BOTS.settingsIntervalMs);
      expect(socket.sent).toEqual([{ t: "settings", mode: "infection" }, { t: "start", bots: 0 }]);
      h.session["send"]({ t: "start" });
      expect(socket.sent).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is told to the others, and not there while it is switched off", () => {
    const guest = modeControl(lobby(5, "infection"), "p1", () => undefined)!;
    expect(guest.querySelector("button")).toBeNull();
    expect(guest.textContent).toContain("Infection");
    vi.stubGlobal("__DEV_INFECTION__", "off");
    expect(modeControl(lobby(5), "p0", () => undefined)).toBeNull();
  });

  it("on the practice screen needs four bots, and is remembered", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const started: unknown[] = [];
    const stop = soloPanel(root, { start: async (s) => (started.push(s), null), back: () => undefined });
    const slider = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    const bots = (n: number) => {
      slider.value = String(n);
      slider.dispatchEvent(new Event("input"));
    };
    button(root, "Infection").click();
    bots(3);
    expect(button(root, "Infection").disabled).toBe(true);
    expect(button(root, "Hide and seek").getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".mode-note")!.textContent).toBe("Infection needs at least 4 bots");
    bots(4);
    expect(button(root, "Infection").getAttribute("aria-pressed")).toBe("true");
    button(root, "Start").click();
    await Promise.resolve();
    expect(started).toEqual([{ role: "mouse", bots: 4, difficulty: "normal", mode: "infection" }]);
    expect(loadSoloSettings().mode).toBe("infection");
    vi.stubGlobal("__DEV_INFECTION__", "off");
    expect(loadSoloSettings()).not.toHaveProperty("mode");
    stop();
  });
});

describe("the results", () => {
  const line = (id: string, over: Partial<ResultLine>): ResultLine => ({ id, name: id, color: 1, bot: false, role: "hider", round: 3, total: 3, caughtAt: null, forfeited: false, cheese: 0, catches: 0, ...over }) as ResultLine;
  const lines = [line("Cat", { role: "seeker", catches: 2 }), line("Ann", { caughtAt: 30_000, turned: { by: "Cat", n: 1 }, catches: 1 }), line("Ben", { caughtAt: 72_000, turned: { by: "Ann", n: 2 } }), line("Dot", { won: true, caughtAt: 80_000, turned: { by: "Cat", n: 3 } })];
  const r: Results = { round: 1, outcome: "last", mode: "infection", lines, autoNextAt: null };

  it("name the winner, who turned whom, and the catches", () => {
    expect(outcomeText(r)).toBe("Dot wins");
    expect(outcomeText({ ...r, lines: lines.map((l) => ({ ...l, won: undefined })) as ResultLine[] })).toBe("The last mouse left. No winner");
    expect(outcomeText({ ...r, lines: lines.map((l) => ({ ...l, won: true as const })) })).toBe("The last mice win");
    expect(lines.map((l) => statusText(l, r))).toEqual(["Cat · catches ×2", "#1, caught at 0:30 by Cat · catches ×1", "#2, caught at 1:12 by Ann", "last mouse · #3, caught at 1:20 by Cat"]);
  });

  it("sound like a victory for the winners alone", () => {
    const room = view([], { phase: "results", results: r });
    expect([endCue(room, "Dot"), endCue(room, "Cat"), endCue(room, "Ann"), endCue(room, "nobody")]).toEqual(["win", "lose", "lose", null]);
  });

  it("tell the chain in its order beside the hiding places", () => {
    const el = hidingPanel({ story: { round: 1, mice: [] } as never, map: FLAT }, [...lines].reverse(), "Ann");
    expect([...el.querySelectorAll(".chain li")].map((x) => x.textContent)).toEqual(["1CatAnn0:30", "2AnnBen1:12", "3CatDot1:20"]);
    // Not in hide and seek.
    expect(hidingPanel({ story: { round: 1, mice: [] } as never, map: FLAT }, lines.map(({ turned: _, ...l }) => l), "Ann").querySelector(".chain")).toBeNull();
  });
});
