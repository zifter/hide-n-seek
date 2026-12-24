// @vitest-environment happy-dom
// Who hid where, on the results (OpenSpec hiding-places): the tab, the lines about the round, the list and the plans.
import { afterEach, describe, expect, it } from "vitest";
import { onStorey, roomAt, storeyOf, type HidingStory } from "../../src/shared/hiding";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { ResultLine, RoomView } from "../../src/shared/protocol";
import { setLang } from "../../src/client/ui/i18n";
import { hidingPanel, highlights, spread } from "../../src/client/ui/screens/hiding";
import { renderResults, type ResultsTab } from "../../src/client/ui/screens/results";

const map = wholeHouse();
const line = (id: string, over: Partial<ResultLine> = {}): ResultLine => ({ id, name: id.toUpperCase(), color: 0, round: 3, total: 3, caughtAt: null, forfeited: false, role: "hider", cheese: 0, ...over });
const lines = [line("cat", { role: "seeker" }), line("anna", { color: 1 }), line("ben", { color: 2 }), line("bot", { color: 3, name: "", botName: 4 })];
const story: HidingStory = {
  round: 1,
  mice: [
    { id: "ben", places: [], near: { d: 1.44 } },
    { id: "anna", places: [{ pos: [3, 2.88, 8], ms: 72_400, as: "book" }, { pos: [10, 0.45, 3], ms: 9000 }], near: { d: 0.63, as: "book" } },
    { id: "bot", places: [{ pos: [12, -2.88, 12], ms: 30_000 }] },
  ],
};
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent);
afterEach(() => setLang("en", null));

describe("where a place is in the house", () => {
  it("knows the storey and the room, also under and on things", () => {
    expect([-2.88, -2.4, 0, 1.6, 2.88, 2.8, 5.76].map(storeyOf)).toEqual([-1, -1, 0, 0, 1, 1, 2]);
    expect([[3, 2.88, 8], [10, 0.45, 3], [12, -2.88, 8], [12, -2.88, 3], [-2, 3, 9], [6, 5.76, 6]].map((p) => roomAt(map, p as [number, number, number])?.id)).toEqual(["library", "kitchen", "vault", "boiler", "garden", "attic"]);
  });
  it("finds a room, and a floor it is drawn on, for every start and hiding place of all layouts", () => {
    for (const v of HOUSE_VARIANTS) {
      const m = houseOf(v);
      for (const p of [...m.mouseSpawns, ...m.hidingSpots]) {
        const room = roomAt(m, p.pos);
        expect(room, `${v.id} ${p.pos}`).not.toBeNull();
        expect(onStorey(room!, storeyOf(p.pos[1])), `${v.id} ${p.pos}`).toBe(true);
      }
    }
  });
});

describe("the lines about the round", () => {
  const say = (mice: HidingStory["mice"]) => highlights({ story: { round: 1, mice }, map }, (id) => id);
  it("tell of the closest pass and of the most patient mouse, in both languages", () => {
    expect(say(story.mice)).toEqual(["The cat passed 0.6 m from anna posing as a book", "Longest in one place: anna, 1:12, library"]);
    setLang("ru", null);
    expect(say(story.mice)).toEqual(["Кот проходит в 0,6 м и не замечает: anna притворяется книгой", "Дольше всех на одном месте: anna, 1:12, библиотека"]);
    expect(say([story.mice[0]!])).toEqual(["Кот проходит в 1,4 м и не замечает: ben"]);
  });
  it("say nothing when nothing happened", () => {
    expect(say([{ id: "a", places: [{ pos: [3, 0, 3], ms: 5000 }], near: { d: 2.1 } }])).toEqual([]);
  });
});

describe("the panel", () => {
  const panel = () => hidingPanel({ story, map }, lines, "ben");
  it("lists the mice, the longest place first, with the room, the time and the object", () => {
    const p = panel();
    expect(text(p, ".hider-n")).toEqual(["1", "2", "3"]);
    expect(text(p, ".hider .small")).toEqual(["library · 1:12 · as a book", "cellar · 0:30", "always on the move"]);
    expect(text(p, ".hider .caption")).toEqual(["Also: kitchen · 0:09"]);
    expect(p.querySelector(".hider.me strong")!.textContent).toBe("BEN");
  });
  it("draws the floors where somebody hid, the upper ones first, with the number of the list", () => {
    const p = panel();
    expect(text(p, "figcaption")).toEqual(["Upper floor", "Ground floor", "Cellar"]);
    expect([...p.querySelectorAll(".floor")].map((f) => [text(f, ".plan-n"), f.querySelectorAll(".plan-dot").length])).toEqual([[["1"], 0], [[], 1], [["2"], 0]]);
  });
  it("shows one mouse alone when pressed, and all again", () => {
    const p = panel();
    const dim = () => [...p.querySelectorAll(".plan .dim")].map((x) => (x as SVGElement).dataset.mouse);
    const row = p.querySelector<HTMLButtonElement>(".hider")!;
    row.click();
    expect([dim(), row.getAttribute("aria-pressed")]).toEqual([["bot"], "true"]);
    row.click();
    expect([dim(), row.getAttribute("aria-pressed")]).toEqual([[], "false"]);
  });
  it("parts the numbers of mice that hid together, inside the plan", () => {
    const marks = Array.from({ length: 9 }, (_, n) => ({ id: String(n), n, color: 0, at: [0.2, 0.2] as [number, number], to: [0.2, 0.2] as [number, number] }));
    spread(marks, [0, 0, 18, 15]);
    for (const a of marks) for (const b of marks) if (a !== b) expect(Math.hypot(a.to[0] - b.to[0], a.to[1] - b.to[1])).toBeGreaterThan(1.3);
    for (const { to } of marks) expect(Math.min(...to)).toBeGreaterThanOrEqual(0.7);
  });
});

describe("the tab on the results", () => {
  const room: RoomView = {
    code: "ABCD", phase: "results", round: 1, deadline: null, seekingMs: 1, players: [], settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
    results: { round: 1, outcome: "hiders", lines, autoNextAt: null }, map: map.id, nextMap: map.id, light: "day", nextLight: "day", starting: false,
  };
  const show = (told: HidingStory | null, tab?: ResultsTab) => {
    const root = document.createElement("div");
    renderResults(root, room, "ben", true, { next() {}, lobby() {}, send() {}, autoNextIn: () => null, hiding: told && { story: told, map }, tab })();
    return [text(root, "[role=tab]"), (root.querySelector(".results-screen") as HTMLElement).dataset.tab, !!root.querySelector(".hiding")];
  };
  it("is there once the server has told of this round, and the scores come first", () => {
    expect(show(story)).toEqual([["Scores", "Hiding places", "Settings"], "board", true]);
    expect(show(story, "hiding")[1]).toBe("hiding");
    expect(show(null, "hiding")).toEqual([["Scores", "Settings"], "board", false]);
    expect(show({ ...story, round: 2 }, "hiding")).toEqual([["Scores", "Settings"], "board", false]);
    expect(show({ round: 1, mice: [] })).toEqual([["Scores", "Settings"], "board", false]);
  });
});
