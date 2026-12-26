// @vitest-environment happy-dom
// The way into a room and its lobby (OpenSpec playtest-fixes-room): the number of bots, the code, the colour, what is always
// in sight, and leaving for good.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOTS, PALETTE } from "../../src/shared/constants";
import { CLOSE, type ClientMsg, type ResultLine } from "../../src/shared/protocol";
import { BOT_ANSWER_MS, BOT_COUNT_MS } from "../../src/client/game/bot-count";
import type { LookupResult } from "../../src/client/net/api";
import { setLang } from "../../src/client/ui/i18n";
import { codeFromText, friendsScreen } from "../../src/client/ui/screens/friends";
import { joinForm } from "../../src/client/ui/screens/join";
import { statusText } from "../../src/client/ui/screens/results";
import type { RoomEngine } from "../../src/worker/engine";
import { join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

let h: Harness | null = null;
beforeEach(() => {
  setLang("en");
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  h?.dispose();
  h = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const find = (focus: string) => document.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`)!;

/** A session of the host against the real room, on one clock. */
function hosting(friends = 0) {
  vi.useFakeTimers({ now: T0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  const e = newRoom();
  h = startSession();
  const me = join(e, "me", "Me", 1, T0, { ticket: "ticket" })!;
  for (let i = 0; i < friends; i++) join(e, `f${i}`, `F${i}`, i + 2);
  h.deliver(e, "me");
  let read = h.socket.sent.length;
  /** Both sides go on for so long. */
  const go = (ms: number) => {
    for (let t = 0; t <= ms; t += 50) {
      for (const m of h!.socket.sent.slice(read)) if (m.t !== "join") e.message(me, m, Date.now());
      read = h!.socket.sent.length;
      h!.deliver(e, "me");
      if (t < ms) vi.advanceTimersByTime(50);
    }
  };
  const asked = () => h!.socket.sent.flatMap((m: ClientMsg) => (m.t === "settings" ? [m.bots] : []));
  /** A press by a hand: the click comes to the button that was under it when it went down, if that is still there. */
  const press = (focus: string, held = 80) => {
    const b = find(focus);
    b.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    go(held);
    window.dispatchEvent(new Event("pointerup"));
    if (b.isConnected) b.click();
  };
  return { e: e as RoomEngine, me, go, asked, press };
}
const shown = () => document.querySelector(".stepper .count")!.textContent;

describe("the number of bots", () => {
  it("every quick press counts and shows at once, with no more changes than the room takes", () => {
    const { e, go, asked } = hosting();
    for (let i = 1; i <= 5; i++) {
      find("bots-plus").click();
      expect(shown()).toBe(i === 1 ? "1 bot" : `${i} bots`);
      go(100);
    }
    find("bots-minus").click();
    expect(shown()).toBe("4 bots");
    go(BOT_COUNT_MS + 100);
    expect([e.bots().length, asked(), shown()]).toEqual([4, [1, 4], "4 bots"]);
  });

  it("asks again when the room has had too many changes", () => {
    const { e, go } = hosting();
    e.state.rosterChanges = Array.from({ length: BOTS.rosterChangesPerMinute }, () => T0 - 55_000);
    find("bots-plus").click();
    go(3000);
    expect([e.bots().length, shown()]).toEqual([0, "1 bot"]);
    go(6000);
    expect(e.bots()).toHaveLength(1);
  });

  it("a round that is started right after the presses begins with all the bots", () => {
    const { e, go } = hosting(1);
    find("bots-plus").click();
    go(100);
    find("bots-plus").click();
    find("start").click();
    expect(find("start").disabled).toBe(true);
    go(1000);
    expect(e.state.phase).toBe("lobby");
    go(BOT_COUNT_MS);
    expect([e.state.phase, e.bots().length]).toEqual(["hiding", 2]);
  });

  it("is not lost when the buttons are drawn again between the press and the release", () => {
    const { e, go } = hosting();
    const button = find("bots-plus");
    button.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    join(e, "late", "Late", 5, T0);
    go(0);
    expect(find("bots-plus")).toBe(button);
    window.dispatchEvent(new Event("pointerup"));
    button.click();
    go(200);
    expect([find("bots-plus") === button, document.querySelector(".players")!.textContent!.includes("Late"), shown()]).toEqual([false, true, "1 bot"]);
  });
});

describe("the number of bots and the start", () => {
  it("plus and minus back to the number the room has: the start goes ahead at once", () => {
    const { e, go, press } = hosting(1);
    press("bots-plus");
    go(500);
    expect(e.bots()).toHaveLength(1);
    press("bots-plus");
    go(100);
    press("bots-minus");
    go(100);
    press("start");
    go(200);
    expect([e.state.phase, e.bots().length]).toEqual(["hiding", 1]);
  });

  it("presses that follow each other faster than the screen is drawn again all count, and each shows", () => {
    const { e, go, press } = hosting(1);
    const seen = Array.from({ length: 5 }, () => (press("bots-plus", 100), go(50), shown()));
    expect(seen).toEqual(["1 bot", "2 bots", "3 bots", "4 bots", "5 bots"]);
    press("bots-minus", 100);
    go(50);
    press("start");
    go(BOT_COUNT_MS + 200);
    expect([e.state.phase, e.bots().length]).toEqual(["hiding", 4]);
  });

  it("no round without the bot that is shown: refused for the minute, the number goes back and the start with it", () => {
    const { e, go, press } = hosting(1);
    for (let i = 0; i < 10; i++) {
      press(i % 2 ? "bots-minus" : "bots-plus");
      go(2150);
    }
    expect([e.bots().length, e.state.rosterChanges!.length]).toEqual([0, 10]);
    press("bots-plus");
    go(200);
    expect(shown()).toBe("1 bot");
    press("start");
    go(BOT_COUNT_MS + 200);
    expect([e.state.phase, shown(), find("start").disabled]).toEqual(["lobby", "0 bots", false]);
    expect(document.body.textContent).toContain("The last change of the bots did not go through");
    press("start");
    go(200);
    expect([e.state.phase, e.bots().length]).toEqual(["hiding", 0]);
  });

  it("a room that does not answer at all does not hold the start for ever", () => {
    const { e, go, press } = hosting(1);
    const message = e.message.bind(e);
    e.message = (id, m, now) => (m.t === "settings" ? undefined : message(id, m, now));
    press("bots-plus");
    press("start");
    go(100);
    expect(find("start").disabled).toBe(true);
    go(BOT_ANSWER_MS + 200);
    expect([e.state.phase, shown(), find("start").disabled]).toEqual(["lobby", "0 bots", false]);
  });

  it("shows how many the round will have when a friend has left a full room", () => {
    const { e, go, press } = hosting(1);
    for (let i = 0; i < 8; i++) press("bots-plus");
    go(BOT_COUNT_MS + 200);
    const late = join(e, "late", "Late", 5, Date.now())!;
    go(100);
    expect([shown(), e.bots().length]).toEqual(["7 bots", 7]);
    e.disconnect(e.player(late)!.conn!, Date.now(), true);
    go(100);
    const said = shown();
    press("start");
    go(200);
    expect(`${e.bots().length} bots`).toBe(said);
  });

  it("any mix of presses and pauses: the round gets what was shown at the start, or the number goes back first", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let [begun, back] = [0, 0];
    for (let game = 0; game < 24; game++) {
      const { e, go, press } = hosting(1);
      const presses = 3 + Math.floor(rnd() * 14);
      const slow = rnd() < 0.5;
      for (let i = 0; i < presses; i++) {
        const b = rnd() < 0.55 ? "bots-plus" : "bots-minus";
        if (!find(b).disabled) press(b, 50 * Math.floor(rnd() * 5));
        go(50 * Math.floor(rnd() * (slow ? 50 : 5)));
      }
      const said = shown();
      press("start", 50);
      go(100);
      const told = () => document.body.textContent!.includes("did not go through");
      for (let ms = 0; ms < 12_000 && e.state.phase === "lobby" && !told(); ms += 50) go(50);
      if (e.state.phase === "lobby") {
        expect([find("start").disabled, shown()], `game ${game}`).toEqual([false, e.bots().length === 1 ? "1 bot" : `${e.bots().length} bots`]);
        // Only the ten changes a minute are a reason.
        expect(e.state.rosterChanges, `game ${game}`).toHaveLength(10);
        back++;
      } else {
        expect(e.bots().length === 1 ? "1 bot" : `${e.bots().length} bots`, `game ${game}`).toBe(said);
        begun++;
      }
      h!.dispose();
      h = null;
      vi.useRealTimers();
      document.body.replaceChildren();
    }
    expect([begun > 20, begun + back]).toEqual([true, 24]);
  }, 20_000);
});

describe("the lobby", () => {
  it("has the code, the players and the start before everything else, for a guest the waiting line", () => {
    hosting(1);
    const order = [".room-code", ".players", ".room-settings", ".how", ".lobby-foot"].map((s) => [...document.querySelectorAll("*")].indexOf(document.querySelector(s)!));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(document.querySelector(".lobby-foot")!.contains(find("start"))).toBe(true);
    h!.dispose();
    const e = newRoom();
    h = startSession();
    join(e, "host", "Host", 1, T0, { ticket: "ticket" });
    join(e, "me", "Me", 2);
    h.deliver(e, "me");
    expect(document.querySelector(".lobby-foot .wait")!.textContent).toBe("Waiting for the host to start");
  });
});

describe("leaving", () => {
  it("a confirmed leave tells the server so and forgets the seat; anything else keeps it", () => {
    for (const confirmed of [true, false]) {
      const e = newRoom();
      h = startSession({ leave: () => h!.session.dispose() });
      const close = vi.spyOn(h.socket, "close");
      join(e, "host", "Host", 1, T0, { ticket: "ticket" });
      join(e, "me", "Me", 2);
      e.start(T0);
      h.deliver(e, "me");
      expect(sessionStorage.getItem("nooks:token:ABCD")).not.toBeNull();
      if (confirmed) {
        h.session.askLeave();
        document.querySelector<HTMLButtonElement>(".pause .danger-fill")!.click();
      } else h.session.dispose();
      expect(close.mock.calls).toEqual([confirmed ? [CLOSE.left, "left"] : [1000, "bye"]]);
      expect(sessionStorage.getItem("nooks:token:ABCD") === null).toBe(confirmed);
      h.dispose();
      h = null;
    }
  });
});

describe("the code of a room", () => {
  const open = () => {
    const joined: string[] = [];
    const s = friendsScreen({ create: async () => null, join: async (c) => (joined.push(c), "No such room"), back() {} });
    document.body.append(s.el);
    const cells = () => [...document.querySelectorAll<HTMLInputElement>(".code-cell")];
    /** Types like a browser: over what is selected, else beside it as far as the box takes it. */
    const type = (text: string) => {
      for (const ch of text) {
        const at = document.activeElement as HTMLInputElement;
        if (!at?.classList.contains("code-cell")) continue;
        const [from, to] = [at.selectionStart ?? 0, at.selectionEnd ?? 0];
        const value = at.value.slice(0, from) + ch + at.value.slice(to);
        if (at.maxLength > 0 && value.length > at.maxLength) continue;
        at.value = value;
        at.dispatchEvent(new Event("input", { bubbles: true }));
      }
    };
    const enter = async () => {
      document.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await new Promise((r) => setTimeout(r));
    };
    return { joined, cells, type, enter, code: () => cells().map((c) => c.value).join("") };
  };

  it("typing after a wrong code replaces it, at once and after a press on a box", async () => {
    const { joined, cells, type, enter, code } = open();
    cells()[0]!.focus();
    type("zzzz");
    await enter();
    expect(joined).toEqual(["ZZZZ"]);
    type("hmlt");
    expect(code()).toBe("HMLT");
    cells()[2]!.focus();
    cells()[2]!.click();
    type("x");
    expect(code()).toBe("HMXT");
  });

  it("takes a code or a link with the end of a sentence, but no other text", () => {
    expect(["hmlt.", "https://nooks.zifter.dev/HMLT.", "https://nooks.zifter.dev/hmlt/", "nooks.zifter.dev/HMLT)."].map(codeFromText)).toEqual(["HMLT", "HMLT", "HMLT", "HMLT"]);
    expect(["HMLTX", "HMLO", "https://nooks.zifter.dev/a/HMLT"].map(codeFromText)).toEqual([null, null, null]);
  });
});

describe("the colour in the join form", () => {
  const lookup = (takenColors: number[]): LookupResult => ({ exists: true, phase: "lobby", playerCount: takenColors.length, takenColors });
  const form = (taken: number[]) => {
    localStorage.setItem("nooks:name", "Jess");
    const sent: [number, boolean][] = [];
    const root = document.createElement("div");
    document.body.append(root);
    const f = joinForm(root, { code: "HMLT", lookup: lookup(taken), submit: async (_n, color, any) => (sent.push([color, any]), null), back() {}, refresh: async () => null });
    const submit = () => root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    return { f, root, sent, submit };
  };

  it("one that was only offered may be changed by the server, one that was pressed may not", () => {
    const { root, sent, submit } = form([0, 1]);
    submit();
    root.querySelectorAll<HTMLButtonElement>(".swatch")[4]!.click();
    submit();
    expect(sent[0]![1]).toBe(true);
    expect([0, 1]).not.toContain(sent[0]![0]);
    expect(sent[1]).toEqual([4, false]);
  });

  it("friends without a colour of their own are not all offered the same", () => {
    const random = vi.spyOn(Math, "random");
    const offered = [0, 0.5, 0.99].map((r) => (random.mockReturnValue(r), form([]).root.querySelectorAll(".swatch.on")[0]!.getAttribute("aria-label")));
    expect(new Set(offered).size).toBe(3);
    expect(offered[2]).toContain(String(PALETTE.length));
  });

  it("says that a picked colour is taken at the top of the form, and the next press gets in", () => {
    const { f, root, sent, submit } = form([]);
    root.querySelectorAll<HTMLButtonElement>(".swatch")[4]!.click();
    f.setError("Taken", [4]);
    const all = [...root.querySelectorAll(".join-form > *")];
    expect(all.findIndex((x) => x.classList.contains("error"))).toBe(1);
    submit();
    expect(sent.at(-1)![1]).toBe(true);
    expect(sent.at(-1)![0]).not.toBe(4);
  });
});

describe("caught and freed", () => {
  it("the results say both", () => {
    const line: ResultLine = { id: "a", name: "A", color: 0, round: 9, total: 9, caughtAt: null, forfeited: false, role: "hider", cheese: 1 };
    expect([statusText(line), statusText({ ...line, freed: true })]).toEqual(["never caught · cheese ×1", "caught, then rescued · cheese ×1"]);
    setLang("ru");
    expect(statusText({ ...line, freed: true })).toBe("поймали, но спасли · сыр ×1");
  });
});
