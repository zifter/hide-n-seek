// @vitest-environment happy-dom
// The room settings and the Next button on the page (OpenSpec room-settings).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ROUND } from "../../src/shared/constants";
import type { ClientMsg, PlayerView, RoomSettings, RoomView } from "../../src/shared/protocol";
import { DEFAULT_RULES } from "../../src/shared/room-rules";
import { emptyInput } from "../../src/client/input/input";
import { createRoom } from "../../src/client/net/api";
import { setLang, t } from "../../src/client/ui/i18n";
import { renderLobby } from "../../src/client/ui/screens/lobby";
import { renderPause } from "../../src/client/ui/screens/pause";
import { renderResults, type ResultsHandlers } from "../../src/client/ui/screens/results";
import { lacks, loadRoomChoice, roomSettings, rulesSummary, saveRoomChoice } from "../../src/client/ui/room-settings";
import { loadSoloSettings, saveSoloSettings, soloOf, soloPanel } from "../../src/client/ui/solo";
import { goOn, join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

let h: Harness | null = null;
let stop = () => {};
beforeEach(() => {
  setLang("en");
  localStorage.clear();
});
afterEach(() => {
  stop();
  stop = () => {};
  h?.dispose();
  h = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const player = (id: string, over: Partial<PlayerView> = {}): PlayerView => ({ id, name: id.toUpperCase(), color: 0, bot: false, host: id === "a", connected: true, role: "none", score: 0, ...over });
const room = (over: Partial<RoomView> = {}, settings: Partial<RoomSettings> = {}): RoomView => ({
  code: "ABCD", phase: "lobby", round: 1, deadline: null, seekingMs: 1, players: [player("a"), player("b")],
  settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false, ...settings },
  results: null, map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false, ...over,
});
const five = [player("a"), player("b"), player("c"), player("d"), player("e")];
const find = (el: ParentNode, focus: string) => el.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`);
const rows = (el: ParentNode) => Object.fromEntries([...el.querySelectorAll(".setting")].map((r) => [r.firstChild!.textContent, r.querySelector("strong")?.textContent]));

describe("the settings of a room", () => {
  it("the host changes every rule with one press", () => {
    const sent: ClientMsg[] = [];
    const el = roomSettings(room({}, { rules: { echo: false } }), "a", true, (m) => void sent.push(m));
    expect(find(el, "seek-normal")!.getAttribute("aria-pressed")).toBe("true");
    expect(["echo", "cage", "shop"].map((r) => find(el, `rule-${r}`)!.getAttribute("aria-checked"))).toEqual(["false", "true", "true"]);
    for (const f of ["seek-long", "pause-15", "light-evening", "rule-echo", "rule-cage", "rule-shop", "rules-reset"]) find(el, f)!.click();
    expect(sent).toEqual([...[{ seek: "long" }, { pause: 15 }, { light: "evening" }, { echo: true }, { cage: false }, { shop: false }].map((rules) => ({ t: "settings", rules })), { t: "settings", mode: "hide", rules: DEFAULT_RULES }]);
    expect(find(roomSettings(room(), "a", true, () => undefined), "rules-reset")!.disabled).toBe(true);
  });

  it("everybody else reads all values, and presses nothing", () => {
    const el = roomSettings(room({ players: [...five, player("x", { bot: true })] }, { mode: "infection", difficulty: "hard", botsSeek: true, rules: { pause: 30, shop: false } }), "b", true, () => undefined);
    expect(el.querySelector("button, input")).toBeNull();
    expect(rows(el)).toEqual({ Mode: "Infection", "Bot level": "Hard", "Who seeks": "Take turns · bots too", "Seeking time": "Normal", "Pause after a round": "30 s", Light: "Usual", "The cat’s echo": "On", "Cage and rescue": "Off", "Shop and coins": "Off" });
    expect(el.textContent).toContain("The host chooses the settings");
  });

  it("says why the cage does nothing in Infection, but only if one will be played", () => {
    const cage = (n: number) => find(roomSettings(room({ players: five.slice(0, n) }, { mode: "infection" }), "a", true, () => undefined), "rule-cage")!;
    expect([cage(5).disabled, cage(5).parentElement!.textContent]).toEqual([true, "Cage and rescueInfection has no cage"]);
    expect([cage(4).disabled, cage(4).getAttribute("aria-checked")]).toEqual([false, "true"]);
  });

  it("in the lobby the rules are behind one line that names what is not as usual", () => {
    expect(rulesSummary(undefined)).toBe("as usual");
    expect(rulesSummary({ seek: "short", pause: 5, light: "day", echo: false, cage: false, shop: false })).toBe("short seeking · pause 5 s · always day · no echo · no cage · no shop");
    const root = document.createElement("div");
    let open = false;
    const draw = (rules = {}) => renderLobby(root, room({}, { rules }), "a", true, { start() {}, copyLink: async () => true, send() {}, fold: { get open() { return open; }, toggle: () => void (open = !open) } }, false);
    draw({ cage: false });
    expect([find(root, "rules")!.getAttribute("aria-expanded"), find(root, "rules")!.textContent, find(root, "seek-long")]).toEqual(["false", "Rules of the roundno cage", null]);
    // What the lobby tells of the game is so as well.
    expect(root.querySelector(".how")!.textContent).toContain("Caught mice keep playing as ghosts");
    find(root, "rules")!.click();
    draw();
    expect(find(root, "seek-long")).not.toBeNull();
    expect(root.querySelector(".how")!.textContent).toContain("until a friend opens it");
  });
});

describe("what is told without the shop", () => {
  it("cheese brings no coins in Infection, in the lobby and in the rules", () => {
    const text = (shop: boolean) => {
      const lobby = document.createElement("div");
      renderLobby(lobby, room({}, { mode: "infection", rules: { shop } }), "a", true, { start() {}, copyLink: async () => true, send() {}, fold: { open: false, toggle() {} } }, false);
      const rules = document.createElement("div");
      const pause = renderPause(rules, { resume() {}, settings() {}, leave() {}, secondsLeft: () => 9, role: () => "hider", infection: () => ({ first: false }), without: () => lacks({ ...DEFAULT_RULES, shop }, true), touch: false });
      [...rules.querySelectorAll("button")].find((b) => b.textContent === t("pause.rules"))!.click();
      const said = [lobby.querySelector(".how")!.textContent!, rules.textContent!];
      pause.close();
      return said;
    };
    for (const [lang, coins, points] of [["en", "coins", "points"], ["ru", "монеты", "очки"]] as const) {
      setLang(lang);
      expect(text(true).map((s) => s.includes(coins))).toEqual([true, true]);
      expect(text(false).map((s) => [s.includes(coins), s.includes(points)])).toEqual([[false, true], [false, true]]);
    }
  });
});

describe("Next on the results", () => {
  const show = (r: Partial<RoomView>, me = "a", more: Partial<ResultsHandlers> = {}) => {
    const root = document.createElement("div");
    stop();
    stop = renderResults(root, room({ phase: "results", results: { round: 1, outcome: "hiders", lines: [], autoNextAt: null }, ...r }), me, true, { next() {}, lobby() {}, send() {}, autoNextIn: () => 9, ...more });
    return root;
  };

  it("is there for everybody with the number of people who are ready", () => {
    const next = vi.fn();
    const players = [player("a", { next: true }), player("b"), player("c"), player("gone", { connected: false, next: true }), player("x", { bot: true })];
    const guest = show({ players }, "b", { next });
    expect(find(guest, "next")!.textContent).toBe("Next1/3");
    expect(find(guest, "next")!.getAttribute("aria-label")).toBe("Next. Ready: 1 of 3");
    find(guest, "next")!.click();
    expect(next).toHaveBeenCalledTimes(1);
    expect(guest.textContent).not.toContain("Back to lobby");
    const host = show({ players });
    expect([find(host, "next")!.disabled, find(host, "next")!.textContent]).toEqual([true, "Waiting for the others1/3"]);
    expect(host.querySelector(".auto-next")!.textContent).toBe("Next round in 9");
  });

  it("has no number for one person alone, and says when somebody is missing", () => {
    expect(find(show({ players: [player("a"), player("x", { bot: true })] }), "next")!.textContent).toBe("Next");
    const nobody = show({ players: [player("a")] });
    expect(find(nobody, "next")!.disabled).toBe(true);
    expect(nobody.querySelector(".auto-next")!.textContent).toBe("You need at least 2 players");
  });

  it("the settings are a tab of the results, alone with bots they are in the solo sheet", () => {
    expect((show({}, "b", { tab: "settings" }).querySelector(".results-screen") as HTMLElement).dataset.tab).toBe("settings");
    const solo = show({ players: [player("a"), player("x", { bot: true })], settings: { ...room().settings, solo: true } }, "a", { changeSettings() {} });
    expect([find(solo, "tab-settings"), solo.querySelector(".room-settings")]).toEqual([null, null]);
    expect(solo.textContent).toContain("Change settings");
    // A friend joins it: a room like any other from now on.
    const joined = show({ players: [player("a"), player("b"), player("x", { bot: true })], settings: { ...room().settings, solo: true } }, "a", { changeSettings() {} });
    expect([!!find(joined, "tab-settings"), joined.textContent!.includes("Change settings"), joined.textContent!.includes("To lobby")]).toEqual([true, false, true]);
  });
});

describe("what the device remembers", () => {
  it("of a room with friends the mode and the rules, and gives them to the next one", async () => {
    expect(loadRoomChoice()).toEqual({});
    saveRoomChoice({ mode: "infection", rules: { pause: 30, echo: true } });
    expect(loadRoomChoice()).toEqual({ mode: "infection", rules: { pause: 30 } });
    const fetched = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetched);
    await createRoom(undefined, loadRoomChoice());
    await createRoom();
    expect(fetched.mock.calls.map((c) => JSON.parse(c[1].body as string))).toEqual([{ mode: "infection", rules: { pause: 30 } }, {}]);
    localStorage.setItem("nooks:room", "{broken");
    expect(loadRoomChoice()).toEqual({});
  });

  it("only what I have chosen as the host", () => {
    const e = newRoom();
    const a = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const b = join(e, "c2", "Friend", 2)!;
    h = startSession();
    e.message(a, { t: "settings", rules: { cage: false } }, T0);
    h.deliver(e, "c2");
    expect(h.session["me"]).toBe(b);
    expect(loadRoomChoice()).toEqual({});
    h.dispose();
    h = startSession();
    e.player(a)!.conn = "c1";
    h.receive({ t: "welcome", you: a, token: "t", now: T0, room: e.view(), states: [] });
    expect(loadRoomChoice()).toEqual({});
    find(document, "rules")!.click();
    find(document, "rule-echo")!.click();
    expect(h.socket.sent.at(-1)).toEqual({ t: "settings", rules: { echo: false } });
    e.message(a, { t: "settings", rules: { echo: false } }, T0 + 5000);
    h.deliver(e, "c1");
    expect(loadRoomChoice()).toEqual({ rules: { cage: false, echo: false } });
  });
});

describe("the practice screen", () => {
  it("has the same rules, starts with them and remembers them", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const started: unknown[] = [];
    stop = soloPanel(root, { start: async (s) => (started.push(s), null), back: () => undefined });
    expect(find(root, "seek-long")).toBeNull();
    find(root, "rules")!.click();
    find(root, "seek-long")!.click();
    find(root, "rule-shop")!.click();
    expect(find(root, "rules")!.textContent).toBe("Rules of the roundlong seeking · no shop");
    // Infection has no cage here either.
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Infection")!.click();
    expect(find(root, "rule-cage")!.disabled).toBe(true);
    const start = () => [...root.querySelectorAll("button")].find((b) => b.textContent === "Start")!.click();
    start();
    await Promise.resolve();
    expect(started).toEqual([{ role: "mouse", bots: 5, difficulty: "normal", mode: "infection", rules: { seek: "long", shop: false } }]);
    expect(loadSoloSettings()).toEqual(started[0]);
    stop();
    stop = soloPanel(root, { start: async (s) => (started.push(s), null), back: () => undefined });
    find(root, "rules")!.click();
    find(root, "rules-reset")!.click();
    start();
    await Promise.resolve();
    expect(started[1]).toEqual({ role: "mouse", bots: 5, difficulty: "normal" });
  });
});

describe("Change settings in a practice room", () => {
  it("shows what the room has, not what the device remembers", async () => {
    saveSoloSettings({ role: "seeker", bots: 3, difficulty: "easy", rules: { echo: false } });
    // Changed with a friend, who has left since.
    const now = soloOf({ bots: 0, difficulty: "hard", botsSeek: true, seekerMode: "notHost", solo: true, mode: "infection", rules: { cage: false, pause: 30 } });
    expect(now).toEqual({ role: "mouse", bots: 1, difficulty: "hard", mode: "infection", rules: { cage: false, pause: 30 } });
    const root = document.createElement("div");
    const started: unknown[] = [];
    const settings = { ...now, bots: 5 };
    stop = soloPanel(root, { change: true, now: settings, start: async (s) => (started.push(s), null), back: () => undefined });
    expect(find(root, "rules")!.textContent).toBe("Rules of the roundpause 30 s · no cage");
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Next with these settings")!.click();
    await Promise.resolve();
    expect(started).toEqual([settings]);
  });
});

describe("the rules in a session", () => {
  function play(rules: Partial<typeof DEFAULT_RULES>) {
    const e = newRoom({ role: "seeker", bots: 2, difficulty: "easy", rules }, true);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    let input = emptyInput();
    h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    e["sendRoom"](T0);
    h.deliver(e, "c1");
    e.advance(T0 + ROUND.hidingMs);
    h.deliver(e, "c1");
    h.frame();
    const keys = (k: Partial<ReturnType<typeof emptyInput>>) => void (input = { ...emptyInput(), ...k });
    return { e, me, keys };
  }
  const heard = (kind: string) => h!.socket.sent.filter((m) => m.t === kind);

  it("without the echo its key does nothing and nothing tells of it", () => {
    const { keys } = play({ echo: false });
    keys({ echo: true });
    h!.frame();
    expect(heard("echo")).toEqual([]);
    expect(document.querySelector(".hud")!.textContent).not.toContain("echo");
    h!.dispose();
    const usual = play({});
    usual.keys({ echo: true });
    h!.frame();
    expect(heard("echo")).toHaveLength(1);
  });

  it("without the cage there is none in the house, and no rule tells of one", () => {
    play({ cage: false });
    expect(h!.session["arena"].cage).toBeUndefined();
    const root = document.createElement("div");
    const pause = renderPause(root, { resume() {}, settings() {}, leave() {}, secondsLeft: () => 9, role: () => "hider", without: () => h!.session["without"](), touch: false });
    [...root.querySelectorAll("button")].find((b) => b.textContent === "Rules")!.click();
    expect(root.textContent!.toLowerCase()).not.toContain("cage");
    pause.close();
  });

  it("without the shop there are no coins, also when it goes during the results; Next is sent once pressed", () => {
    const { e, me } = play({});
    e.advance(e.state.deadline!);
    h!.deliver(e, "c1");
    h!.session["openResults"]();
    expect(document.querySelector(".results-screen .wallet")).not.toBeNull();
    e.message(me, { t: "settings", rules: { shop: false } }, e.state.endedAt! + 100);
    h!.deliver(e, "c1");
    expect(document.querySelector(".results-screen .wallet, .shop")).toBeNull();
    find(document, "next")!.click();
    expect(heard("next")).toHaveLength(1);
    goOn(e, e.state.endedAt! + 200);
    h!.deliver(e, "c1");
    expect(h!.session.room!.phase).toBe("hiding");
  });

  it("the host of a practice room reads no longer when the settings go with the friend", () => {
    const { e } = play({});
    e.advance(e.state.deadline!);
    const end = e.state.endedAt!;
    join(e, "c2", "Friend", 2, end + 1000);
    h!.deliver(e, "c1");
    h!.session["openResults"]();
    find(document, "tab-settings")!.click();
    expect(heard("shop")).toEqual([{ t: "shop", open: true }]);
    e.message(h!.session["me"], { t: "shop", open: true }, end + 2000);
    e.disconnect("c2", end + 3000);
    expect(e.state.deadline).toBe(end + 30_000);
    h!.deliver(e, "c1");
    expect(find(document, "tab-settings")).toBeNull();
    expect(heard("shop").at(-1)).toEqual({ t: "shop", open: false });
    e.message(h!.session["me"], { t: "shop", open: false }, end + 3100);
    expect(e.state.deadline).toBe(end + ROUND.resultsFriendsMs);
  });

  it("the solo sheet over the results keeps the next round waiting until it is closed", () => {
    const { e } = play({});
    let closed = () => {};
    (h!.session["ctx"] as { changeSolo?: unknown }).changeSolo = (_r: RoomView, _s: unknown, done: () => void) => void (closed = done);
    e.advance(e.state.deadline!);
    h!.deliver(e, "c1");
    [...document.querySelectorAll("button")].find((b) => b.textContent === "Change settings")!.click();
    expect(heard("shop")).toEqual([{ t: "shop", open: true }]);
    closed();
    expect(heard("shop").at(-1)).toEqual({ t: "shop", open: false });
  });
});
