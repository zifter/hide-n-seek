// @vitest-environment happy-dom
// The coins and the shop on the results screen (specs game-ui, room-economy).
import { afterEach, describe, expect, it } from "vitest";
import type { Results, RoomView } from "../../src/shared/protocol";
import type { Purse, ShopView } from "../../src/shared/economy";
import { renderResults, type ResultsHandlers } from "../../src/client/ui/screens/results";

const player = (id: string, score: number) => ({ id, name: id.toUpperCase(), color: 0, bot: false, host: id === "a", connected: true, role: "none" as const, score });
const line = (id: string, over: Partial<Results["lines"][number]> = {}) => ({ id, name: id.toUpperCase(), color: 0, round: 3, total: 3, caughtAt: null, forfeited: false, role: "hider" as const, cheese: 0, ...over });
const room = (over: Partial<Results> = {}, scores = [3, 7, 7]): RoomView => ({
  code: "ABCD", phase: "results", round: 1, deadline: null, seekingMs: 1, players: ["a", "b", "c"].map((id, i) => player(id, scores[i]!)),
  settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false },
  results: { round: 1, outcome: "hiders", lines: [line("a"), line("b", { forfeited: true })], autoNextAt: null, ...over },
  map: "flat", nextMap: "flat", light: "day", nextLight: "day", starting: false,
});
let stop = () => {};
function show(r: RoomView, me: string, coins: Omit<Purse, "shop"> | null = { coins: 7 }, more: Partial<ResultsHandlers> = {}): HTMLElement {
  stop();
  const root = document.createElement("div");
  stop = renderResults(root, r, me, true, { next() {}, lobby() {}, send() {}, autoNextIn: () => null, purse: coins && { ...coins, shop: null }, ...more });
  return root;
}
afterEach(() => stop());
const text = (root: HTMLElement, sel: string) => root.querySelector(sel)?.textContent ?? null;

describe("coins in the results", () => {
  it("shows what I have and what I got for playing", () => {
    const root = show(room(), "a", { coins: 7, played: 2 });
    expect(text(root, ".wallet")).toBe("7");
    expect(text(root, ".coins-note")).toBe("+2 coins for playing");
    expect(text(show(room(), "a", { coins: 15, played: 1 }), ".coins-note")).toBe("+1 coin for playing");
  });

  it("says so when the wallet was full", () => {
    expect(text(show(room(), "a", { coins: 15, played: 0 }), ".coins-note")).toBe("Your wallet is full");
    // What cheese in the finale has brought on top has a line of its own.
    const notes = [...show(room(), "a", { coins: 9, played: 2, finale: 3 }).querySelectorAll(".coins-note")].map((n) => n.textContent);
    expect(notes).toEqual(["+2 coins for playing", "+3 coins for cheese in the finale"]);
    // Not any more once something is bought.
    expect(text(show(room(), "a", { coins: 12, played: 0 }), ".coins-note")).toBeNull();
  });

  it("tells who got none only what they have, and shows nothing of coins in a room without them", () => {
    expect(text(show(room(), "b"), ".coins-note")).toBeNull();
    expect(show(room(), "a", null).querySelector(".wallet, .coins-note")).toBeNull();
  });

  it("names everybody with the most points as leader, and nobody before the first point", () => {
    const marks = (r: RoomView) => [...show(r, "a").querySelectorAll(".board .mark")].map((m) => m.parentElement!.textContent);
    expect(marks(room({ lines: [line("a"), line("b"), line("c")] }))).toEqual(["Bleader", "Cleader"]);
    expect(marks(room({}, [0, 0, 0]))).toEqual([]);
  });
});

describe("the shop in the results", () => {
  const purse = (coins: number, shop: Partial<ShopView> = {}) => ({ purse: { coins, shop: { role: "seeker" as const, leader: false, owned: {}, spent: 0, ...shop } } });
  const items = (root: HTMLElement) => [...root.querySelectorAll(".shop-item")].map((i) => [i.querySelector("strong")!.firstChild!.textContent, i.querySelector("button")!.textContent, i.querySelector(".small")!.textContent, (i.querySelector("button") as HTMLButtonElement).disabled]);

  it("sells the next cat a mousetrap and a popper, a mouse the spare mask", () => {
    expect(items(show(room(), "a", undefined, purse(15)))).toEqual([["Mousetrap", "4", "Holds a mouse for 4 s", false], ["Popper", "5", "Shows mice within 5 m for 1 s", false]]);
    const mouse = show(room(), "a", undefined, purse(15, { role: "hider" }));
    expect(items(mouse)).toEqual([["Spare mask", "3", "Start the round with two masks", false]]);
    expect(text(mouse, ".shop .caption")).toBe("Next round you’re a mouse");
    expect(mouse.querySelector(".cap")).toBeNull();
  });

  it("says why an item cannot be bought, and the leader's price", () => {
    expect(items(show(room(), "a", undefined, purse(3)))).toEqual([["Mousetrap", "4", "Not enough coins", true], ["Popper", "5", "Not enough coins", true]]);
    const full = show(room(), "a", undefined, purse(15, { owned: { mousetrap: 2 }, spent: 8 }));
    expect(items(full).map((i) => i[2])).toEqual(["Limit reached", "Over the cat’s round limit"]);
    expect(text(full, ".reserved")).toBe("Mousetrap ×2");
    const leader = show(room(), "a", undefined, purse(15, { leader: true }));
    expect(items(leader).map((i) => i[1])).toEqual(["6", "8"]);
    expect(leader.querySelector(".shop-item strong")!.textContent).toContain("leader price");
  });

  it("buys with one press, and opens and closes by its tab", () => {
    const sent: unknown[] = [];
    const tabs: string[] = [];
    const root = show(room(), "a", undefined, { ...purse(15), send: (m) => void sent.push(m), onTab: (t) => void tabs.push(t) });
    (root.querySelector(".shop-item button") as HTMLButtonElement).click();
    expect(sent).toEqual([{ t: "buy", item: "mousetrap" }]);
    for (const b of root.querySelectorAll<HTMLButtonElement>("[role=tab]")) b.click();
    expect(tabs).toEqual(["board", "shop", "settings"]);
    expect((root.querySelector(".results-screen") as HTMLElement).dataset.tab).toBe("board");
    expect((show(room(), "a", undefined, { ...purse(15), tab: "shop" }).querySelector(".results-screen") as HTMLElement).dataset.tab).toBe("shop");
  });

  it("is a tab on every screen only for a player alone with bots", () => {
    const alone = (n: number) => {
      const r = room();
      r.players.slice(n).forEach((p) => (p.bot = true));
      return show(r, "a", undefined, purse(1)).querySelector(".results-screen")!.classList.contains("alone");
    };
    expect([alone(1), alone(2), alone(3)]).toEqual([true, false, false]);
  });
});
