// @vitest-environment happy-dom
// The coins on the results screen (specs game-ui, room-economy).
import { afterEach, describe, expect, it } from "vitest";
import type { Results, RoomView } from "../../src/shared/protocol";
import { renderResults } from "../../src/client/ui/screens/results";

const player = (id: string, score: number) => ({ id, name: id.toUpperCase(), color: 0, bot: false, host: id === "a", connected: true, role: "none" as const, score });
const line = (id: string, over: Partial<Results["lines"][number]> = {}) => ({ id, name: id.toUpperCase(), color: 0, round: 3, total: 3, caughtAt: null, forfeited: false, role: "hider" as const, cheese: 0, ...over });
const room = (over: Partial<Results> = {}, scores = [3, 7, 7]): RoomView => ({
  code: "ABCD", phase: "results", round: 1, deadline: null, seekingMs: 1, players: ["a", "b", "c"].map((id, i) => player(id, scores[i]!)),
  settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
  results: { round: 1, outcome: "hiders", lines: [line("a"), line("b", { forfeited: true })], autoNextAt: null, coins: 2, ...over },
  map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false,
});
let stop = () => {};
function show(r: RoomView, me: string, coins: number | null = 7): HTMLElement {
  stop();
  const root = document.createElement("div");
  stop = renderResults(root, r, me, true, { next() {}, lobby() {}, send() {}, autoNextIn: () => null, coins });
  return root;
}
afterEach(() => stop());
const text = (root: HTMLElement, sel: string) => root.querySelector(sel)?.textContent ?? null;

describe("coins in the results", () => {
  it("shows what I have and what I got for playing", () => {
    const root = show(room(), "a");
    expect(text(root, ".wallet")).toBe("7");
    expect(text(root, ".coins-note")).toBe("+2 coins for playing");
  });

  it("tells a mouse that left, a watcher and a cut round of no coins for playing", () => {
    expect(text(show(room(), "b"), ".coins-note")).toBeNull();
    expect(text(show(room(), "c"), ".coins-note")).toBeNull();
    expect(text(show(room({ outcome: "cold", coins: undefined }), "a"), ".coins-note")).toBeNull();
  });

  it("shows nothing of coins in a room without them", () => {
    expect(show(room({ coins: undefined }), "a", null).querySelector(".wallet, .coins-note")).toBeNull();
  });

  it("names everybody with the most points as leader, and nobody before the first point", () => {
    const marks = (r: RoomView) => [...show(r, "a").querySelectorAll(".board .mark")].map((m) => m.parentElement!.textContent);
    expect(marks(room({ lines: [line("a"), line("b"), line("c")] }))).toEqual(["Bleader", "Cleader"]);
    expect(marks(room({}, [0, 0, 0]))).toEqual([]);
  });
});
